// node construct-end-worker.cjs: a constructor out of stack just after its receiver was made, where the making ran a collection. No flag, no gc().
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
if (isMainThread) for (const mb of [0.5, 1, 4]) new Worker(__filename, { resourceLimits: { stackSizeMb: mb } }).on('message', (n) => console.log(mb, n)).on('error', (e) => console.log(mb, String(e)));
else {
  const args = new Array(1000).fill(1), fields = Array.from({ length: 200 }, (_, i) => `f${i} = ${i};`).join(' ');
  const work = new Function('args', `class A { ${fields} constructor() { new B(); } }
    class B extends A { constructor() { const young = {}; const f = () => young; super(...args); this.f = f; } }
    let seen = 0; for (let i = 0; i < 15000; i++) { try { new B(); } catch (e) { if (!(e instanceof RangeError)) throw e; seen++; } } return seen;`);
  parentPort.postMessage(work(args));
}
