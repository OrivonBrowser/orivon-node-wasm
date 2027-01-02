// What the tests of this folder share: the bytes of a module from JavaScript, edge values of each type, and one instruction asked in many places (askOps).
import { OPS } from './ops.mjs';
export { OPS };
export const T = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c, v128: 0x7b, func: 0x70, extern: 0x6f, any: 0x6e, eq: 0x6d, i31: 0x6c, struct: 0x6b, array: 0x6a, exn: 0x69, none: 0x71, noextern: 0x72, nofunc: 0x73, noexn: 0x74, i8: 0x78, i16: 0x77 };
export const u = (n) => { const r = []; n = BigInt(n); do { const b = Number(n & 127n); n >>= 7n; r.push(n ? b | 128 : b); } while (n); return r; };
export const s = (n) => { const r = []; n = BigInt(n); for (;;) { const b = Number(n & 127n); n >>= 7n; if ((n === 0n && !(b & 64)) || (n === -1n && b & 64)) { r.push(b); return r; } r.push(b | 128); } };
const bytes = (n, v) => { const r = []; v = BigInt.asUintN(n * 8, BigInt(v)); for (let i = 0; i < n; i++) { r.push(Number(v & 255n)); v >>= 8n; } return r; };
export const op = (c) => c < 0x100 ? [c] : c > 0xffff ? [c >> 12, ...u(c & 0xfff)] : [c >> 8, ...u(c & 0xff)];
export const vec = (l) => [...u(l.length), ...l.flat(Infinity)], name = (t) => vec([...t].map((c) => c.charCodeAt(0)));
// A type: a name of T, ['ref', heap] or ['refnull', heap]; a heap type is a name of T or the number of a type.
export const heap = (h) => typeof h === 'string' ? [T[h]] : s(h), type = (t) => Array.isArray(t) ? [t[0] === 'ref' ? 0x64 : 0x63, ...heap(t[1])] : [T[t]];
export const cst = (t, bits) => t === 'i32' ? [0x41, ...s(BigInt.asIntN(32, BigInt(bits)))] : t === 'i64' ? [0x42, ...s(BigInt.asIntN(64, BigInt(bits)))] : t === 'f32' ? [0x43, ...bytes(4, bits)] : t === 'f64' ? [0x44, ...bytes(8, bits)] : [0xfd, 12, ...bytes(16, bits)];
export const get = (l) => [0x20, ...u(l)], set = (l) => [0x21, ...u(l)], tee = (l) => [0x22, ...u(l)], call = (f) => [0x10, ...u(f)], i32 = (n) => cst('i32', n), i64 = (n) => cst('i64', n);
const LOAD = { i32: [0x28], i64: [0x29], f32: [0x2a], f64: [0x2b], v128: [0xfd, 0] }, STORE = { i32: [0x36], i64: [0x37], f32: [0x38], f64: [0x39], v128: [0xfd, 11] };
export const load = (t, o = 0) => [...LOAD[t], 0, ...u(o)], store = (t, o = 0) => [...STORE[t], 0, ...u(o)];
export const SIZE = { i32: 4, i64: 8, f32: 4, f64: 8, v128: 16 }, LET = { i: 'i32', l: 'i64', f: 'f32', d: 'f64', s: 'v128' }, OF = { i32: 'i', i64: 'l', f32: 'f', f64: 'd', v128: 's' };
// { types: [{ p, r } | bytes], imports: [[module, name, kind, bytes]], funcs: [{ t, l: [types], b: bytes, x: name }], tables: [bytes], mems: [bytes], globals: [bytes], tags: [type], exports: [[name, kind, index]], start, elems: [bytes], data: [bytes], count }
export function mod(m) {
  const sec = (id, l) => l && l.length ? (() => { const b = vec(l); return [id, ...u(b.length), ...b]; })() : [], fi = (m.imports ?? []).filter((i) => i[2] === 0).length;
  const types = (m.types ?? []).map((t) => t.p ? [0x60, ...vec(t.p.map(type)), ...vec(t.r.map(type))] : t);
  const exp = [...(m.funcs ?? []).flatMap((f, i) => f.x ? [[...name(f.x), 0, ...u(fi + i)]] : []), ...(m.exports ?? []).map(([n, k, i]) => [...name(n), k, ...u(i)])];
  const count = m.count ?? (m.data ? m.data.length : undefined), parts = [[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0], sec(1, types), sec(2, (m.imports ?? []).map(([a, b, k, d]) => [...name(a), ...name(b), k, ...d])), sec(3, (m.funcs ?? []).map((f) => u(f.t))), sec(4, m.tables), sec(5, m.mems), sec(13, (m.tags ?? []).map((t) => [0, ...u(t)])), sec(6, m.globals), sec(7, exp),
    m.start === undefined ? [] : [8, u(m.start).length, ...u(m.start)], sec(9, m.elems), count === undefined ? [] : [12, u(count).length, ...u(count)]];
  const bodies = (m.funcs ?? []).map((f) => { const b = [...vec((f.l ?? []).map((t) => [1, ...type(t)])), ...f.b.flat(Infinity), 0x0b]; return [u(b.length), b]; });
  if (bodies.length) { const head = u(bodies.length); let size = head.length; for (const [a, b] of bodies) size += a.length + b.length; parts.push([10, ...u(size), ...head]); for (const [a, b] of bodies) parts.push(a, b); }
  parts.push(sec(11, m.data)); let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; } return out;
}
export const make = (m, imports = {}) => new WebAssembly.Instance(new WebAssembly.Module(mod(m)), imports).exports;
export const said = (e) => `${e?.name ?? typeof e}: ${e?.message ?? String(e)}`.replace(/WebAssembly\.\w+\(\): /, ''), attempt = (f) => { try { return f(); } catch (e) { return said(e); } };
// Edge values, as bits.
const fb = (x) => BigInt(new Uint32Array(new Float32Array([x]).buffer)[0]), db = (x) => new BigUint64Array(new Float64Array([x]).buffer)[0], M = (1n << 64n) - 1n;
const lanes = (n, l) => l.reduce((r, x, i) => r | BigInt.asUintN(n, BigInt(x)) << BigInt(n * i), 0n);
export const EDGE = {
  i32: [0, 1, -1, 2, 31, 32, 33, 0x7f, 0x80, 0xffff8000, 0xffff, 0x7fffffff, 0x80000000, 0x55555555, -7].map((x) => BigInt.asUintN(32, BigInt(x))),
  i64: [0n, 1n, -1n, 2n, 32n, 63n, 64n, 0x80n, 0x8000n, 0x7fffffffn, 0x80000000n, 0xffffffffn, 1n << 32n, -(1n << 31n), 1n << 53n, (1n << 63n) - 1n, 1n << 63n, 0x5555555555555555n, -7n].map((x) => BigInt.asUintN(64, x)),
  f32: [...[0, -0, 1, -1, 0.5, -0.5, 1.5, 2.5, -0.99999994, 1e-45, 1.1754943508222875e-38, 3.4028234663852886e38, Infinity, -Infinity, 2147483520, 2147483648, -2147483648, 4294967040, 4294967296, 9223371487098961920, 9223372036854775808, 18446742974197923840, 8388609, 16777216].map(fb), 0x7fc00000n, 0xffc12345n, 0x7fa00001n],
  f64: [...[0, -0, 1, -1, 0.5, -0.5, 1.5, 2.5, -0.9999999999999999, 5e-324, 2.2250738585072014e-308, 1.7976931348623157e308, Infinity, -Infinity, 2147483647, 2147483647.9, 2147483648, -2147483648.9, -2147483649, 4294967295.9, 4294967296, 9223372036854774784, 9223372036854775808, 18446744073709549568, 18446744073709551616, 4503599627370497.5, 1.401298464324817e-45, 3.4028235677973366e38, 16777217].map(db), 0x7ff8000000000000n, 0xfff8000012345678n, 0x7ff4000000000001n],
  v128: [0n, M << 64n | M, lanes(8, [0, 1, -1, 127, -128, 64, 5, 0x55, 16, 15, -2, 31, 8, 7, -127, 100]), lanes(8, [255, 128, 127, 1, 0, 2, 17, 200, 3, 9, 250, 14, 12, 129, 130, 60]), lanes(16, [0, 1, -1, 32767, -32768, 255, 256, 0x5555]), lanes(16, [-32768, -32768, 32767, 2, -2, 128, -129, 65280]), lanes(32, [0x7fffffff, -2147483648, -1, 65536]), lanes(32, [-2147483648, -2147483648, 1, 3]), lanes(64, [1n << 63n, -1n]), lanes(64, [(1n << 63n) - 1n, 0x100000001n]),
    lanes(32, [fb(0), fb(-0), fb(1.5), fb(-2.5)]), lanes(32, [fb(-0), fb(0), fb(Infinity), fb(3e9)]), lanes(32, [0x7fc00000, 0xffc12345, fb(-Infinity), fb(-3e9)]), lanes(32, [fb(1e-45), fb(3.4028234663852886e38), fb(5e9), 0x7fa00001]), lanes(64, [db(-0), db(2.5)]), lanes(64, [db(0), db(-2147483649)]), lanes(64, [0x7ff8000000000000n, db(4294967295.9)]), lanes(64, [db(1e300), 0xfff4000000000001n]), lanes(64, [db(-Infinity), db(5e-324)])] };
