// Flags: --allow-natives-syntax --expose-gc
// Limit: 200
// Thousands of functions are made, optimised, called, dropped and collected, so that the numbers of the code tables are given out again and again. Some stay, and are called again after others took the
// numbers around them: callers that hold a copy of their callee, of which one or the other is replaced, thrown out by a deoptimisation, or gone.
let seed = 7; const R = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) | 0, (seed >>> 16) % n);
const ROUNDS = 16, EACH = 40, kept = []; let sum = 0, wrong = 0, called = 0;
function make(k) { const m = R(5);
  // The callee is a constant of the caller, so an optimising compiler knows it.
  const pair = new Function(`const f${k} = function(a, b) { ${m === 4 ? 'try { if (a === 77) throw b; } catch (e) { return e + 1; }' : ''} return (a + b * ${k}) ${m === 1 ? '+ 0.5' : '| 0'}; };
    let which = f${k}; const g${k} = function(a) { ${m === 2 ? `let s = 0; for (let i = 0; i < 3; i++) s = (s + f${k}(a, i)) | 0; return s;` : m === 3 ? `return a > 100 ? f${k}(a, 1) + g${k}(a - 100) : f${k}(a, 2);` : `return f${k}(a, 3) - 1;`} };
    return [f${k}, g${k}];`)();
  const f = (a, b) => m === 4 && a === 77 ? b + 1 : m === 1 ? a + b * k + 0.5 : (a + b * k) | 0;
  const g = (a) => m === 2 ? (((f(a, 0) + f(a, 1)) | 0) + f(a, 2)) | 0 : m === 3 ? (a > 100 ? f(a, 1) + g(a - 100) : f(a, 2)) : f(a, 3) - 1;
  return { pair, f, g, k, m }; }
const opt = (fn, ...args) => { %PrepareFunctionForOptimization(fn); fn(...args); fn(...args); if (R(2)) %OptimizeMaglevOnNextCall(fn); else %OptimizeFunctionOnNextCall(fn); fn(...args); };
const check = (o) => { const a = R(300); called += 2; const x = o.pair[1](a), y = o.pair[0](a, 5); if (x !== o.g(a) || y !== o.f(a, 5)) { wrong++; if (wrong < 5) print('wrong', o.k, o.m, a, x, o.g(a), y, o.f(a, 5)); } sum = (sum + x + y) % 1000003; };
for (let r = 0; r < ROUNDS; r++) {
  for (let i = 0; i < EACH; i++) { const o = make(r * EACH + i + 1), order = R(3);
    %NeverOptimizeFunction(check);
    if (order !== 1) opt(o.pair[0], 1, 2); opt(o.pair[1], 250); if (order === 1) opt(o.pair[0], 1, 2);
    check(o); if (R(6) === 0) kept.push(o); if (R(5) === 0) opt(o.pair[0], 'x', 1); check(o); }
  if (r % 4 === 1) gc(); else if (r % 4 === 3) gc({ type: 'minor' });
  // Callers go before their callees and the other way round.
  for (const o of kept) { check(o); const what = R(12); if (what === 0) %DeoptimizeFunction(o.pair[0]); else if (what === 1) %DeoptimizeFunction(o.pair[1]); else if (what === 2) opt(o.pair[0], 3, 4); check(o); }
  while (kept.length > 60) kept.splice(R(kept.length), 1); }
print(ROUNDS * EACH, called, wrong, Math.round(sum));
