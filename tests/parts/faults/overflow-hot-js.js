// A hot function with 200 locals that calls itself without end.
// Tiers: default,maglev,turbofan,turbolev,ignition,sparkplug
for (const N of [10, 28, 60, 200, 600]) { let v = '', s = ''; for (let i = 0; i < N; i++) { v += `let x${i} = (n + ${i}) | 0;`; s += `+x${i}`; }
  const f = new Function('n', `function g(n) { ${v} if (!n) return 0; const r = g(n - 1); return (r ${s}) | 0; } return g(n);`); let r; for (let i = 0; i < 2000; i++) r = f(20); print(N, r);
  for (let i = 0; i < 2; i++) { try { f(2000000); print('returned'); } catch (e) { print('caught ' + e.name); } } }
print('end');
