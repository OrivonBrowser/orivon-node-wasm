// The page of the engine `tab` (serve.mjs): holds the compiled program, and gives each test a kernel in a Worker of its own, as a `spawn` of a site has it. This file is that Worker too.
import { asksForCasts } from 'shim:wasix/call-casts.js'
import { asksForNullChecks } from 'shim:wasix/arena/null-checks.js'
import { asksForPreemption } from 'shim:wasix/preempt-checks.js'
import { useLinkFs } from 'shim:fs/link-store.js'
import { refresh } from 'shim:fs/links.js'
import { InputQueue } from 'shim:wasix/kernel/input.js'
import { createKernel } from 'shim:wasix/kernel/kernel.js'
import { programOf, readFromItsPath } from 'shim:wasix/kernel/programs/index.js'
import { prepareProgram } from 'shim:wasix/kernel/programs/prepare.js'
import { ends, letGo, tabWithRoom } from 'shim:wasix/tab-share.js'
import { UNDECLARED } from 'shim:wasix/kernel/limits.js'
import { socketNetOf } from 'shim:wasi-p2/addresses.js'
import { ask } from './wire.mjs'

/* global GUEST */
const SAYS = 'nw-says'

/** What a Worker of the program prints on its console goes to the test's stderr, as it does on the host in Node.js. A channel, since a thread at work never gives its events a turn. */
const DRESSED = `{ const say = new BroadcastChannel('${SAYS}'); for (const how of ['warn', 'error', 'log']) console[how] = (...parts) => { say.postMessage(parts.map((part) => part?.stack ?? String(part)).join(' ')) } }\n`

async function connected () {
  const socket = new WebSocket(`ws://${location.host}/`)
  socket.binaryType = 'arraybuffer'
  const far = ask((bytes) => { socket.send(bytes) })
  socket.onmessage = ({ data }) => { far.take(new Uint8Array(data)) }
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => { reject(new Error('the test process does not answer')) } })
  return far
}

const SEEKS = (1n << 2n) | (1n << 5n)

/** One program from its start to its end. */
async function runOne ({ bytes, prepared, members, path, args, env, cwd, pid, parentPid, standardTypes, tab }) {
  const far = await connected()
  const test = far.root('test', ['write', 'ended', 'served', 'packaged'])
  const writing = new Set()
  const write = async (fd, data) => { const done = test.write(fd, data.slice()); writing.add(done); try { await done } finally { writing.delete(done) } }
  const says = new BroadcastChannel(SAYS)
  const line = (text) => { void write(2, new TextEncoder().encode(`${text}\n`)) }
  says.onmessage = ({ data }) => { line(data) }
  for (const how of ['warn', 'error', 'log']) console[how] = (...parts) => { line(parts.map((part) => part?.stack ?? String(part)).join(' ')) }
  self.addEventListener('error', (event) => { line(`the host: ${event.message}`) })
  self.addEventListener('unhandledrejection', (event) => { line(`the host: ${event.reason?.stack ?? event.reason}`) })
  let status
  try {
    const fs = far.root('fs', members.fs)
    useLinkFs(fs)
    await refresh()
    const guest = URL.createObjectURL(new Blob([DRESSED, GUEST], { type: 'text/javascript' }))
    const input = new InputQueue()
    input.end()
    const net = far.root('net', members.net)
    const kernel = createKernel({
      fs,
      net: { ...net, ...socketNetOf(net) },
      createWorker: () => new Worker(guest, { type: 'module', name: 'wasix-guest' }),
      fetchFile: async (file) => await test.served(file) ?? undefined,
      packagedFile: async (file) => await test.packaged(file) ?? undefined,
      input,
      output: (data) => write(1, data),
      errors: (data) => write(2, data),
      machine: { hostname: 'localhost' },
      pid,
      parentPid,
      wasm: WebAssembly,
      casts: asksForCasts(env),
      nullChecks: asksForNullChecks(env),
      preempt: asksForPreemption(env, false),
      resources: { ...UNDECLARED, tab }
    })
    const program = await programOf(kernel, path, bytes, prepared)
    await readFromItsPath(kernel, program)
    const first = kernel.run(program, args, env, cwd)
    standardTypes.forEach((filetype, fd) => {
      const file = first.fds.get(fd)?.file
      if (file === undefined) return
      Object.defineProperties(file, { filetype: { value: filetype }, rights: { value: { ...file.rights, base: file.rights.base | SEEKS } } })
    })
    const ended = await kernel.ended
    status = 'code' in ended ? ended.code : 128 + ended.signal
  } catch (error) {
    line(`the host: ${error?.stack ?? error}`)
    status = 126
  }
  // What a thread said on its console as it went comes by another way than its output.
  if (status !== 0) await new Promise((resolve) => { setTimeout(resolve, 30) })
  await Promise.allSettled(writing)
  await test.ended(status)
  // As a site's own ends (orivon-shim, runtime-spawn-wasix.ts and end-later.ts): Chromium ends the Workers of a Worker only while that one is alive. One that is ended at once leaves theirs
  // behind for good, each with its program's memory: 20 MB for each `node -e 0`.
  await new Promise((resolve) => { setTimeout(resolve, 100) })
  self.close()
}

if (typeof document === 'undefined') self.onmessage = ({ data }) => { void runOne(data) }
else {
  let ready, worker, held
  Object.assign(globalThis, {
    /** Reads and compiles the program. */
    async ready (members) {
      // Memory that every Worker sees: 57 MB are not copied for each test.
      const read = new Uint8Array(await (await fetch('/program')).arrayBuffer())
      const bytes = new Uint8Array(new SharedArrayBuffer(read.length))
      bytes.set(read)
      const prepared = await prepareProgram(read)
      ready = { bytes, prepared: { ...prepared, info: Object.fromEntries(Object.entries(prepared.info).filter(([, value]) => typeof value !== 'function')) }, members }
    },
    // Counts what the programs take of the tab, as a site's page does: past what its sandbox allows a start is refused (EAGAIN), where the tab would be gone.
    async begin (what) {
      const tab = held = await tabWithRoom()
      worker = new Worker('/page.js')
      worker.onerror = (event) => { console.error(`the kernel's Worker: ${event.message}`) }
      worker.postMessage({ ...ready, ...what, tab })
    },
    end () {
      const [over, tab] = [worker, held]
      worker = held = undefined
      if (tab !== undefined) ends(tab)
      setTimeout(() => { over?.terminate(); if (tab !== undefined) letGo(tab) }, 1000)
    }
  })
}
