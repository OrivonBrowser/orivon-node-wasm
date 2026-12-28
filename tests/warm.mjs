// warm.mjs build <folder>: bundles the host of $NW_HOST into <folder>, once for each state of it.
// warm.mjs serve <folder> <disk> <program> <inside>: runs one program after another in this process, each on a new kernel with new threads, and all with the same compiled code: a start is
// a fifth of what it is in a process of its own. A line of JSON on stdin says {args, env, cwd}; the program's output goes to descriptors 1 and 2, and its status, a line, to descriptor 3.
// Whoever asks ends this process when a program does not end. Nothing of one program is left for the next but the files it wrote.
import { mkdirSync, readFileSync, writeFileSync, writeSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [what, folder, disk, program, inside] = process.argv.slice(2)
if (what === 'build') {
  const host = process.env.NW_HOST
  mkdirSync(folder, { recursive: true })
  const esbuild = createRequire(join(host, 'package.json'))('esbuild')
  const { buildGuest } = await import(pathToFileURL(join(host, 'src/shim/wasix/tests/support/guest-bundle.mjs')).href)
  await esbuild.build({ stdin: { contents: "export * from './src/shim/wasix/tests/support/run-program.ts'; export { prepareProgram } from './src/shim/wasix/kernel/programs/prepare.ts'", resolveDir: host, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', target: 'es2022', outfile: join(folder, 'host.mjs'), logLevel: 'error', absWorkingDir: host })
  writeFileSync(join(folder, 'guest.js'), await buildGuest(esbuild))
} else {
  process.env.ORIVON_WASIX_PACKAGED = join(process.env.NW_HOST, 'src/shim/wasix/programs')
  const host = await import(pathToFileURL(join(folder, 'host.mjs')).href)
  const guestSource = readFileSync(join(folder, 'guest.js'), 'utf8')
  host.enableEngineFeatures()
  const bytes = new Uint8Array(readFileSync(program))
  const prepared = await host.prepareProgram(bytes)
  // The threads a kernel had ready and never used are as new for the next one: they are most of what a start costs.
  const { of } = host.NodeGuestWorker, unused = []
  const followed = (worker) => {
    let told = null
    const hear = (event) => { if (event.data.type === 'ready') worker.loaded = true; told?.(event) }
    return Object.defineProperty(worker, 'onmessage', { get: () => hear, set: (to) => { told = to } })
  }
  host.NodeGuestWorker.of = (...how) => {
    const worker = unused.pop() ?? followed(of(...how)), { postMessage, terminate } = worker
    let used = false
    // It said that it was ready to the kernel before.
    if (worker.loaded) setImmediate(() => { if (!used) worker.onmessage?.({ data: { type: 'ready' } }) })
    worker.postMessage = (message) => { used = true; postMessage.call(worker, message) }
    worker.terminate = () => {
      delete worker.postMessage; delete worker.terminate
      if (used || !worker.alive || unused.length >= 8) return terminate.call(worker)
      worker.onmessage = worker.onerror = null
      unused.push(worker)
    }
    return worker
  }
  const to = (fd) => (data) => { for (let at = 0; at < data.length;) at += writeSync(fd, data, at) }
  writeSync(3, 'ready\n')
  const asked = createInterface({ input: process.stdin })
  // Whoever asks is gone, however it ended: nothing stays behind, a program at work included.
  asked.on('close', () => { process.kill(process.pid, 'SIGKILL') })
  for await (const line of asked) {
    const { args, env, cwd } = JSON.parse(line)
    let status
    try {
      const { code, signal } = await host.runProgram(bytes, { dir: disk, quickDisk: true, unmarked: true, members: true, realNames: true, path: inside, args: [inside, ...args], env, cwd, guestSource, prepared, readFrom: program, pid: 2, parentPid: process.pid, standardTypes: [2, 4, 4], stdout: to(1), stderr: to(2) })
      status = signal === null ? code : 128 + signal
    } catch (error) {
      writeSync(2, `the host: ${error.stack}\n`)
      status = 126
    }
    writeSync(3, `${status}\n`)
    // The memory of the program that ended, before the next one asks for its own.
    setImmediate(() => globalThis.gc?.())
  }
}
