// runs the command line given, and changes a file when asked over HTTP: a person at a terminal beside it
const http = require('node:http'); const fs = require('node:fs')
require('node:child_process').spawn(process.argv[2], process.argv.slice(3), { stdio: 'inherit' })
http.createServer((q, r) => { const u = new URL(q.url, 'http://x'); const f = u.searchParams.get('f'); const t = fs.readFileSync(f, 'utf8'); fs.writeFileSync(f, t.replace(u.searchParams.get('a'), u.searchParams.get('b'))); r.end('done') }).listen(5199, '127.0.0.1')
