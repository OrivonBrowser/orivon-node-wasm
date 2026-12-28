const http = require('http')
const server = http.createServer((q, r) => { let n = 0; q.on('data', (d) => { n += d.length }); q.on('end', () => r.end(`${q.method} ${q.url} ${n}`)) })
server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address()
  const r = await fetch(`http://127.0.0.1:${port}/a?b`, { method: 'POST', body: 'x'.repeat(100000) }); console.log(r.status, await r.text())
  http.get({ port, host: '127.0.0.1', path: '/plain' }, (m) => { m.setEncoding('utf8'); m.on('data', (d) => console.log(m.statusCode, d)); m.on('end', () => { server.close(() => console.log('closed')) }) })
})
