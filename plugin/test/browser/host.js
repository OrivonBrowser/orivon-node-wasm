// The test's side of a built site: its folder served as an isolated origin with `orivon-page.js` ahead of every page's
// scripts, and the sockets that page asks for, held here.
import { createServer } from 'node:http'
import { createConnection, createServer as createTcp } from 'node:net'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const TYPES = { html: 'text/html', js: 'text/javascript', json: 'application/json', css: 'text/css', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png' }

/** The page's `orivon`, bundled with the shim's memory file system by the shim's esbuild. */
export async function bundlePageOrivon (shim) {
  const esbuild = createRequire(join(shim, 'package.json'))('esbuild')
  const built = await esbuild.build({
    entryPoints: [fileURLToPath(new URL('./orivon-page.js', import.meta.url))], bundle: true, format: 'iife', platform: 'browser', write: false, logLevel: 'error', absWorkingDir: shim, alias: { 'path/posix': join(shim, 'src/shim/polyfills/path.ts') },
    plugins: [{ name: 'memory-fs', setup (build) { build.onResolve({ filter: /^shim:memory-fs$/ }, () => ({ path: join(shim, 'scripts/wasix-tab/memory-fs.ts') })) } }]
  })
  return built.outputFiles[0].text
}

export async function serveSite (dir, pageOrivon) {
  const root = resolve(dir)
  const requests = []
  const server = createServer((request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
    requests.push(path)
    const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' }
    if (path === '/__orivon.js') { response.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }); response.end(pageOrivon); return }
    if (path.endsWith('/')) path += 'index.html'
    const file = join(root, path)
    if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) { response.writeHead(404, headers); response.end(); return }
    let body = readFileSync(file)
    const type = TYPES[file.slice(file.lastIndexOf('.') + 1)] ?? 'application/octet-stream'
    if (type === 'text/html') body = Buffer.from(body.toString().replace(/<head[^>]*>|<!doctype html>/i, '$&<script src="/__orivon.js"></script>'))
    response.writeHead(200, { ...headers, 'Content-Type': type })
    response.end(body)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { url: `http://127.0.0.1:${server.address().port}/`, requests, close: () => { server.closeAllConnections(); server.close() } }
}

/** `onCall` of a tab: the sockets it asks for, over Node's `net`. */
export function sockets () {
  const held = new Map()
  const listeners = []
  let next = 0
  const failure = (error) => ({ message: error.message, code: error.code === 'EADDRINUSE' ? 'exists' : 'unavailable', platformCode: error.code })
  const onCall = async ({ id, op, args }, tab) => {
    const run = (expression) => tab.evaluate(expression).catch(() => {})
    const answer = (value, error) => run(`__orivonAnswer(${id}, ${JSON.stringify(value ?? null)}, ${JSON.stringify(error ?? null)})`)
    const event = (of, name, value) => run(`__orivonEvent(${of}, ${JSON.stringify(name)}, ${JSON.stringify(value ?? null)})`)
    const take = (socket, of) => {
      held.set(of, socket)
      socket.pause()
      socket.on('error', () => {})
      socket.on('data', (data) => event(of, 'data', data.toString('base64')))
      socket.on('end', () => event(of, 'end'))
      socket.on('close', () => event(of, 'close'))
      return { id: of, remoteAddress: socket.remoteAddress, remotePort: socket.remotePort, localAddress: socket.localAddress, localPort: socket.localPort }
    }
    if (op === 'listen') {
      const server = createTcp({ allowHalfOpen: true })
      const of = ++next
      server.on('connection', (socket) => event(of, 'connection', take(socket, ++next)))
      server.once('error', (error) => answer(undefined, failure(error)))
      server.listen(args.port, '127.0.0.1', () => {
        listeners.push(server)
        held.set(of, server)
        answer({ id: of, localAddress: '127.0.0.1', localPort: server.address().port })
      })
    } else if (op === 'connect') {
      const socket = createConnection({ host: args.host, port: args.port, allowHalfOpen: true })
      socket.once('error', (error) => answer(undefined, failure(error)))
      socket.once('connect', () => answer(take(socket, ++next)))
    } else {
      const socket = held.get(args.id)
      if (op === 'start') socket?.resume()
      else if (op === 'write') { socket?.write(Buffer.from(args.data, 'base64'), () => answer()); return } else if (op === 'end') socket?.end()
      else if (op === 'destroy') { if (socket?.destroy) socket.destroy(); else socket?.close() }
      answer()
    }
  }
  return { onCall, close: () => { for (const one of held.values()) { one.destroy?.(); one.close?.(() => {}) } } }
}
