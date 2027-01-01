// Flags: --expose-gc
// Tiers: direct default liftoff wasmturbo
// Objects of WebAssembly at their edges: arrays of every kind of element, empty, at each size where another way of making or filling them begins, and too large; ranges that end at, or one past, the last element; structs with every kind of field;
// each value held to each type, through ref.test, ref.cast, br_on_cast and br_on_cast_fail, with eight types that inherit from one another; and what each instruction says of null.
const u = (n) => { const r = []; n >>>= 0; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; };
const si = (n) => { const r = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { r.push(b); return r; } r.push(b | 128); } };
const vec = (l) => [...u(l.length), ...l.flat()], sec = (id, b) => [id, ...u(b.length), ...b], str = (s) => vec([...s].map((c) => c.charCodeAt()));
const I32 = 0x7f, I64 = 0x7e, F32 = 0x7d, F64 = 0x7c, V = 0x7b, ANY = 0x6e, EXT = 0x6f, EQ = 0x6d, I31 = 0x6c, STRUCT = 0x6b, ARRAY = 0x6a, NONE = 0x71, FUNC = 0x70, NOFUNC = 0x73, NOEXT = 0x72;
const types = [], addType = (t) => types.push(t) - 1, L = (i) => [0x20, ...u(i)], c32 = (n) => [0x41, ...si(n)], N = (h) => [0x63, ...(typeof h === 'number' ? si(h) : [h[0]])], NN = (h) => [0x64, ...(typeof h === 'number' ? si(h) : [h[0]])];
// Eight open structs, each below the one before, and one that is final.
for (let i = 0; i < 8; i++) addType([0x50, ...(i ? [1, i - 1] : [0]), 0x5f, 1, I32, 1]);
const FINAL = addType([0x5f, 1, I32, 1]), WIDE = addType([0x5f, 9, 0x78, 1, 0x77, 1, I32, 1, I64, 1, F32, 1, F64, 1, V, 1, ANY, 1, EXT, 1]);
// Of each element: its type, how an i32 becomes one, how one becomes what a function gives back, that type.
const ELEMS = { i8: [[0x78], [], [], [I32], 's'], i16: [[0x77], [], [], [I32], 's'], i32: [[I32], [], [], [I32]], i64: [[I64], [0xac, 0x42, 0x83, 0x80, 0x80, 0x80, 0x30, 0x7e], [], [I64]], f32: [[F32], [0xb2], [0xbb], [F64]], f64: [[F64], [0xb7], [], [F64]],
  v128: [[V], [0xfd, 17], [0x22, 9, 0xfd, 29, 0, ...L(9), 0xfd, 29, 1, 0x7c], [I64]], any: [[ANY], [0xfb, 28], [], [ANY]] };