export const hex = (t, b) => b.toString(16).padStart(2 * SIZE[t], '0');
const isNaNbits = (w, b) => w === 32 ? (b & 0x7fffffffn) > 0x7f800000n : (b & M >> 1n) > 0x7ff0000000000000n;
// NaNs whose bits WebAssembly leaves open become one. `lane` is 32 or 64, or 0 where every bit is given.
export const canon = (t, b, lane) => { if (!lane) return b; let r = 0n; for (let i = 0; i < SIZE[t] * 8; i += lane) { const x = BigInt.asUintN(lane, b >> BigInt(i)); r |= (isNaNbits(lane, x) ? (lane === 32 ? 0x7fc00000n : 0x7ff8000000000000n) : x) << BigInt(i); } return r; };
export const laneOf = (n) => /^f(32|64)\.(add|sub|mul|div|min|max|sqrt|ceil|floor|trunc|nearest|demote_f64|promote_f32)$/.test(n) || /^f(32x4|64x2)\.(add|sub|mul|div|min|max|sqrt|ceil|floor|trunc|nearest|demote_f64x2_zero|promote_low_f32x4)$/.test(n) ? +n.slice(1, 3) : 0;
export const hash = (text) => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193); return (h >>> 0).toString(16).padStart(8, '0'); };
export const bitsAt = (mem, t, at) => { const d = new DataView(mem.buffer); return SIZE[t] === 4 ? BigInt(d.getUint32(at, true)) : SIZE[t] === 8 ? d.getBigUint64(at, true) : d.getBigUint64(at, true) | d.getBigUint64(at + 8, true) << 64n; };
export const putBits = (mem, t, at, b) => { const d = new DataView(mem.buffer); if (SIZE[t] === 4) d.setUint32(at, Number(b), true); else { d.setBigUint64(at, b & M, true); if (t === 'v128') d.setBigUint64(at + 8, b >> 64n, true); } };
const AT = { i32: 0x1000, i64: 0x2000, f32: 0x3000, f64: 0x4000, v128: 0x5000 }, ALIVE = 0x6000, RESULT = 64;
// One instruction in every place: list = [[label, bytes of the instruction, parameter types, result type, lane of NaNs, edges?]]. Printed: what it gives for the edge values, its operands from memory. Every other place must give the same, and is printed only if it does not.
export function askOps(list, { simd = false, short = false } = {}) {
  let functions = 0, asked = 0, wrong = 0;
  for (const [label, code, P, R, lane = 0, edges] of list) {
    const E = P.map((t, k) => edges?.[k] ?? EDGE[t]), funcs = [], ways = [], mem = [[1, 1, 1]], at = (k, l) => [get(l), 0x41, 4, 0x74, load(P[k], AT[P[k]] + (k === 2 ? 0x400 * 3 : k * 0x400))], pt = P.map(() => 'i32');
    const types = [{ p: ['i32', 'i32', 'i32'], r: ['i32'] }, { p: P, r: [R] }], add = (key, b, l = []) => { funcs.push({ t: 0, l, b: [b, 0x41, 0], x: 'f' + funcs.length }); ways.push(key); }, all = P.map((_, k) => at(k, k)), N = P.length;
    add(['pp'], [i32(RESULT), all, code, store(R)]);
    const typed = 64; // The last function has typed parameters.
    add(['call'], [i32(RESULT), all, [0x10, 0xff, typed], store(R)]);
    add(['drop'], [all, code, 0x1a]); add(['local'], [all, code, set(3), i32(RESULT), get(3), store(R)], [R]);
    // The operands go through locals which are live after.
    if (N) add(['locals'], [all, P.map((_, k) => set(2 + N - k)), i32(RESULT), P.map((_, k) => get(3 + k)), code, store(R), P.map((t, k) => [i32(RESULT + 32 + 16 * k), get(3 + k), store(t)])], P);
    if (N === 2 && P[0] === P[1] && E[0] === E[1]) add(['same'], [i32(RESULT), at(0, 0), tee(3), get(3), code, store(R)], [P[0]]);
    const step = short ? 3 : 1;
    if (N <= 2) for (let k = 0; k < N; k++) for (let i = 0; i < E[k].length; i += step) add([k ? 'pc' : N === 2 ? 'cp' : 'c', i], [i32(RESULT), P.map((t, x) => x === k ? cst(t, E[k][i]) : at(x, x)), code, store(R)]);
    if (N === 2) for (let i = 0; i < E[0].length; i++) for (let j = 0; j < E[1].length; j++) if ((i * 7 + j) % (short ? 23 : 5) === 0) add(['cc', i, j], [i32(RESULT), cst(P[0], E[0][i]), cst(P[1], E[1][j]), code, store(R)]);
    if (R === 'i32') { const test = (n, b) => add(['test:' + n], [i32(RESULT + 16), b, store('i32')], ['i32']);
      test('if', [all, code, 4, T.i32, i32(1), 5, i32(0), 0x0b]); test('ifnot', [all, code, 0x45, 4, T.i32, i32(0), 5, i32(1), 0x0b]); test('br_if', [2, T.i32, i32(1), all, code, 0x0d, 0, 0x1a, i32(0), 0x0b]); test('br_ifnot', [2, T.i32, i32(0), all, code, 0x45, 0x0d, 0, 0x1a, i32(1), 0x0b]);
      test('select', [i32(1), i32(0), all, code, 0x1b]); test('loop', [3, 0x40, get(3), i32(1), 0x6a, tee(3), i32(3), 0x49, all, code, 0x45, 0x45, 0x71, 0x0d, 0, 0x0b, get(3), i32(2), 0x6e]); test('and1', [all, code, 0x45, i32(1), 0x73]); }
    if (R === 'i64') add(['test:eqz'], [i32(RESULT + 16), all, code, 0x50, 4, T.i32, i32(0), 5, i32(1), 0x0b, store('i32')]);
    if (R === 'i64') add(['wrap'], [i32(RESULT), all, code, set(3), i32(RESULT), get(3), 0xa7, store('i32'), i32(RESULT + 4), get(3), i64(32), 0x88, 0xa7, store('i32'), 0x1a], [R]);
    const kinds = simd ? ['i32', 'v128', 'i64', 'f32', 'v128', 'f64'] : ['i32', 'i64', 'f32', 'f64'];
    for (const n of [6, 20]) { const ts = Array.from({ length: n }, (_, i) => kinds[i % kinds.length]), base = 3, l = [...ts, 'i32', ...kinds, ...(n === 20 ? ts : [])], bad = base + n, tmp = (t) => bad + 1 + kinds.indexOf(t), held = bad + 1 + kinds.length, eq = (t, i) => [i32(16 * i), load(t, ALIVE), ...(t === 'v128' ? [0xfd, 0x51, 0xfd, 0x53] : [{ i32: 0x47, i64: 0x52, f32: 0x5c, f64: 0x62 }[t]]), get(bad), 0x72, set(bad)];
      funcs.push({ t: 0, l, x: 'f' + funcs.length, b: [n === 20 ? ts.map((t, i) => [i32(16 * i), load(t, ALIVE), set(held + i)]) : [], ts.map((t, i) => [i32(16 * i), load(t, ALIVE)]), i32(RESULT), all, code, store(R), ts.map((t, i) => { const k = n - 1 - i; return [set(tmp(ts[k])), get(tmp(ts[k])), eq(ts[k], k)]; }), n === 20 ? ts.map((t, i) => [get(held + i), eq(t, i)]) : [], get(bad)] }); ways.push(['alive' + n]); }
    const callee = funcs.length; funcs.push({ t: 1, b: [P.map((_, k) => get(k)), code], x: 'typed' });
    for (const f of funcs) f.b = f.b.map((x) => x); const patch = (b) => b.map((x) => Array.isArray(x) ? (x.length === 3 && x[0] === 0x10 && x[1] === 0xff ? call(callee) : patch(x)) : x); funcs[1].b = patch(funcs[1].b);
    let e; try { e = make({ types, funcs, mems: mem, exports: [['m', 2, 0]] }); } catch (x) { print(`${label}: ${said(x)}`); continue; }
    functions += funcs.length; const m = e.m; P.forEach((t, k) => E[k].forEach((b, i) => putBits(m, t, AT[t] + (k === 2 ? 0xc00 : k * 0x400) + 16 * i, b))); for (let i = 0; i < 20; i++) putBits(m, 'v128', ALIVE + 16 * i, BigInt.asUintN(128, 0x3ff123456789abcd0102030405060708n * BigInt(2 * i + 1)) & 0x3fffffff3fffffff3fffffff3fffffffn);
    const one = (f, i, j, k) => { asked++; putBits(m, 'v128', RESULT, 0n); putBits(m, 'i32', RESULT + 16, 77n); try { const r = e['f' + f](i, j, k); return r ? `CHANGED ${r}` : canon(R, bitsAt(m, R, RESULT), lane); } catch (x) { return said(x); } };
    const D = [0, 1, 2].map((k) => E[k]?.length ?? 1), base = [], lines = [];
    for (let i = 0; i < D[0]; i++) { const line = []; for (let j = 0; j < D[1]; j++) for (let k = 0; k < D[2]; k++) { const r = one(0, i, j, k); base.push(r); line.push(typeof r === 'bigint' ? simd || N > 2 ? hex(R, r) : R === 'i32' ? BigInt.asIntN(32, r) : R === 'i64' ? BigInt.asIntN(64, r) : hex(R, r) : r); } lines.push(line.join(N === 1 ? '' : ' ')); }
    if (N === 1 || !lines.some((l) => l.length)) print(`${label} ${lines.join(' ')}`); else if (simd || N > 2) print(`${label} ${lines.map(hash).join(' ')}`); else { print(label); for (const l of lines) print('  ' + l); }
    if (globalThis.arguments?.[0] === 'v') lines.forEach((l) => print('   ' + l));
    const expect = (i, j, k) => base[(i * D[1] + j) * D[2] + k]; let shown = 0;
    const check = (f, w, i, j, k) => { const x = expect(i, j, k); let r = one(f, i, j, k); if (w[0].startsWith('test:') && typeof x === 'bigint') { if (typeof r === 'bigint') r = bitsAt(m, 'i32', RESULT + 16); if (r === BigInt(x !== 0n)) return; } else if (w[0] === 'drop' && typeof x === 'bigint') { if (r === 0n) return; } else if (r === x) return; if (w[0] === 'locals' || true) { wrong++; if (shown++ < 4) print(`  WRONG ${label} ${w.join(' ')} at ${P.map((t, y) => hex(t, E[y][[i, j, k][y]])).join(', ')}: ${typeof r === 'bigint' ? r.toString(16) : r}, not ${typeof x === 'bigint' ? x.toString(16) : x}`); } };
    ways.forEach((w, f) => { if (!f) return; const S = short ? 2 : 1; if (w[0] === 'cc') return check(f, w, w[1], w[2], 0); if (w[0] === 'cp' || w[0] === 'c') { for (let j = 0; j < D[1]; j++) check(f, w, w[1], j, 0); return; } if (w[0] === 'pc') { for (let i = 0; i < D[0]; i++) check(f, w, i, w[1], 0); return; } if (w[0] === 'same') { for (let i = 0; i < Math.min(D[0], D[1]); i++) check(f, w, i, i, 0); return; }
      for (let i = 0; i < D[0]; i += N === 1 ? 1 : S) for (let j = 0; j < D[1]; j++) for (let k = 0; k < D[2]; k++) check(f, w, i, j, k); });
  }
  print(`${list.length} instructions, ${functions} functions, ${asked} asked, ${wrong} wrong`);
}
export const simple = (test) => OPS.filter(([n, c, sig, g]) => /^(simple_non_const|numeric_with_sig|simple_extended_const|sign_extension)$/.test(g) && /^\w_\w+$/.test(sig) && !/_v$|^v_/.test(sig) && !/^(data|elem|table|memory)\./.test(n) && test(n)).map(([n, c, sig]) => [n, op(c), [...sig.slice(2)].map((x) => LET[x]), LET[sig[0]], laneOf(n)]);
