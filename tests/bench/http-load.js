'use strict';
// An ordinary server under load, client and server in one process: requests a second over <connections> kept-alive
// connections, then a body of <MB> megabytes each way. Prints one line of JSON. node http-load.js [connections] [requests] [MB]
const http = require('http');
const assert = require('assert');
const [connections = 200, requests = 4000, megabytes = 50] = process.argv.slice(2).map(Number);
const size = megabytes << 20;
const server = http.createServer((req, res) => {
  if (req.url === '/small') { res.end('hello'); return; }
  if (req.url === '/up') { let got = 0; req.on('data', (c) => { got += c.length; }).on('end', () => res.end(String(got))); return; }
  res.setHeader('content-length', size);
  const chunk = Buffer.alloc(65536, 'x'); let left = size;
  (function more() { while (left > 0) { const n = Math.min(left, chunk.length); left -= n; if (!res.write(n === chunk.length ? chunk : chunk.subarray(0, n))) { res.once('drain', more); return; } } res.end(); })();
});
server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const agent = new http.Agent({ keepAlive: true, maxSockets: connections });
  const ask = (options, body) => new Promise((resolve, reject) => {
    const req = http.request({ port, host: '127.0.0.1', agent, ...options }, (res) => {
      let got = 0, text = ''; res.on('data', (c) => { got += c.length; if (got < 100) text += c; }).on('end', () => resolve({ got, text }));
    }).on('error', reject);
    if (body) body(req); else req.end();
  });
  const seconds = (from) => (performance.now() - from) / 1000;
  await ask({ path: '/small' });
  let from = performance.now(), left = requests; const took = [];
  await Promise.all(Array.from({ length: connections }, async () => {
    while (left-- > 0) { const t = performance.now(); assert.strictEqual((await ask({ path: '/small' })).got, 5); took.push(performance.now() - t); }
  }));
  const perSecond = Math.round(requests / seconds(from));
  took.sort((a, b) => a - b);
  from = performance.now();
  assert.strictEqual((await ask({ path: '/down' })).got, size);
  const down = megabytes / seconds(from);
  from = performance.now();
  const up = await ask({ path: '/up', method: 'POST' }, (req) => {
    const chunk = Buffer.alloc(65536, 'y'); let rest = size;
    (function more() { while (rest > 0) { rest -= chunk.length; if (!req.write(chunk)) { req.once('drain', more); return; } } req.end(); })();
  });
  assert.strictEqual(Number(up.text), size);
  console.log(JSON.stringify({ connections, requests, perSecond, medianMs: +took[took.length >> 1].toFixed(1), p99Ms: +took[Math.floor(took.length * 0.99)].toFixed(1), downMBs: +down.toFixed(1), upMBs: +(megabytes / seconds(from)).toFixed(1), rssMB: process.memoryUsage().rss >> 20 }));
  agent.destroy(); server.close();
});
