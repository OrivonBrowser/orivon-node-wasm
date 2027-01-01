// node small-worker.cjs [<MB>,...]: a Worker with so small a heap does its work; prints what this computer's Node.js prints.
const { Worker } = require('worker_threads')
const go = (mb, src) => new Promise((ok) => { const w = new Worker(src, { eval: true, resourceLimits: { maxOldGenerationSizeMb: mb } }); let said; w.on('message', (m) => { said = m }); w.on('error', (e) => ok(e.code ?? e.message)); w.on('exit', (c) => ok(said ?? 'exit ' + c)) })
const src = `const { parentPort, resourceLimits } = require('worker_threads'); const fs = require('fs'), h = require('http'), u = require('url'); let s = 0; for (let i = 0; i < 3e5; i++) s += JSON.stringify({ i }).length; parentPort.postMessage(s + ' ' + resourceLimits.maxOldGenerationSizeMb)`
;(async () => { for (const mb of (process.argv[2] ? process.argv[2].split(",").map(Number) : [0.5, 1, 2, 3, 4])) console.log(mb, await go(mb, src)) })()
