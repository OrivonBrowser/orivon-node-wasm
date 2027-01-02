// Tiers: liftoff wasmturbo wasmtier direct nodirect nodirectturbo
// The vector and 64-bit operations that no other run reached, each on memory it cannot fold away, over inputs at the edges.
const leb = (n) => { const b = []; do { let c = n & 127; n >>>= 7; b.push(n ? c | 128 : c); } while (n); return b; };
const sec = (id, items) => { const body = [...leb(items.length), ...items.flat()]; return [id, ...leb(body.length), ...body]; };
const get = (p) => [0x20, ...leb(p)], c32 = (v) => [0x41, v], v128 = (at) => [...c32(at), 0xfd, 0x00, 0x00, 0x00];
const fd = (op) => [0xfd, ...leb(op)];
// Addresses: a at 0, b at 16, the result at 32. Parameters: an address k (0..15) and a shift count s.
const fns = [];
const v = (name, code) => fns.push([name, [...c32(32), ...code, 0xfd, 0x0b, 0x00, 0x00]]);
const un = (name, op) => v(name, [...v128(0), ...fd(op)]);
const bin = (name, op) => v(name, [...v128(0), ...v128(16), ...fd(op)]);
const shift = (name, op) => v(name, [...v128(0), ...get(1), ...fd(op)]);
for (const [n, op] of [['load8splat', 0x07], ['load16splat', 0x08], ['load32splat', 0x09], ['load64splat', 0x0a]]) v(n, [...get(0), ...fd(op), 0, 0]);
for (let size = 0; size < 4; size++) { const lanes = 16 >> size;
  for (const lane of new Set([0, 1, lanes - 1])) {
    v(`load${8 << size}lane${lane}`, [...get(0), ...v128(16), ...fd(0x54 + size), 0, 0, lane]);
    fns.push([`store${8 << size}lane${lane}`, [...c32(32), ...v128(16), 0xfd, 0x0b, 0, 0, ...c32(32), ...get(0), 0x6a, ...v128(0), ...fd(0x58 + size), 0, 0, lane]]); } }
for (let op = 0x23; op <= 0x4c; op++) bin(`cmp${op}`, op);
for (const op of [0x60, 0x61, 0x62, 0x67, 0x68, 0x69, 0x6a, 0x74, 0x75, 0x7a, 0x7c, 0x7d, 0x7e, 0x7f, 0x80, 0x81, 0x87, 0x88, 0x89, 0x8a, 0x94, 0xa0, 0xa1, 0xa7, 0xa8, 0xa9, 0xaa, 0xc0, 0xc1, 0xc7, 0xc8, 0xc9, 0xca, 0xe0, 0xe1, 0xe3, 0xec, 0xed, 0xef, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff, 0x5e, 0x5f]) un(`un${op}`, op);
for (const op of [0x6e, 0x6f, 0x70, 0x71, 0x72, 0x73, 0x76, 0x77, 0x78, 0x79, 0x7b, 0x82, 0x8e, 0x8f, 0x90, 0x91, 0x92, 0x93, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9b, 0x9c, 0x9d, 0x9e, 0x9f, 0xae, 0xb1, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xbc, 0xbd, 0xbe, 0xbf, 0xce, 0xd1, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xdb, 0xdc, 0xdd, 0xde, 0xdf, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xeb, 0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7]) bin(`bin${op}`, op);
for (const op of [0x6b, 0x6c, 0x6d, 0x8b, 0x8c, 0x8d, 0xab, 0xac, 0xad, 0xcb, 0xcc, 0xcd]) shift(`shift${op}`, op);
// The 64-bit scalar operations, the result widened into the vector's first half.
const i64 = (at) => [...c32(at), 0x29, 0, 0], f64 = (at) => [...c32(at), 0x2b, 0, 0];
const q = (name, code, store = 0x37) => fns.push([name, [...c32(32), ...code, store, 0, 0]]);
for (const [n, op] of [['divs', 0x7f], ['divu', 0x80], ['rems', 0x81], ['remu', 0x82], ['rotl', 0x89], ['rotr', 0x8a], ['shrs', 0x87], ['mul', 0x7e]]) q(`i64${n}`, [...i64(0), ...i64(16), op]);
for (const [n, op] of [['clz', 0x79], ['ctz', 0x7a], ['popcnt', 0x7b], ['ext8', 0xc2], ['ext16', 0xc3], ['ext32', 0xc4]]) q(`i64${n}`, [...i64(0), op]);
q('f64fromu', [...i64(0), 0xba], 0x39); q('f64froms', [...i64(0), 0xb9], 0x39); q('f32fromu', [...i64(0), 0xb5, 0xbb], 0x39);
q('i64truncs', [...f64(0), 0xb0]); q('i64truncu', [...f64(0), 0xb1]); q('i64sats', [...f64(0), 0xfc, 6]); q('i64satu', [...f64(0), 0xfc, 7]);
q('i64reinterpret', [...f64(0), 0xbd]); q('f64reinterpret', [...i64(0), 0xbf], 0x39);
const str = (s) => [...leb(s.length), ...[...s].map((c) => c.charCodeAt(0))];
const build = (list) => new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [[0x60, 2, 0x7f, 0x7f, 0]]), ...sec(3, list.map(() => [0])), ...sec(5, [[0, 1]]),
  ...sec(7, [[...str('m'), 2, 0], ...list.map(([n], i) => [...str(n), 0, ...leb(i)])]), ...sec(10, list.map(([, code]) => { const body = [0, ...code, 0x0b]; return [...leb(body.length), ...body]; }))]);
