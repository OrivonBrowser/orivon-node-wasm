// Flags: --allow-natives-syntax --stack-size=900 --function-context-cells --function-context-cells-max-size=1000000 --always-sparkplug
// A long function that calls and never branches: the engine's optimizer needs memory that grows with the square of its calls, and 3 MB of it end the process. It is not compiled.
for (const n of [100, 33000]) {
  const f = (0, eval)(`(function (x) { "use strict"; var ${Array.from({ length: n }, (_, i) => `r${i}=${i & 63}`).join(",")}; eval("1"); return x + r${n - 1}; })`);
  let sum = 0; for (let i = 0; i < 60; i++) { sum += f(i); const until = Date.now() + 500; if (n > 100) while (Date.now() < until); }
  print(n, sum);
}
