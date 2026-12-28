// Flags: --allow-natives-syntax --no-maglev
// Divisions and remainders of BigInts that fit 64 bits are machine words in optimized code. A build with debug checks ended there: it asked for a processor of 64 bits.
const mod = (a, b) => a % b, div = (a, b) => a / b, some = [7n, -7n, 3n, -1n, 1n, 2n ** 40n + 1n, -(2n ** 62n)];
for (const f of [mod, div]) {
  %PrepareFunctionForOptimization(f); for (let i = 0; i < 9; i++) f(some[i % 7], some[(i + 2) % 7]);
  %OptimizeFunctionOnNextCall(f); const out = [];
  for (const a of some) for (const b of some) out.push(f(a, b));
  print(out.join(' '));
  for (const [a, b] of [[1n, 0n], [-(2n ** 63n), -1n], [2n ** 70n, 3n]]) { try { print(f(a, b)); } catch (e) { print(e); } %PrepareFunctionForOptimization(f); f(5n, 3n); %OptimizeFunctionOnNextCall(f); }
}
