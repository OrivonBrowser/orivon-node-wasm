// A server that runs for long: JSON in and out, a file read for each request, a Worker started and ended every 10 s and a child every 60 s.
//   node server.js <port> [<seconds between lines>] [--expose-gc: also collects before each line]
// Prints a line of what it holds at each interval. load.mjs asks it.
'use strict'
const http = require('node:http')
const fs = require('node:fs')
const v8 = require('node:v8')
const path = require('node:path')
const { Worker } = require('node:worker_threads')
const { spawn } = require('node:child_process')

const port = Number(process.argv[2] ?? 8080)
const every = Number(process.argv[3] ?? 60) * 1000
const page = path.join(__dirname, 'server.js')
const began = Date.now()
const seen = { requests: 0, workers: 0, children: 0, failed: 0 }

const server = http.createServer((request, response) => {
  let body = ''
  request.setEncoding('utf8').on('data', (part) => { body += part }).on('end', () => {
    const asked = JSON.parse(body)
    fs.readFile(page, 'utf8', (error, text) => {
      if (error) { seen.failed++; response.statusCode = 500; response.end(String(error)); return }
      const words = text.split(/\W+/).filter((word) => word.length > asked.least)
      const answer = JSON.stringify({ id: asked.id, words: words.length, sum: asked.values.reduce((sum, value) => sum + value, 0), at: new Date().toISOString(), first: words.slice(0, 20) })
      response.setHeader('content-type', 'application/json')
      response.end(answer)
      seen.requests++
    })
  })
})
server.listen(port, '127.0.0.1', () => { console.log(`listening ${port}`) })

setInterval(() => {
  const worker = new Worker('const { parentPort } = require("node:worker_threads"); let sum = 0; for (let i = 0; i < 1e6; i++) sum += i % 7; parentPort.postMessage(JSON.stringify({ sum }))', { eval: true })
  worker.on('message', () => { seen.workers++ }).on('error', (error) => { seen.failed++; console.log('worker', error) })
}, 10_000)
setInterval(() => {
  const child = spawn(process.execPath, ['-p', '6 * 7'], { stdio: ['ignore', 'pipe', 'inherit'] })
  let said = ''
  child.stdout.on('data', (part) => { said += part })
  child.on('close', (code) => { if (code === 0 && said === '42\n') seen.children++; else { seen.failed++; console.log('child', code, said) } })
  child.on('error', (error) => { seen.failed++; console.log('child', error) })
}, 60_000)

const mb = (bytes) => Math.round(bytes / 1048576 * 10) / 10
function line () {
  global.gc?.()
  const heap = v8.getHeapStatistics()
  const cpp = v8.getCppHeapStatistics?.('brief') ?? {}
  const memory = process.memoryUsage()
  console.log(JSON.stringify({ s: Math.round((Date.now() - began) / 1000), ...seen, heap: mb(heap.used_heap_size), heapTotal: mb(heap.total_heap_size), cpp: mb(cpp.used_size_bytes ?? 0), cppHeld: mb(cpp.committed_size_bytes ?? 0), malloced: mb(heap.malloced_memory), external: mb(memory.external), code: mb(v8.getHeapCodeStatistics().code_and_metadata_size), contexts: heap.number_of_native_contexts, memory: mb(memory.rss) }))
}
setInterval(line, every)
