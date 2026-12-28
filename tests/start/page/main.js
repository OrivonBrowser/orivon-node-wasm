// nwRun(args, options): Node.js started in this page; what it wrote, its exit code, and the milliseconds to its first output and to its end. nwSaid: whether it has written yet.
import { spawnNode } from 'orivon-node'

globalThis.nwRun = async (args, options) => {
  globalThis.nwSaid = false
  const from = performance.now()
  const child = await spawnNode(args, options)
  let out = ''; let err = ''; let first
  child.stdout.on('data', (text) => { first ??= performance.now() - from; globalThis.nwSaid = true; out += text })
  child.stderr.on('data', (text) => { err += text })
  const code = await new Promise((done, fail) => { child.on('close', done); child.on('error', fail) })
  return { code, out, err, first, ended: performance.now() - from }
}
globalThis.nwReady = true
