// A switch of 65,521 cases, one more than the table of a branch may have, optimized.
// Flags: --allow-natives-syntax
let s = ''; for (let i = 0; i < 65521; i++) s += `case ${i}:` + (i % 1000 === 999 ? `r += ${i}; break;` : '');
const f = eval(`(function f(x) { let r = 1; switch (x) { ${s} return 5; default: r = -1; } return r; })`);
%PrepareFunctionForOptimization(f); f(1); f(3000); %OptimizeFunctionOnNextCall(f); f(7);
for (const x of [0, 7, 999, 1000, 32767, 32768, 64999, 65000, 65519, 65520, 65521, -1, 0.5, 2 ** 32, '7', NaN]) print(x, f(x));
