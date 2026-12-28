// Flags: --allow-natives-syntax --no-turbofan --deopt-every-n-times=13
// Each time Maglev has made f, a check in it fails for being the 13th that was asked, and f is given up. The checks of this loop are branches of their own (a bound, a Smi, an overflow), which were not counted: f stayed.
function f(a, n) { let s = 0; for (let i = 0; i < 20; i++) { s += a[i % a.length] + n; if (s > 1e6) s -= 1e6; } return s; }
%PrepareFunctionForOptimization(f); f([1, 2, 3], 1); f([1, 2, 3], 1);
let sum = 0, given_up = 0;
for (let r = 0; r < 30; r++) { %OptimizeMaglevOnNextCall(f); for (let i = 0; i < 20; i++) sum += f([1, 2, 3], i); if (!%ActiveTierIsMaglev(f)) given_up++; }
print(sum, given_up);
