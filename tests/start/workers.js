// run inside our node: NC children, then NW Workers one after another; to the first message of each Worker (w) and to its end (x), in milliseconds
const { spawnSync } = require('child_process'); const { Worker } = require('worker_threads')
const now = () => performance.now(); const { NC = 3, NW = 5, AT = 0 } = process.env
;(async () => {
  const c = []; const w = []; const x = []
  for (let i = 0; i < NC; i++) { const t = now(); const r = spawnSync(process.execPath, ['-p', '1+1']); if (String(r.stdout) !== '2\n') throw new Error(JSON.stringify(r)); c.push(now() - t) }
  // The Workers of two programs start at the same time after the program did.
  while (now() < AT) await new Promise((done) => setTimeout(done, 5))
  for (let i = 0; i < NW; i++) { const t = now(); const k = new Worker('require("worker_threads").parentPort.postMessage(1)', { eval: true }); const gone = new Promise((done) => k.once('exit', done)); await new Promise((done) => k.once('message', done)); w.push(now() - t); await gone; x.push(now() - t) }
  console.log(JSON.stringify({ c, w, x }))
})()
