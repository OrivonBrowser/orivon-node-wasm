// esbuild-wasm in this process: transforms N files one after another.
globalThis.self = globalThis;
const N = +process.argv[2] || 500; const t0 = performance.now();
const esbuild = require('/tmp/direct/bench/node_modules/esbuild-wasm/lib/browser.js'); const fs = require('fs');
(async () => {
  await esbuild.initialize({ wasmModule: await WebAssembly.compile(fs.readFileSync('/tmp/direct/bench/node_modules/esbuild-wasm/esbuild.wasm')), worker: false });
  console.log('start', (performance.now() - t0).toFixed(0)); const t1 = performance.now(); let n = 0, h = 0;
  for (let i = 0; i < N; i++) {
    const r = await esbuild.transform(`import {f as g} from './m${i}.ts'; export interface P${i}<T> { a: T; b?: string[] }\nexport class C${i} { private x: number = ${i}; m(p: P${i}<number>) { return p.a + this.x * ${i}; } get y() { return [1,2,3].map(v => v * this.x).join(','); } }\nexport async function f${i}(a: number, b = ${i}) { const {c, ...d} = {c: a, e: b}; for await (const z of [c]) { if (z?.toString() ?? false) { console.log(\`v \${z} \${d.e}\`); } } return a && g; }\n`.repeat(4).replace(/(class|interface|function) (\w+)/g, (m, a, b) => a + ' ' + b + (n++)), { loader: 'ts', target: 'es2017', minify: true });
    for (let k = 0; k < r.code.length; k++) h = (h * 31 + r.code.charCodeAt(k)) | 0; if (i == 0) console.log('first', (performance.now() - t1).toFixed(0));
  }
  console.log('all', N, (performance.now() - t1).toFixed(0), 'hash', h, 'rss', (process.memoryUsage().rss / 1e6).toFixed(0)); process.exit(0);
})();
