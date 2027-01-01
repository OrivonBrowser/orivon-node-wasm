// Flags: --allow-natives-syntax
// Tiers: maglev turbofan turbolev
// Every builtin a compiler draws in, gone back to after a deopt: lazy (the callback throws away the code) and eager (the array changes under the loop).
const calls = {
  every: 'a.every(CB_TRUE)', some: 'a.some(CB_FALSE)', find: 'a.find(CB_FALSE)', findIndex: 'a.findIndex(CB_FALSE)', findLast: 'a.findLast(CB_FALSE)', findLastIndex: 'a.findLastIndex(CB_FALSE)',
  map: 'a.map(CB_SAME).join()', filter: 'a.filter(CB_TRUE).join()', forEach: '(a.forEach(CB_SAME), 1)', reduce: 'a.reduce(CB_SUM)', reduceInit: 'a.reduce(CB_SUM, 7)', reduceRight: 'a.reduceRight(CB_SUM)', reduceRightInit: 'a.reduceRight(CB_SUM, 7)',
  sort: 'a.slice().sort((x, y) => { touch(a, 1); return y - x; }).join()', toSorted: 'a.toSorted((x, y) => { touch(a, 1); return y - x; }).join()',
};
const bodies = { CB_TRUE: '(v, i) => { touch(a, i); return true; }', CB_FALSE: '(v, i) => { touch(a, i); return false; }', CB_SAME: '(v, i) => { touch(a, i); return v; }', CB_SUM: '(s, v, i) => { touch(a, i); return s + v; }' };
const changes = { lazy: (a) => %DeoptimizeFunction(cur), grow: (a) => { a.push(9); a.pop(); a[a.length - 1] = 2.5; }, kind: (a) => { a[a.length - 1] = {}; }, shrink: (a) => { a.pop(); }, hole: (a) => { delete a[a.length - 2]; }, proto: (a) => { a.foo = 1; } };
let cur, what, at, seen;
function touch(a, i) { if (what && seen++ === at) changes[what](a); }
const starts = [() => [1, 2, 3, 4, 5], () => [1.5, 2.5, 3.5, 4.5], () => [1, , 3, , 5]];
for (const [name, call] of Object.entries(calls)) for (const change of Object.keys(changes)) for (const [k, start] of starts.entries()) for (const where of [0, 2]) {
  const f = new Function('touch', `return function f(a) { return ${call.replace(/CB_[A-Z]+/, (m) => bodies[m])}; }`)(touch); cur = f; what = undefined; let r;
  try { %PrepareFunctionForOptimization(f); f(start()); f(start()); %OptimizeFunctionOnNextCall(f); f(start()); what = change; at = where; seen = 0; const a = start(); r = [f(a), a.join()].join('|'); seen = 0; r += '|' + f(start()); } catch (e) { r = e.constructor.name; }
  print(name, change, k, where, r);
}
const others = {
  create: ['s', 'return new String(s) + ""'], str: ['s', 'return String(s)'], await: ['s', 'return (async () => { const v = await s; touch(null, 0); await 0; return v + ""; })()'],
  forof: ['s', 'let r = ""; for (const v of s) r += v; return r'], destr: ['s', 'const [x, , y] = s; return [x, y].join()'],
};
const it = (n) => ({ [Symbol.iterator]() { let i = 0; return { next() { touch(null, i); return { get done() { touch(null, i); return i >= n; }, get value() { touch(null, i); return i++; } }; } }; } });
(async () => { for (const [name, [arg, text]] of Object.entries(others)) for (const where of [0, 1, 2, 3, 4, 5]) {
  const f = new Function('touch', arg, text).bind(null, touch); const g = new Function('touch', `return function g(${arg}) { ${text} }`)(touch); cur = g; what = undefined;
  const make = () => name === 'create' || name === 'str' || name === 'await' ? { toString() { touch(null, 0); return 'o'; } } : it(4);
  let r; try { %PrepareFunctionForOptimization(g); await g(make()); await g(make()); %OptimizeFunctionOnNextCall(g); await g(make()); what = 'lazy'; at = where; seen = 0; r = await g(make()); what = undefined; r += '|' + await g(make()); } catch (e) { r = e.constructor.name; }
  print(name, where, String(r));
} })();
