// run inside our node: prints what a child, a Worker and a repeated child cost
const { spawnSync, spawn } = require('child_process'); const { Worker } = require('worker_threads')
const now = () => performance.now(); const mid = a => { a = [...a].sort((x, y) => x - y); return `first ${a.first ?? ''} min ${a[0].toFixed(0)} mid ${a[a.length >> 1].toFixed(0)} max ${a.at(-1).toFixed(0)}` }
const N = +(process.env.N ?? 9)
;(async () => {
  const c = []; for (let i = 0; i < N; i++) { const t = now(); const r = spawnSync(process.execPath, ['-p', '1+1']); if (String(r.stdout) !== '2\n') console.log('BAD', r); c.push(now() - t) }
  console.log('child ', c.map(x => x.toFixed(0)).join(' '))
  const w = [], x = []; for (let i = 0; i < N; i++) { const t = now(); const k = new Worker('require("worker_threads").parentPort.postMessage(1)', { eval: true }); const gone = new Promise(r => k.once("exit", r)); await new Promise(r => k.once("message", r)); w.push(now() - t); await gone; x.push(now() - t) }
  console.log('worker', w.map(x => x.toFixed(0)).join(' ')); console.log(' to exit', x.map(x => x.toFixed(0)).join(' '))
})()
