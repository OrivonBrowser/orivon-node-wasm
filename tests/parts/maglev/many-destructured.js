// Flags: --allow-natives-syntax --concurrent-recompilation
// Tiers: default
// Limit: 120
// Functions that take apart some 1,500 arrays each, several at once with Maglev: what it knows at each join took 2 GB for one.
// The .txt is what the native d8 prints with --no-maglev: with Maglev it wants 15 GB for each.
const p = [];
for (let i = 0; i < 8; i++) p.push([i, i + 1]);
const make = (n) => {
  let body = 'let s = 0;\n';
  for (let i = 0; i < n; i++) body += `{ const [a${i}, b${i}] = p[${i} & 7]; s += a${i} + b${i}; }\n`;
  return new Function('p', body + 'return s;');
};
const all = [];
for (const n of [100, 700, 1500, 1501, 1502, 1503]) {
  const f = make(n);
  %PrepareFunctionForOptimization(f);
  for (let i = 0; i < 10; i++) f(p);
  %OptimizeMaglevOnNextCall(f, 'concurrent');
  f(p);
  all.push([n, f]);
}
%FinalizeOptimization();
for (const [n, f] of all) print(n, f(p), String(f([[1, 2], [3, 4.5], ['x', 'y'], new Set([5, 6]), [], [7], [1n], 'ab'].map((x, i) => (i === 6 || i === 4 || i === 5 || i === 2) ? [i, 1] : x))).slice(-40));
