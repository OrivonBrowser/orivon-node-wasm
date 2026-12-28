const { Worker, isMainThread, parentPort, workerData } = require('worker_threads')
if (isMainThread) {
  const shared = new Int32Array(new SharedArrayBuffer(4)); const w = new Worker(__filename, { workerData: shared })
  w.on('message', (m) => console.log('worker says', m, Atomics.load(shared, 0))); w.on('exit', (c) => console.log('worker ended', c))
} else { Atomics.add(workerData, 0, 42); parentPort.postMessage({ n: [1, 2, 3].reduce((a, b) => a + b) }) }
