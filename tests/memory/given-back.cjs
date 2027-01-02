// node --expose-gc given-back.cjs [200]: a thread recurses to the end of its stack, collects its heap until the engine's stacks of that recursion are given back, and recurses again: as deep as before, each time, in JavaScript and in
// WebAssembly, on the main thread and in a Worker with 60 MB of stack. Prints what node24 prints.
const { Worker, isMainThread, workerData } = require('node:worker_threads')
const rounds = Number((isMainThread ? process.argv[2] : workerData) ?? 200)
const code = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 6, 1, 96, 1, 127, 1, 127, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 20, 1, 18, 0, 32, 0, 69, 4, 127, 65, 0, 5, 32, 0, 65, 1, 107, 16, 0, 11, 11])
const { f } = new WebAssembly.Instance(new WebAssembly.Module(code)).exports
let depth = 0
const down = (n) => { depth = n; return 1 + down(n + 1) }
const js = () => { try { down(0) } catch (error) { return error.name } }
const wasm = () => { try { f(1 << 30) } catch (error) { return error.name } }
js(); js(); js()
const first = depth, said = {}
for (let i = 0; i < rounds; i++) {
  const names = `${js()} ${wasm()}`
  said[names] = (said[names] ?? 0) + 1
  if (depth < first / 2) said.shallow = (said.shallow ?? 0) + 1
  for (let k = 0; k < (i % 20 === 19 ? 40 : 2); k++) gc()
}
console.log(isMainThread ? 'main' : 'worker', JSON.stringify(said))
if (isMainThread) new Worker(__filename, { workerData: rounds, resourceLimits: { stackSizeMb: 60 } }).on('error', (e) => console.log(e.name)).on('exit', (c) => console.log('exit', c))
