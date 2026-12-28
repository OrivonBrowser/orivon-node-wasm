// node chat.mjs [transport]: 50 clients of socket.io-client (from the folder CLIENT), each says one line, each must hear all fifty.
import { createRequire } from 'node:module'
const { io } = createRequire(process.env.CLIENT + '/')('socket.io-client')
const N = 50, from = Date.now(); let heard = 0
const all = []
const list = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, no) => { const s = io('http://127.0.0.1:3000', { forceNew: true, transports: process.argv[2] ? [process.argv[2]] : undefined }); all[i] = new Set(); s.on('chat message', (m) => { all[i].add(m); heard++ }); s.on('connect', () => ok(s)); s.on('connect_error', no) })))
console.log(`${N} connected after ${Date.now() - from} ms`)
const at = Date.now(); list.forEach((s, i) => s.emit('chat message', `m${i}`))
while (heard < N * N && Date.now() - at < 30000) await new Promise((r) => setTimeout(r, 5))
console.log(`${heard} of ${N * N} heard after ${Date.now() - at} ms, each complete: ${all.every((s) => s.size === N)}, transport ${list[0].io.engine.transport.name}`)
process.exit(heard === N * N ? 0 : 1)
