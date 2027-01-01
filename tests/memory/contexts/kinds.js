// What Node or V8 keeps in the C++ heap, or beside it, made and dropped <count> times while the event loop turns: node kinds.js <kind> [count] [a round]
// Prints heapUsed, external and rss in MB after each tenth: they have to level off, as they do in Node.js on Linux. The first line of the report is the largest heapUsed.
const [, , kind, count = 50000, round = 500] = process.argv;
const vm = require('vm'), crypto = require('crypto'), zlib = require('zlib'), net = require('net'), stream = require('stream'), http = require('http');
const big = { a: 1, f () { return 1; } };
const aes = crypto.randomBytes(32), iv = crypto.randomBytes(16);
const text = 'function f (a) { return a + 1 } f(1);';
let server, port, keep;
const kinds = {
  context: () => vm.createContext({}),
  contextRun: () => vm.runInNewContext('var a = 1; a + 1', {}),
  // What a test runner does: a context for a file, whose modules are functions of it, and one graph of objects in it.
  contextFile: () => { const c = vm.createContext({ console }); vm.runInContext('var all = []; for (let i = 0; i < 20000; i++) all.push({ i, s: "x" + i })', c); return c; },
  script: (i) => new vm.Script(text + '//' + i),
  scriptRun: (i) => new vm.Script(text + '//' + i).runInThisContext(),
  compileFunction: (i) => vm.compileFunction('return a + ' + i, ['a'])(1),
  hash: (i) => crypto.createHash('sha256').update('' + i).digest(),
  hashOpen: () => crypto.createHash('sha256'),
  hmac: () => crypto.createHmac('sha256', 'k').update('a').digest(),
  cipher: () => { const c = crypto.createCipheriv('aes-256-cbc', aes, iv); return [c.update('abc'), c.final()]; },
  cipherOpen: () => crypto.createDecipheriv('aes-256-gcm', aes, iv),
  key: () => crypto.createSecretKey(aes),
  ecdh: () => crypto.createECDH('prime256v1'),
  socket: () => new Promise((ok) => { const s = net.connect(port, '127.0.0.1', () => s.end()); s.on('close', ok).on('error', ok).resume(); }),
  request: () => new Promise((ok) => http.get({ port, agent: false }, (r) => r.resume().on('end', ok)).on('error', ok)),
  streams: () => { const s = new stream.PassThrough(); s.end('abc'); s.resume(); return s; },
  webstream: () => new ReadableStream({ pull (c) { c.enqueue(1); c.close(); } }).getReader().read(),
  deflate: () => zlib.createDeflateRaw({ windowBits: 9, memLevel: 1 }),
  abort: () => { const a = new AbortController(); a.signal.addEventListener('abort', () => {}); return AbortSignal.any([a.signal]); },
  channel: () => { const c = new MessageChannel(); c.port1.close(); },
  decoder: () => new TextDecoder('utf-16le').decode(new Uint8Array(8)),
  segmenter: () => [...new Intl.Segmenter('en').segment('a b c')].length,
  names: () => new Intl.DisplayNames('en', { type: 'region' }),
  wasm: () => new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]))),
  memory: () => new WebAssembly.Memory({ initial: 1, maximum: 1 }),
  blob: () => new Blob(['abc']),
};
const mb = (n) => Math.round(n / 1048576), top = { heap: 0 };
async function main () {
  if (kind === 'socket') { server = net.createServer((s) => s.on('error', () => {}).resume().end()); }
  if (kind === 'request') { server = http.createServer((q, a) => a.end('ok')); }
  if (server) { await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); port = server.address().port; }
  const make = kinds[kind], lines = [], start = Date.now();
  for (let done = 0, next = count / 10; done < count;) {
    const waits = [];
    for (let i = 0; i < round && done < count; i++, done++) { const it = make(done); if (it && it.then) waits.push(it); }
    await Promise.all(waits); await new Promise((ok) => setImmediate(ok));
    const m = process.memoryUsage(); top.heap = Math.max(top.heap, m.heapUsed);
    if (done >= next) { next += count / 10; lines.push(`${mb(m.heapUsed)}/${mb(m.external)}/${mb(m.rss)}`); }
  }
  console.log(kind.padEnd(16), 'top', String(mb(top.heap)).padStart(4), ' ms', Date.now() - start, ' heap/external/rss', lines.join(' ')); process.exit(0);
}
main().catch((e) => { console.log(kind, 'ERROR', e.message); process.exit(1); });
