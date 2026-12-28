// Flags: --allow-natives-syntax --expose-gc
// Optimized functions whose callee's code is known, and what may become of that code: it is replaced, thrown away, made anew, and its number given to another function's.
// Bodies that no compiler puts into their callers.
const pad = Array.from({ length: 60 }, (_, i) => `if (x === ${1000 + i}) { t += "${i}"; x = x * 3 | 0; }`).join('\n');
const make = (name, tail) => (0, eval)(`(function ${name}(x) { let t = ""; ${pad}\n ${tail} })`);
const tiers = { maglev: f => { %PrepareFunctionForOptimization(f); return () => %OptimizeMaglevOnNextCall(f); }, turbofan: f => { %PrepareFunctionForOptimization(f); return () => %OptimizeFunctionOnNextCall(f); } };
const show = [];
for (const outer of ['maglev', 'turbofan']) for (const inner of ['maglev', 'turbofan']) {
  globalThis.other = 5;
  globalThis.leaf = make('leaf', 'if (x < 0) throw new Error("below " + x); return x + other;');
  globalThis.middle = make('middle', 'return leaf(x) + 1;');
  globalThis.top_ = make('top_', 'try { return middle(x) + leaf(x + 1); } catch (e) { return e.message + " " + e.stack.split("\\n").slice(1, 4).map(l => l.trim().split(" ")[1]).join(","); }');
  const warm = (f, tier) => { const go = tiers[tier](f); f(1); f(2); go(); f(3); };
  warm(leaf, inner); warm(middle, inner); warm(top_, outer);
  let s = 0; for (let i = 0; i < 500; i++) s += top_(i);
  // Through both callees.
  show.push(s, top_(-7), top_(1.5), top_(1000));
  // The leaf's code goes, its caller's stays.
  %DeoptimizeFunction(leaf); show.push(top_(4)); warm(leaf, outer); show.push(top_(5));
  // A deopt of a waiting caller, asked for by its callee.
  globalThis.leaf2 = make('leaf2', 'if (x === 77) { %DeoptimizeFunction(caller2); %DeoptimizeFunction(leaf2); } return x * 2;'); globalThis.caller2 = make('caller2', 'const a = leaf2(x), b = leaf2(x + 1); return a + "," + b;');
  warm(leaf2, inner); warm(caller2, outer); show.push(caller2(77), caller2(78)); warm(leaf2, inner); show.push(caller2(77), caller2(76));
  // Each calls the other, whichever has code first.
  globalThis.even = make('even', 'return x === 0 ? 1 : odd(x - 1);'); globalThis.odd = make('odd', 'return x === 0 ? 0 : even(x - 1);');
  warm(even, inner); warm(odd, outer); warm(even, outer); show.push(even(900), odd(901), even(901));
}
// Codes come and go, so that numbers are given again, while a caller stays that knew the first of them.
globalThis.count = 0; globalThis.first = make('first', 'count++; return x + 1;'); globalThis.stays = make('stays', 'return first(x) * 2;');
{ const a = tiers.maglev(first); first(1); first(2); a(); first(3); const b = tiers.maglev(stays); stays(1); stays(2); b(); stays(3); }
let sum = 0;
for (let round = 0; round < 60; round++) {
  if (round % 7 === 3) { %DeoptimizeFunction(first); gc(); }
  for (let k = 0; k < 6; k++) { const f = make('f' + k, `return x - ${round * 10 + k};`); const go = tiers[k & 1 ? 'maglev' : 'turbofan'](f); f(1); f(2); go(); sum += f(round); }
  if (round % 5 === 0) gc();
  if (round % 7 === 5) { const go = tiers.maglev(first); first(1); go(); first(1); }
  sum += stays(round);
}
show.push(sum, count);
print(show.join('\n'));
