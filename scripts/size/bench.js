// bench.js: a compute loop of each part of the program that is C++ or a builtin, and of made code. Prints one line of JSON: the least milliseconds of ROUNDS for each.
const zlib = require('zlib'), crypto = require('crypto'), rounds = Number(process.env.ROUNDS ?? 5)
const text = require('fs').readFileSync(__filename, 'utf8').repeat(40), data = Buffer.from(text), object = Array.from({ length: 20000 }, (_, i) => ({ id: i, name: 'n' + i, tags: ['a', String(i)], at: i / 7 }))
const json = JSON.stringify(object), big = 'function f(a){let s=0;for(let i=0;i<a.length;i++){s+=a[i]*i;if(s>1e9)s-=1e9}return s}\n'
const work = {
  fib: () => { const f = (n) => n < 2 ? n : f(n - 1) + f(n - 2); return f(27) },
  objects: () => { let k = 0; for (let i = 0; i < 4e5; i++) k += { a: i, b: [i] }.b.length; return k },
  collect: () => { const keep = []; for (let i = 0; i < 2e5; i++) keep.push([i, { i }]); return keep.length },
  parse: () => { let n = 0; for (let i = 0; i < 300; i++) n += new Function(`/*${i}*/` + big.replaceAll('f(a)', `f${i}(a)`).repeat(10)).length; return n },
  json: () => JSON.stringify(JSON.parse(json)).length,
  sort: () => object.map((o) => o.name).sort().length + Float64Array.from(object, (o) => -o.at).sort().length,
  regexp: () => (text.match(/\b[a-z]+[A-Z]\w*/g) ?? []).length + text.replace(/(\w+) (\w+)/g, '$2 $1').length,
  strings: () => { let s = ''; for (let i = 0; i < 1e5; i++) s += i.toString(36); return s.split('a').length + s.toUpperCase().indexOf('ZZZZ') },
  map: () => { const m = new Map(); for (let i = 0; i < 1e5; i++) m.set('k' + i, i); let t = 0; for (const [, v] of m) t += v; return t },
  buffer: () => { let n = 0; for (let i = 0; i < 20; i++) n += Buffer.from(data.toString('base64'), 'base64').toString('utf8').length + data.toString('hex').length; return n },
  sha: () => { let h; for (let i = 0; i < 20; i++) h = crypto.createHash('sha256').update(data).digest(); return h.length },
  aes: () => { const c = crypto.createCipheriv('aes-128-gcm', Buffer.alloc(16), Buffer.alloc(12)); let n = 0; for (let i = 0; i < 20; i++) n += c.update(data).length; return n },
  sign: () => { const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }); let n = 0; for (let i = 0; i < 30; i++) n += crypto.sign('sha256', data.subarray(0, 100), privateKey).length > 0; return n },
  gzip: () => zlib.gunzipSync(zlib.gzipSync(data)).length,
  brotli: () => zlib.brotliDecompressSync(zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })).length,
  intl: () => { let n = 0; const f = new Intl.NumberFormat('de'), d = new Intl.DateTimeFormat('fr'); for (let i = 0; i < 3000; i++) n += f.format(i * 1.7).length + d.format(i * 1e8).length; return n },
  url: () => { let n = 0; for (let i = 0; i < 20000; i++) n += new URL(`https://a${i}.example/p/${i}?q=${i}#h`).href.length; return n }
}
const out = {}, only = process.argv.slice(2)
for (const [name, run] of Object.entries(work)) { if (only.length > 0 && !only.includes(name)) continue; let best = Infinity; for (let i = 0; i < rounds; i++) { const s = process.hrtime.bigint(); run(); best = Math.min(best, Number(process.hrtime.bigint() - s) / 1e6) } out[name] = Math.round(best * 10) / 10 }
console.log(JSON.stringify(out))