const VT = { v128: V }, funcs = [], exportsOf = [], fn = (name, p, r, body, locals = []) => { exportsOf.push(name); funcs.push([addType([0x60, ...vec(p), ...vec(r)]), [...vec(locals), ...body, 0x0b]]); };
for (const [name, [e, to, out, r, packed]] of Object.entries(ELEMS)) {
  const a = ELEMS[name].a = addType([0x5e, ...e, 1]), T = N(a), t = u(a), pad = Array(8).fill([I32]), loc = [[1, V]];
  fn(name + '_mk', [[I32], [I32]], [T], [...L(0), ...to, ...L(1), 0xfb, 6, ...t]);
  fn(name + '_def', [[I32]], [T], [...L(0), 0xfb, 7, ...t]);
  fn(name + '_len', [T], [[I32]], [...L(0), 0xfb, 15]);
  const pads = [[7, I32], [1, name === 'v128' ? V : I32]];
  for (const [n, op] of packed ? [['_get', 12], ['_getu', 13]] : [['_get', 11]]) fn(name + n, [T, [I32]], [r], [...L(0), ...L(1), 0xfb, op, ...t, ...out], pads);
  fn(name + '_set', [T, [I32], [I32]], [], [...L(0), ...L(1), ...L(2), ...to, 0xfb, 14, ...t]);
  fn(name + '_fill', [T, [I32], [I32], [I32]], [], [...L(0), ...L(1), ...L(2), ...to, ...L(3), 0xfb, 16, ...t]);
  fn(name + '_copy', [T, [I32], T, [I32], [I32]], [], [...L(0), ...L(1), ...L(2), ...L(3), ...L(4), 0xfb, 17, ...t, ...t]);
  for (const n of [0, 1, 5, 300]) fn(name + '_fix' + n, [[I32]], [T], [...Array.from({ length: n }, (_, i) => [...L(0), ...c32(i), 0x6a, ...to]).flat(), 0xfb, 8, ...t, ...u(n)]);
}
const wide = [...L(0), ...L(0), ...L(0), ...L(0), 0xac, ...L(0), 0xb2, ...L(0), 0xb7, ...L(0), 0xfd, 17, ...L(0), 0xfb, 28, ...L(1)];
fn('wide_mk', [[I32], [EXT]], [N(WIDE)], [...wide, 0xfb, 0, WIDE]); fn('wide_def', [], [N(WIDE)], [0xfb, 1, WIDE]);
fn('wide_get', [N(WIDE)], [[I32], [I32], [I32], [I32], [I32], [I64], [F64], [F64], [I64], [ANY], [EXT]], [...[[3, 0], [4, 0], [3, 1], [4, 1]].map(([op, f]) => [...L(0), 0xfb, op, WIDE, f]).flat(), ...[2, 3, 4, 5, 6, 7, 8].map((f) => [...L(0), 0xfb, 2, WIDE, f, ...(f === 4 ? [0xbb] : f === 6 ? [0x22, 1, 0xfd, 29, 0, ...L(1), 0xfd, 29, 1, 0x7c] : [])]).flat()], [[1, V]]);
fn('wide_set', [N(WIDE), [I32], [EXT]], [], [[0], [1], [2], [3, 0xac], [4, 0xb2], [5, 0xb7], [6, 0xfd, 17], [7, 0xfb, 28]].map(([f, ...to]) => [...L(0), ...L(1), ...to, 0xfb, 5, WIDE, f]).flat().concat(L(0), L(2), 0xfb, 5, WIDE, 8));
for (let i = 0; i <= FINAL; i++) { fn('new' + i, [[I32]], [N(i)], [...L(0), 0xfb, 0, i]); fn('field' + i, [N(i)], [[I32]], [...L(0), 0xfb, 2, i, 0]); fn('put' + i, [N(i)], [], [...L(0), ...c32(5), 0xfb, 5, i, 0]); }
fn('i31', [[I32]], [[ANY]], [...L(0), 0xfb, 28]); fn('i31s', [N([I31])], [[I32]], [...L(0), 0xfb, 29]); fn('i31u', [N([I31])], [[I32]], [...L(0), 0xfb, 30]); fn('some', [[ANY]], [[ANY]], [...L(0), 0xd4]); fn('of', [[EXT]], [[ANY]], [...L(0), 0xfb, 26]); fn('to', [[ANY]], [[EXT]], [...L(0), 0xfb, 27]); fn('same', [N([EQ]), N([EQ])], [[I32]], [...L(0), ...L(1), 0xd3]);
// (value) -> what ref.test says, and which way br_on_cast and br_on_cast_fail go; and the cast by itself. From the type that the value is known to have to another.
const TO = { eq: [EQ], i31: [I31], struct: [STRUCT], array: [ARRAY], none: [NONE], any: [ANY], T0: 0, T1: 1, T2: 2, T3: 3, T4: 4, T7: 7, final: FINAL, wide: WIDE, ai8: ELEMS.i8.a, aany: ELEMS.any.a }, BELOW = { any: Object.keys(TO), eq: Object.keys(TO).filter((k) => k !== 'any'), struct: ['struct', 'none', 'T0', 'T1', 'T2', 'T3', 'T4', 'T7', 'final', 'wide'], T0: ['none', 'T0', 'T1', 'T2', 'T3', 'T4', 'T7'], T2: ['T2', 'T3', 'T4', 'T7', 'none'] };
const h = (k) => typeof k === 'number' ? si(k) : k, casts = [];
for (const [from, below] of Object.entries(BELOW)) for (const k of below) for (const null_ of [0, 1]) {
  const F = TO[from], H = TO[k], first = [...L(0), 0xfb, 23, ...h(F)], name = `${from}>${k}${null_ ? '?' : ''}`, R = (null_ ? N : NN)(H); casts.push(name);
  fn('t ' + name, [[ANY]], [[I32]], [...first, 0xfb, 20 + null_, ...h(H)]);
  fn('c ' + name, [[ANY]], [[ANY]], [...first, 0xfb, 22 + null_, ...h(H)]);
  fn('b ' + name, [[ANY]], [[I32]], [0x02, ...R, ...first, 0xfb, 24, 1 | null_ << 1, 0, ...h(F), ...h(H), 0x1a, ...c32(0), 0x0f, 0x0b, 0x1a, ...c32(1)]);
  fn('f ' + name, [[ANY]], [[I32]], [0x02, ...N(F), ...first, 0xfb, 25, 1 | null_ << 1, 0, ...h(F), ...h(H), 0x1a, ...c32(1), 0x0f, 0x0b, 0x1a, ...c32(0)]);
}
const bytes = new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, vec(types)), ...sec(3, vec(funcs.map(([t]) => u(t)))), ...sec(7, vec(exportsOf.map((n, i) => [...str(n), 0, ...u(i)]))), ...sec(10, vec(funcs.map(([, b]) => [...u(b.length), ...b])))]);
const x = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports, tell = (f) => { try { const v = f(); return typeof v === 'object' && v !== null ? 'object' : String(v); } catch (e) { return e.name + ': ' + e.message; } };
let junk; const hash = (list) => { let s = 17; for (const v of list) for (const c of String(v)) s = Math.imul(s ^ c.charCodeAt(), 0x01000193) >>> 0; return s.toString(16); };
for (const name of Object.keys(ELEMS)) {
  const g = (n) => x[name + '_' + n], all = (a) => { const r = []; for (let i = 0; i < g('len')(a); i++) r.push(g('get')(a, i)); return hash(r); }, size = { i8: 1, i16: 2, i32: 4, f32: 4, any: 4, i64: 8, f64: 8, v128: 16 }[name];
  for (const bytes of [0, 1, 2, 3, 4, 8, 16, 24, 248, 252, 256, 257, 260, 272, 4096, 32736, 32748, 32752, 32756, 32760, 32768, 32784, 131040, 131072, 140000, 300000]) { if (bytes % size) continue; const n = bytes / size;
    for (let i = 0; i < 3; i++) { const a = g('mk')(-77 + i, n), b = g('def')(n); junk = Array.from({ length: 50 }, (_, k) => [k]); if (i === 1) gc({ type: 'minor' }); if (i === 2 || n < 100) print(name, n, g('len')(a), g('len')(b), all(a), all(b)); } }
  for (const n of [-1, 0x7fffffff, 0x40000000, ...(size > 2 ? [0x10000000] : [])]) print(name, 'too many', n, tell(() => g('mk')(1, n)), tell(() => g('def')(n)));
  for (const n of [0, 1, 5, 300]) { const a = g('fix' + n)(120); gc({ type: 'minor' }); print(name, 'fixed', n, g('len')(a), all(a)); }
  const a = g('fix300')(-140), b = g('def')(70); if (x[name + '_getu']) print(name, 'unsigned', g('getu')(a, 0), g('getu')(a, 299), g('get')(a, 0));
  for (const i of [-1, 299, 300, 301, 0x7fffffff, -0x80000000, 0x10000000, 0x20000000, 0x40000000]) print(name, 'at', i, tell(() => g('get')(a, i)), tell(() => g('set')(a, i, i)));
  for (const [i, n] of [[0, 0], [300, 0], [301, 0], [0, 300], [0, 301], [299, 1], [299, 2], [1, -1], [-1, 1], [-1, 2], [7, 13]]) print(name, 'fill', i, n, tell(() => g('fill')(a, i, i + n, n)), all(a));
  for (const [i, j, n] of [[0, 0, 70], [0, 1, 70], [231, 0, 70], [230, 0, 70], [0, 70, 0], [0, 71, 0], [301, 0, 0], [5, 5, -1], [100, 3, 9]]) print(name, 'copy', i, j, n, tell(() => g('copy')(a, i, b, j, n)), tell(() => g('copy')(b, j, a, i, n)), all(a), all(b));
  g('copy')(a, 3, a, 0, 200); const one = all(a); g('copy')(a, 0, a, 9, 200); print(name, 'onto itself', one, all(a)); gc(); print(name, 'after a collection', all(a), all(b));
  print(name, 'null', ...[[g('len'), null], [g('get'), null, 0], [g('set'), null, 0, 0], [g('fill'), null, 0, 0, 0], [g('fill'), null, 9, 0, 9], [g('copy'), null, 0, a, 0, 0], [g('copy'), a, 0, null, 0, 0], [g('copy'), a, 999, null, 0, 9]].map(([f, ...p]) => tell(() => f(...p))));
}
const js = { a: 1 }; for (const w of [x.wide_mk(-129, js), x.wide_mk(0x12345678, 'text'), x.wide_def()]) { gc({ type: 'minor' }); const r = x.wide_get(w); print('wide', ...r.map((v) => v === js ? 'js' : String(v))); x.wide_set(w, 65407, js); gc(); print('wide set', ...x.wide_get(w).map((v) => v === js ? 'js' : String(v))); }
print('wide null', tell(() => x.wide_get(null)), tell(() => x.wide_set(null, 1, null)));
for (const n of [0, 1, -1, 0x3fffffff, 0x40000000, -0x40000000, -0x40000001, 0x7fffffff]) print('i31', n, x.i31(n), x.i31s(x.i31(n)), x.i31u(x.i31(n)), x.same(x.i31(n), x.i31(n)));
for (const v of [null, undefined, 0, -0, 1.5, 2 ** 30, 2 ** 30 - 1, -(2 ** 30), -(2 ** 30) - 1, 2 ** 31, NaN, 'a', true, 5n]) print('extern', String(v), Object.is(x.to(x.of(v)), v) || String(x.to(x.of(v))), tell(() => x.i31s(x.of(v))));
print('null', ...[x.i31s, x.i31u, x.some, x.field0, x.put0, x.field8, x.put8].map((f) => tell(() => f(null))));
const values = { null: null, i31: x.i31(7), ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i < 8 ? 'T' + i : 'final', x['new' + i](i)])), wide: x.wide_def(), ai8: x.i8_def(3), ai16: x.i16_def(3), aany: x.any_def(1), object: x.of(js), number: 1.5, string: 'text', function: x.i31 };
for (const c of casts) for (const [k, v] of Object.entries(values)) { const r = ['t ', 'b ', 'f '].map((o) => tell(() => x[o + c](v))), s = tell(() => x['c ' + c](v)), same = s.startsWith('Runtime') || (() => { const w = x['c ' + c](v); return w === v || w; })(); print(c, k, new Set(r).size === 1 ? r[0] : r.join(), s, same); }
