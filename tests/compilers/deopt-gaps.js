// Flags: --allow-natives-syntax --single-threaded --deopt-every-n-times=101
// How many calls lie between two deopts of --deopt-every-n-times: n over the checks a call asks. A check that is counted twice or not at all, or a count that does not begin anew after a deopt, changes them.
const opt = (f) => { %OptimizeFunctionOnNextCall(f); }, on = (f) => %ActiveTierIsTurbofan(f);
const a = [1, 2, 3, 4], o = { x: 1, y: { z: 2 } };
const fs = { add: (i) => (i + 1) | 0, sum: (i) => i + 1, load: (i) => a[i & 3], prop: (i) => o.y.z + i, loop: (i) => { let s = 0; for (let k = 0; k < 10; k++) s += a[k & 3]; return s; },
  arms: (i) => { switch (i & 7) { case 0: return a[0] + i; case 1: return a[1] - i; case 2: return a[2] * 3; case 3: return o.x + i; default: return i + 7; } },
  inner: (i) => { const q = (v) => v + a[v & 3]; return q(i) + q(i + 1); } };
const never = (f, x) => f(x); %NeverOptimizeFunction(never);
for (const k in fs) { const f = fs[k]; %PrepareFunctionForOptimization(f); for (let i = 0; i < 16; i++) never(f, i);
  const gaps = []; opt(f); never(f, 0); let since = 0;
  for (let i = 0; i < 40000 && gaps.length < 12; i++) { never(f, i & 1023); since++; if (!on(f)) { gaps.push(since); since = 0; %PrepareFunctionForOptimization(f); never(f, 1); opt(f); never(f, 0); } }
  gaps.sort((x, y) => x - y); print(k, 'calls between', gaps.length ? gaps[0] + ' ' + gaps[gaps.length >> 1] + ' ' + gaps.at(-1) : 'never'); }
