// node --expose-gc idle-stacks.cjs [workers]: Workers with 60 MB of stack recurse to its end in WebAssembly of 200 locals, which takes some 500 MB of the engine's stacks for four of them, then their heaps are collected and they rest, and at last
// they recurse as deep as before. What the renderer holds while they rest is the test: measure-idle.sh reads it. Prints what node24 prints.
const { Worker, isMainThread, parentPort } = require('node:worker_threads')
if (isMainThread) (async () => {
  const workers = Array.from({ length: Number(process.argv[2] ?? 4) }, () => new Worker(__filename, { resourceLimits: { stackSizeMb: 60 } }))
  const all = (what) => Promise.all(workers.map((w) => new Promise((ok, no) => { w.once('message', ok); w.once('error', no); w.postMessage(what) })))
  const rest = (seconds) => new Promise((ok) => setTimeout(ok, seconds * 1000))
  console.log('ready', (await all('nothing')).join()); await rest(8)
  const first = await all('deep'); console.log('deep', first.map((d) => d > 1000).join()); await rest(8)
  console.log('collected', (await all('collect')).join()); await rest(8)
  const again = await all('deep'); console.log('again', again.map((d, i) => d > first[i] * 0.9).join())
  for (const w of workers) await w.terminate()
})()
else {
  const u = (n) => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7 } while (n); return r }, sec = (id, b) => [id, ...u(b.length), ...b], locals = 200, c = []
  for (let i = 1; i <= locals; i++) c.push(0x20, 0, 0x41, i & 63, 0x6a, 0x21, ...u(i))
  c.push(0x23, 0, 0x41, 1, 0x6a, 0x24, 0, 0x20, 0, 0x45, 4, 0x7f, 0x41, 0, 5, 0x20, 0, 0x41, 1, 0x6b, 0x10, 0, 0x41, 1, 0x6a, 0x0b)
  for (let i = 1; i <= locals; i++) c.push(0x20, ...u(i), 0x73)
  const b = [1, ...u(locals), 0x7f, ...c, 0x0b]
  const { f, depth } = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...sec(1, [1, 0x60, 1, 0x7f, 1, 0x7f]), ...sec(3, [1, 0]), ...sec(6, [1, 0x7f, 1, 0x41, 0, 0x0b]),
    ...sec(7, [2, 1, 102, 0, 0, 5, 100, 101, 112, 116, 104, 3, 0]), ...sec(10, [1, ...u(b.length), ...b])]))).exports
  const deep = () => { depth.value = 0; try { f(1 << 30) } catch (error) { if (error.name !== 'RangeError') throw error } return depth.value }
  parentPort.on('message', (what) => {
    if (what === 'deep') { deep(); return parentPort.postMessage(deep()) }
    if (what === 'collect') for (let i = 0; i < 6; i++) gc()
    parentPort.postMessage(what)
  })
}
