// Flags: --allow-natives-syntax --harmony-struct --shared-string-table --expose-gc
// Atomics over the fields of shared structs and shared arrays: numbers of all kinds, strings, other shared objects; through collections.
const S = new SharedStructType(['a', 'b', 'c', 'd']), show = (v) => v === undefined ? 'undefined' : v === null ? 'null' : typeof v === 'object' ? 'object ' + (v instanceof S ? 'S' + show(v.d) : Array.isArray(v) ? 'array' : 'shared') : Object.is(v, -0) ? '-0' : typeof v === 'string' ? JSON.stringify(v.slice(0, 20)) + v.length : String(v);
const inner = new S(); inner.d = 77; const arr = new SharedArray(5);
const V = [0, -0, 1, -1, 2 ** 30 - 1, 2 ** 30, -(2 ** 30), 2 ** 31, 0.5, NaN, Infinity, 'x', '\u4e2d', 'a'.repeat(5000), 'cons' + 'x'.repeat(30), true, false, null, undefined, inner, arr];
const field = (o, k, v) => Atomics.exchange(o, k, v), store = (o, k, v) => Atomics.store(o, k, v), load = (o, k) => Atomics.load(o, k), cas = (o, k, e, v) => Atomics.compareExchange(o, k, e, v), plain = (o, v) => { o.c = v; return o.c; }, element = (o, i, v) => { o[i] = v; return o[i]; };
for (const f of [field, store, load, cas, plain, element]) %PrepareFunctionForOptimization(f);
const s = new S(), t = new SharedArray(8);
for (let round = 0; round < 40; round++) { for (const v of V) { field(s, 'a', v); store(s, 'b', v); load(s, 'a'); cas(s, 'a', v, V[round % V.length]); plain(s, v); element(t, round % 8, v); field(t, round % 8, v); } }
for (const v of V) { store(s, 'a', V[3]); const line = [show(field(s, 'a', v)), show(load(s, 'a')), show(store(s, 'b', v)), show(s.b), show(plain(s, v)), show(element(t, 3, v)), show(field(t, 3, V[5])), show(load(t, 3))];
  for (const e of [v, V[0], V[8], V[11]]) { s.a = v; line.push(show(cas(s, 'a', e, V[13])) + '>' + show(s.a)); } gc({ type: 'minor' }); line.push(show(s.a), show(t[3]), show(s.d)); print(show(v) + ': ' + line.join(' | ')); }
for (const bad of [{}, [], () => 1, Symbol('x'), 5n, new Date()]) for (const f of [() => field(s, 'a', bad), () => store(s, 'a', bad), () => plain(s, bad), () => element(t, 0, bad), () => cas(s, 'a', 1, bad), () => field(s, 'no', 1), () => load(s, 'no'), () => field(t, 9, 1), () => { s.zz = 1; }, () => { 'use strict'; t[9] = 1; }]) { let r; try { r = show(f()); } catch (x) { r = x.name + ' ' + x.message; } print(typeof bad, r); }
// Many live through full collections, reached from shared objects alone.
const chain = []; for (let i = 0; i < 3000; i++) { const n = new S(); n.a = i; n.b = 'n' + i; n.c = i ? chain[i - 1] : null; n.d = i + 0.5; chain.push(n); if (i % 1000 === 0) gc(); }
let p = chain.pop(); chain.length = 0; gc(); gc(); let sum = 0, count = 0, text = 0; for (; p; p = p.c) { sum += p.a + p.d; count++; text += p.b.length; } print(count, sum, text);
