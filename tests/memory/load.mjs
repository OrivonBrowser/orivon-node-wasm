// Asks server.js: node load.mjs <port> <requests a second> <seconds> [<pid whose resident memory a line tells each minute>]
import http from 'node:http'
import { readFileSync } from 'node:fs'
const [port, rate, seconds, pid] = process.argv.slice(2).map(Number)
const agent = new http.Agent({ keepAlive: true, maxSockets: 32 })
let sent = 0; let good = 0; let bad = 0; let slowest = 0
function ask () {
  const id = sent++; const values = Array.from({ length: 100 }, (_, at) => at * id)
  const began = Date.now()
  // One in ten comes on a connection of its own.
  const request = http.request({ port, host: '127.0.0.1', method: 'POST', path: '/', agent: id % 10 === 0 ? false : agent }, (response) => {
    let text = ''
    response.setEncoding('utf8').on('data', (part) => { text += part }).on('end', () => {
      slowest = Math.max(slowest, Date.now() - began)
      try { const answer = JSON.parse(text); if (answer.id === id && answer.sum === 4950 * id) good++; else bad++ } catch { bad++ }
    })
  })
  request.on('error', (error) => { if (bad++ < 5) console.log(String(error)) })
  request.end(JSON.stringify({ id, least: id % 8, values }))
}
const began = Date.now()
const ticking = setInterval(() => { while (sent < (Date.now() - began) / 1000 * rate) ask() }, 10)
const say = () => {
  const host = pid ? ` host ${Math.round(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) / 1024)} MB` : ''
  console.log(`load ${Math.round((Date.now() - began) / 1000)} s: sent ${sent} good ${good} bad ${bad} slowest ${slowest} ms${host}`); slowest = 0
}
const saying = setInterval(say, 60_000)
setTimeout(() => { clearInterval(ticking); clearInterval(saying); setTimeout(() => { say(); process.exit(bad === 0 ? 0 : 1) }, 3000) }, seconds * 1000)
