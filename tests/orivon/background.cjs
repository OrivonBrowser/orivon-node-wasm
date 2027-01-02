// For background.sh: a program in a tab that nobody looks at. Timers, a Worker's timers, a wait with a time, and work that compiles (hot.cjs) every ten seconds, for argv[2] minutes; it prints how late each came at the most.
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads'), { performance } = require('node:perf_hooks'), hot = require('./hot.cjs')
const minutes = +(process.argv[2] ?? workerData), end = performance.now() + minutes * 60000, late = {}, counts = {}, results = new Set()
const every = (name, ms) => { let due = performance.now() + ms; const go = () => { const now = performance.now(); late[name] = Math.max(late[name] ?? 0, Math.round(now - due)); counts[name] = (counts[name] ?? 0) + 1; if (now < end) { due = now + ms; setTimeout(go, ms) } }; setTimeout(go, ms) }
const tell = (who) => ({ who, late, counts, results: [...results] })
if (isMainThread) {
  const w = new Worker(__filename, { workerData: minutes }); let ticks = 0; w.on('message', (m) => { if (m === 'tick') ticks++; else console.log(JSON.stringify(m)) }); w.on('error', (e) => { console.log('worker', e); process.exitCode = 3 })
  every('chained 50 ms', 50); every('chained 1 s', 1000)
  const work = setInterval(() => { results.add(hot(10)) }, 10000); let promises = 0; const p = setInterval(async () => { await new Promise((r) => setImmediate(r)); promises++ }, 1000)
  w.on('exit', (code) => { clearInterval(work); clearInterval(p); console.log(JSON.stringify({ ...tell('main'), ticks, promises, code })) })
} else {
  every('chained 100 ms', 100); const beat = setInterval(() => { parentPort.postMessage('tick'); const cell = new Int32Array(new SharedArrayBuffer(4)), from = performance.now(); Atomics.wait(cell, 0, 0, 20); late['wait of 20 ms'] = Math.max(late['wait of 20 ms'] ?? 0, Math.round(performance.now() - from - 20)) }, 1000)
  const work = setInterval(() => { results.add(hot(10)) }, 7000); setTimeout(() => { clearInterval(beat); clearInterval(work); parentPort.postMessage(tell('worker')) }, minutes * 60000 + 500)
}
