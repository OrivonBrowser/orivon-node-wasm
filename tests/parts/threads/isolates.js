// Flags: --allow-natives-syntax --expose-gc
// Tiers: threads default
// Limit: 300
// Isolates that come and go, a hundred, each with code of all kinds made and dropped; and what the program holds does not grow with them.
const source = `onmessage = (e) => { const n = e.data; let t = 0; const f = new Function('i', 'return i * 2 + ' + n % 7); %PrepareFunctionForOptimization(f); for (let i = 0; i < 500; i++) t += f(i); n % 2 ? %OptimizeFunctionOnNextCall(f) : %OptimizeMaglevOnNextCall(f); t += f(1); t += f(0.5);
  t += 'xaay'.replace(/a+/g, 'bbb').length; const m = new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 6, 1, 96, 1, 127, 1, 127, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 9, 1, 7, 0, 32, 0, 65, n % 60, 106, 11])), x = new WebAssembly.Instance(m).exports; for (let i = 0; i < 100; i++) t += x.f(i);
  if (n % 5 === 0) gc(); postMessage(t); };`;
let sum = 0; for (let k = 0; k < 25; k++) { const ws = Array.from({ length: 4 }, (_, i) => { const w = new Worker(source, { type: 'string' }); w.postMessage(k * 4 + i); return w; }); for (const w of ws) sum += w.getMessage(); for (const w of ws) k % 2 ? w.terminate() : w.terminateAndWait(); }
print(sum);
