// Flags: --allow-natives-syntax
// Tiers: maglev
// A thousand objects, one condition after them, then all their fields: Maglev still knows after the condition what it knew before (1430). Were each object's map checked again, compiling would take a hundred times as long as
// without the condition: 27 s in place of 0.3.
const n = 1000, rep = (f, s = '') => Array.from({ length: n }, (_, i) => f(i)).join(s);
const time = (condition) => { const f = (0, eval)(`(x)=>{${rep((i) => `let v${i}={a:x,b:${i}.5};`)}${condition}return ${rep((i) => `v${i}.a+v${i}.b`, '+')}}`);
  %PrepareFunctionForOptimization(f); f(2); f(3); const from = performance.now(); %OptimizeMaglevOnNextCall(f); print(f(2), f(3)); const took = performance.now() - from; print(f(2.5), f(1001)); return took; };
const without = time(''), withOne = time('if(x>1000)%DeoptimizeNow();');
print(withOne < 6 * without + 3000 ? 'in time' : `${Math.round(without)} ms without the condition, ${Math.round(withOne)} ms with it`);
