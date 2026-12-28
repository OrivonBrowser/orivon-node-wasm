// The page of the engine `site` (serve.mjs): the same tests by the way that a site takes. `orivon` stands on the page, `setProgram` names the program and `startProgram` starts it (orivon-shim,
// src/shim/child-process/README.md), so that the package's own Worker, pipes and file calls are what is judged. page.js starts the kernel itself, which is what the host in Node.js does.
import { setProgram, startProgram } from 'shim:programs.js'
import { ask } from './wire.mjs'

const socket = new WebSocket(`ws://${location.host}/`)
socket.binaryType = 'arraybuffer'
const far = ask((bytes) => { socket.send(bytes) })
socket.onmessage = ({ data }) => { far.take(new Uint8Array(data)) }
const open = new Promise((resolve) => { socket.onopen = resolve })
const test = far.root('test', ['write', 'ended'])

/**
 * A site's files, and so the folder a page may start a program in, lie below /orivon/app. The tests lie at the paths they have on this computer, and many say their folder: the page asks for
 * a start in /orivon/app, and the message to the Worker says where it really is.
 */
let folder
const { postMessage } = Worker.prototype
Worker.prototype.postMessage = function (message, ...rest) {
  if (message?.type === 'spawn' && message.preopens !== undefined) message = { ...message, preopens: { ...message.preopens, '.': folder } }
  return postMessage.call(this, message, ...rest)
}

Object.assign(globalThis, {
  async ready (members, sha256, path) {
    await open
    globalThis.orivon = { version: 0, fs: far.root('fs', members.fs), net: far.root('net', members.net) }
    setProgram(path.slice(path.lastIndexOf('/') + 1), { url: '/program', sha256, path })
  },
  begin ({ path, args, env, cwd }) {
    folder = cwd
    const writing = []
    const write = (fd, data) => { writing.push(test.write(fd, new Uint8Array(data))) }
    const child = startProgram(path.slice(path.lastIndexOf('/') + 1), args.slice(1), { argv0: args[0], env: Object.fromEntries(env.map((each) => [each.slice(0, each.indexOf('=')), each.slice(each.indexOf('=') + 1)])), stdio: ['ignore', 'pipe', 'pipe'] })
    child.stdout.on('data', (data) => { write(1, data) })
    child.stderr.on('data', (data) => { write(2, data) })
    let failed
    child.on('error', (error) => { failed = error })
    child.on('close', async (code, signal) => {
      if (failed !== undefined) write(2, new TextEncoder().encode(`the host: ${failed.stack}\n`))
      await Promise.all(writing)
      await test.ended(failed !== undefined ? 126 : signal ?? code)
    })
  },
  // The package ends its Worker itself.
  end () {}
})
