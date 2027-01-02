// One condition in a function with hundreds of objects made Maglev compile for half a minute: eight seconds are allowed, where Linux takes 0.2.
// Flags: --allow-natives-syntax
// Tiers: default,maglev
for (const n of [450, 550, 700, 1000]) { const rep = (f, s = '') => Array.from({ length: n }, (_, i) => f(i)).join(s);
  const f = (0, eval)(`(x)=>{${rep((i) => `let v${i}={a:x,b:${i}.5};`)}if(x>1000)%DeoptimizeNow();return ${rep((i) => `v${i}.a+v${i}.b`, '+')}}`);
  %PrepareFunctionForOptimization(f); f(2); f(3); %OptimizeMaglevOnNextCall(f); const from = performance.now(), r = f(2); print(n, r, f(1001), performance.now() - from < 8000 ? 'in time' : 'late'); }
