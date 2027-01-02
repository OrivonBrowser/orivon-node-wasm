// Flags: --allow-natives-syntax --turbolev
// Tiers: nodirect
// WebAssembly of 64 bits drawn into optimized JavaScript, where a word of 64 bits stays one word.
const leb = (n) => { const b = []; do { let c = n & 127; n >>>= 7; b.push(n ? c | 128 : c); } while (n); return b; };
const sec = (id, items) => { const body = [...leb(items.length), ...items.flat()]; return [id, ...leb(body.length), ...body]; };
const get = (p) => [0x20, ...leb(p)], c32 = (v) => [0x41, v], v128 = (at) => [...c32(at), 0xfd, 0x00, 0x00, 0x00];
const str = (s) => [...leb(s.length), ...[...s].map((c) => c.charCodeAt(0))];
// One module a function: a body is drawn in only where it is small and hot. Types: i = i64, d = f64.
const T = { i: 0x7e, d: 0x7c, w: 0x7f };
const make = (args, result, code) => new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [[0x60, args.length, ...[...args].map((c) => T[c]), 1, T[result]]]), ...sec(3, [[0]]),
  ...sec(7, [[...str('f'), 0, 0]]), ...sec(10, [[...leb(code.length + 2), 0, ...code, 0x0b]])]))).exports.f;
const list = [];
for (const [n, op] of [['add', 0x7c], ['sub', 0x7d], ['mul', 0x7e], ['divs', 0x7f], ['divu', 0x80], ['rems', 0x81], ['remu', 0x82], ['and', 0x83], ['or', 0x84], ['xor', 0x85], ['shl', 0x86], ['shrs', 0x87], ['shru', 0x88], ['rotl', 0x89], ['rotr', 0x8a]]) list.push([n, 'ii', 'i', [...get(0), ...get(1), op]]);
for (const [n, op] of [['eq', 0x51], ['lts', 0x53], ['ltu', 0x54], ['les', 0x57], ['leu', 0x58]]) list.push([n, 'ii', 'w', [...get(0), ...get(1), op]]);
for (const [n, op] of [['clz', 0x79], ['ctz', 0x7a], ['popcnt', 0x7b], ['ext8', 0xc2], ['ext16', 0xc3], ['ext32', 0xc4]]) list.push([n, 'i', 'i', [...get(0), op]]);
list.push(['fromu', 'i', 'd', [...get(0), 0xba]], ['froms', 'i', 'd', [...get(0), 0xb9]], ['truncs', 'd', 'i', [...get(0), 0xb0]], ['truncu', 'd', 'i', [...get(0), 0xb1]], ['rein', 'd', 'i', [...get(0), 0xbd]], ['unrein', 'i', 'd', [...get(0), 0xbf]],
  ['extu', 'ii', 'i', [...get(0), 0xa7, 0xad, ...get(1), 0xa7, 0xac, 0x7c]]);
const ints = [0n, 1n, -1n, 2n, 63n, 64n, 0x80n, 0xffn, 0x8000n, 0xffffffffn, 0x80000000n, 0x100000000n, 0x7fffffffffffffffn, -0x8000000000000000n, 0x0123456789abcdefn, -0x0123456789abcdfn, 0x8000000080000000n];
const doubles = [0, -0, 1.5, -1.5, 4294967296.5, -4294967297, 9.2e18, -9.2e18, 1.8e19, 2 ** 63, -(2 ** 63), NaN, Infinity, 5e-324];
for (const [name, args, result, code] of list) { const f = make(args, result, code), vals = args[0] === 'd' ? doubles : ints; let out = '';
  const call = args.length === 2 ? new Function('f', 'return (a, b) => { try { return f(a, b); } catch (e) { return e.constructor.name; } };')(f) : new Function('f', 'return (a) => { try { return f(a); } catch (e) { return e.constructor.name; } };')(f);
  %PrepareFunctionForOptimization(call); call(vals[1], vals[3]); call(vals[2], vals[3]); %OptimizeFunctionOnNextCall(call); call(vals[1], vals[3]);
  for (let i = 0; i < vals.length; i++) for (const k of [0, 3, 7]) { const r = call(vals[i], vals[(i + k + 1) % vals.length]); out += ' ' + (Object.is(r, -0) ? '-0' : r); }
  print(name, out); }