const { exports: x } = new WebAssembly.Instance(new WebAssembly.Module(build(fns)));
const mem = new DataView(x.m.buffer), bytes = new Uint8Array(x.m.buffer);
const words = [0n, 1n, -1n, 2n, 63n, 64n, 0x80n, 0x7fn, 0x8000n, 0x80000000n, 0x7fffffffffffffffn, -0x8000000000000000n, 0x0123456789abcdefn, -0x0123456789abcdfn, 0x8000000080000000n, 0x7f807f807f807f80n,
  0x3ff8000000000000n, -0x4008000000000000n /* a double below -2 */, 0x7ff0000000000000n, 0x7ff8000000000001n, -0x8000000000000000n, 0x43e0000000000000n, 0x7fc000007f800000n, 0x3fc00000bfc00000n, 0x80000000ffc00001n, 0x4004000000000000n];
const hex = (at, n) => { let s = ''; for (let i = 0; i < n; i++) s += bytes[at + i].toString(16).padStart(2, '0'); return s; };
// Where arithmetic gives a NaN, WebAssembly leaves its bits open: an x64 processor sets the sign of one it makes and takes the first of two, an ARM one makes it without and
// takes a signalling one before a quiet one. Any NaN that these give is printed as one.
const makesNaN = { un227: 4, un239: 8 };
for (let op = 0xe4; op <= 0xe9; op++) makesNaN[`bin${op}`] = 4;
for (let op = 0xf0; op <= 0xf5; op++) makesNaN[`bin${op}`] = 8;
const oneNaN = (name) => { const size = makesNaN[name]; if (!size) return;
  for (let at = 32; at < 48; at += size) if (size === 4 && Number.isNaN(mem.getFloat32(at, true))) mem.setUint32(at, 0x7fc00000, true); else if (size === 8 && Number.isNaN(mem.getFloat64(at, true))) mem.setBigUint64(at, 0x7ff8000000000000n, true); };
for (const [name] of fns) { let out = '', h = 0;
  for (let i = 0; i < words.length; i++) {
    mem.setBigInt64(0, words[i], true); mem.setBigInt64(8, words[(i + 7) % words.length], true); mem.setBigInt64(16, words[(i * 3 + 1) % words.length], true); mem.setBigInt64(24, words[(i + 11) % words.length], true);
    mem.setBigInt64(32, 0n, true); mem.setBigInt64(40, 0n, true); let r;
    try { x[name](i % 16, i * 5); oneNaN(name); r = hex(32, 16); } catch (e) { r = e.constructor.name; }
    out += (i ? ' ' : '') + r; }
  print(name, out); }
