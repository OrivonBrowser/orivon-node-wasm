// many.js <package>: what a package with C, C++ or Rust in it answers, by its README's example and the calls that its users make most. many.sh runs it on this computer's Node.js, with the
// package's own machine code, and on the WebAssembly one, which must say the same. `many.js all <package>...` runs each in a process of its own, for a tab.
'use strict'
const { createHash } = require('node:crypto')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { promisify } = require('node:util')
const { setTimeout: wait } = require('node:timers/promises')
const say = (...what) => console.log(...what)
const caught = async (work) => { try { return await work() } catch (error) { return `${error.name}: ${error.code ?? ''} ${error.message}`.split('\n')[0] } }
const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'many-'))
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 24)
const text = Buffer.from('the quick brown fox jumps over the lazy dog. '.repeat(4000))

const level = async (make) => {
  const db = make(path.join(folder(), 'db'))
  await db.open()
  await db.put('a', '1')
  await db.batch(Array.from({ length: 3000 }, (_, i) => ({ type: 'put', key: `k${String(i).padStart(5, '0')}`, value: `value ${i}`.repeat(20) })))
  await db.del('k00001')
  return db
}

const TESTS = {
  async sqlite3 () {
    const { Database, OPEN_READONLY } = require('sqlite3').verbose()
    const file = path.join(folder(), 'a.db')
    const db = new Database(file)
    const [run, all, close] = ['run', 'all', 'close'].map((name) => promisify(db[name]).bind(db))
    await run('CREATE TABLE lorem (info TEXT, n REAL)')
    const statement = db.prepare('INSERT INTO lorem VALUES (?, ?)')
    for (let i = 0; i < 100; i++) statement.run(`Ipsum ${i}`, i / 7)
    await promisify(statement.finalize).call(statement)
    say(await all('SELECT rowid AS id, info, n FROM lorem WHERE n > ? LIMIT 3', 5), await all('SELECT count(*) c, sum(n) s, sqlite_version() v FROM lorem'))
    say(await caught(() => run('SELECT nothing FROM nowhere')))
    await run('BEGIN'); await run('CREATE VIRTUAL TABLE f USING fts5(x)'); await run("INSERT INTO f VALUES ('one two three'), ('four')"); await run('COMMIT')
    say(await all("SELECT rowid, snippet(f, 0, '[', ']', '', 3) s FROM f WHERE f MATCH 'two'"))
    await close()
    const again = new Database(file, OPEN_READONLY)
    say(await caught(() => promisify(again.run).call(again, 'DELETE FROM lorem')))
  },
  async 'classic-level' () {
    const { ClassicLevel } = require('classic-level')
    const db = await level((at) => new ClassicLevel(at, { valueEncoding: 'utf8' }))
    say(await db.get('a'), await db.get('k00001'), (await db.keys({ gt: 'k0010', limit: 3 }).all()), (await db.iterator({ reverse: true, limit: 2 }).all()).map(([key]) => key))
    say(db.getProperty('leveldb.num-files-at-level0').length > 0, await db.approximateSize('a', 'z') >= 0)
    await db.compactRange('a', 'z')
    let n = 0; for await (const [key, value] of db.iterator()) n += key.length + value.length
    say(n)
    await db.close(); await db.open(); say((await db.getMany(['k00002', 'none'])).map((one) => one?.length)); await db.close()
  },
  async leveldown () {
    const db = require('leveldown')(path.join(folder(), 'db'))
    const call = (name, ...args) => promisify(db[name]).call(db, ...args)
    await call('open'); await call('put', 'a', 'one'); await call('batch', [{ type: 'put', key: 'b', value: 'two' }, { type: 'del', key: 'c' }])
    say(await call('get', 'b', { asBuffer: false }), await caught(() => call('get', 'none')))
    const all = db.iterator({ keyAsBuffer: false, valueAsBuffer: false }); say(await new Promise((resolve) => all.next((error, key, value) => resolve([error, key, value])))); await promisify(all.end).call(all); await call('close')
  },
  async 'node-pty' () {
    const pty = require('node-pty')
    const run = (file, args, work) => new Promise((resolve) => {
      const child = pty.spawn(file, args, { name: 'xterm-256color', cols: 80, rows: 30, cwd: '/tmp', env: { PATH: process.env.PATH, HI: 'there' } })
      let out = ''
      child.onData((data) => { out += data; work?.(child, out) })
      child.onExit(({ exitCode, signal }) => setTimeout(() => resolve([out, exitCode, signal]), 100))
    })
    say(await run('/bin/sh', ['-c', 'echo $HI; pwd; tty | cut -c1-9; stty size; exit 3']))
    let state = 0
    say(await run('/bin/sh', [], (child, out) => {
      if (state === 0) { state = 1; child.resize(100, 40); child.write('PS1=; stty -echo; echo re""ady\r') } else if (state === 1 && out.includes('ready')) { state = 2; child.write('stty size; echo d""one\r') } else if (state === 2 && out.includes('done')) { state = 3; child.write('exit 5\r') }
    }).then(([out, ...rest]) => [out.includes('40 100'), ...rest]))
    say(await run('/bin/sh', ['-c', 'echo up; exec sleep 100'], (child, out) => { if (out.includes('up')) child.kill('SIGTERM') }))
    say(await run('/no/such', []).then(([, ...rest]) => rest), (await run('/bin/sh', ['-c', 'exit 0'], () => {})).slice(1))
  },
  async '@parcel/watcher' () {
    const watcher = require('@parcel/watcher')
    const dir = fs.realpathSync(folder()); const events = []
    fs.mkdirSync(path.join(dir, 'sub')); fs.writeFileSync(path.join(dir, 'old'), 'x')
    const subscription = await watcher.subscribe(dir, (error, list) => { if (error) say(String(error)); for (const { type, path: at } of list) events.push(`${type} ${path.relative(dir, at)}`) }, { ignore: ['*.no'] })
    const snapshot = path.join(dir, '..', `${path.basename(dir)}.txt`); await watcher.writeSnapshot(dir, snapshot)
    const step = async (work) => { work(); await wait(400); say(events.splice(0).sort()) }
    await step(() => fs.writeFileSync(path.join(dir, 'sub/new'), '1'))
    await step(() => fs.writeFileSync(path.join(dir, 'a.no'), '1'))
    await step(() => { fs.appendFileSync(path.join(dir, 'old'), 'y') })
    await step(() => fs.renameSync(path.join(dir, 'old'), path.join(dir, 'moved')))
    await step(() => fs.rmSync(path.join(dir, 'sub'), { recursive: true }))
    say((await watcher.getEventsSince(dir, snapshot)).map(({ type, path: at }) => `${type} ${path.relative(dir, at)}`).sort())
    await subscription.unsubscribe()
  },
  async 'utf-8-validate' () {
    const valid = require('utf-8-validate')
    say(valid === require('utf-8-validate/fallback'), [Buffer.from('aéあ😀'), Buffer.from([0xc0, 0x80]), Buffer.from([0xed, 0xa0, 0x80]), Buffer.concat([text, Buffer.from([0xff])]), text].map((one) => valid(one)))
  },
  async 'cpu-features' () { const said = require('cpu-features')(); say(typeof said, typeof said.arch, Object.keys(said).includes('arch')) },
  async ssh2 () {
    const { Client, Server, utils } = require('ssh2')
    const native = fs.readdirSync(path.join(path.dirname(require.resolve('ssh2')), 'protocol/crypto/build/Release')).includes('sshcrypto.node')
    const { private: key } = utils.generateKeyPairSync('ed25519')
    for (const cipher of ['chacha20-poly1305@openssh.com', 'aes256-gcm@openssh.com', 'aes128-ctr']) {
      const server = new Server({ hostKeys: [key] }, (client) => client.on('error', () => {}).on('authentication', (ctx) => (ctx.method === 'password' && ctx.password === 'right' ? ctx.accept() : ctx.reject()))
        .on('ready', () => client.on('session', (accept) => accept().on('exec', (yes, no, info) => { const stream = yes(); stream.write(text); stream.stderr.write(info.command); stream.exit(7); stream.end() }))))
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
      say(native, cipher, await new Promise((resolve, reject) => {
        const client = new Client()
        client.on('ready', () => client.exec('uptime', (error, stream) => {
          if (error) return reject(error)
          const got = []; let errors = ''; let code
          stream.on('data', (data) => got.push(data)).on('exit', (value) => { code = value }).on('close', () => { client.end(); resolve([hash(Buffer.concat(got)), errors, code]) }).stderr.on('data', (data) => { errors += data })
        })).on('error', reject).connect({ host: '127.0.0.1', port: server.address().port, username: 'u', password: 'right', algorithms: { cipher: [cipher] } })
      }))
      server.close()
    }
  },
  async argon2 () {
    const argon2 = require('argon2'); const salt = Buffer.from('0123456789abcdef')
    for (const type of [argon2.argon2d, argon2.argon2i, argon2.argon2id]) say(await argon2.hash('password', { type, salt, timeCost: 2, memoryCost: 4096, parallelism: 2 }))
    const made = await argon2.hash('other'); say(await argon2.verify(made, 'other'), await argon2.verify(made, 'none'), argon2.needsRehash(made, { timeCost: 9 }), await caught(() => argon2.hash('a', { timeCost: 0 })))
  },
  async 'sodium-native' () {
    const sodium = require('sodium-native')
    const [message, nonce, key] = [Buffer.from('Hello, World!'), Buffer.alloc(sodium.crypto_secretbox_NONCEBYTES, 1), sodium.sodium_malloc(sodium.crypto_secretbox_KEYBYTES).fill(2)]
    const sealed = Buffer.alloc(message.length + sodium.crypto_secretbox_MACBYTES); sodium.crypto_secretbox_easy(sealed, message, nonce, key)
    const open = Buffer.alloc(message.length); say(sealed.toString('hex'), sodium.crypto_secretbox_open_easy(open, sealed, nonce, key), String(open))
    const [pk, sk, signature] = [Buffer.alloc(32), Buffer.alloc(64), Buffer.alloc(64)]; sodium.crypto_sign_seed_keypair(pk, sk, Buffer.alloc(32, 3)); sodium.crypto_sign_detached(signature, message, sk)
    say(signature.toString('hex'), sodium.crypto_sign_verify_detached(signature, message, pk)); const out = Buffer.alloc(32); sodium.crypto_generichash(out, text); say(out.toString('hex'))
    sodium.crypto_pwhash(out, message, Buffer.alloc(16, 4), 2, 8192 * 1024, sodium.crypto_pwhash_ALG_DEFAULT); say(out.toString('hex')); sodium.randombytes_buf(out); say(out.some((one) => one !== 0))
    sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(sealed, message, null, null, Buffer.alloc(24), key); say(sealed.toString('hex'), await caught(() => sodium.crypto_sign_detached(Buffer.alloc(2), message, sk)))
  },
  async secp256k1 () {
    const secp = require('secp256k1/bindings'); const key = Buffer.alloc(32, 7), message = createHash('sha256').update('m').digest()
    const pub = secp.publicKeyCreate(key); const { signature, recid } = secp.ecdsaSign(message, key)
    say(Buffer.from(pub).toString('hex'), Buffer.from(signature).toString('hex'), recid, secp.ecdsaVerify(signature, message, pub), Buffer.from(secp.ecdsaRecover(signature, recid, message)).toString('hex'), Buffer.from(secp.ecdh(pub, key)).toString('hex'), await caught(() => secp.publicKeyCreate(Buffer.alloc(32))))
  },
  async keccak () {
    const make = require('keccak/bindings'); for (const name of ['keccak256', 'keccak512', 'sha3-256', 'sha3-512']) say(name, make(name).update('Hello world!').update(text).digest('hex'))
    say(make('shake128').update('x').squeeze(32, 'hex'))
  },
  async 'bigint-buffer' () {
    const { toBigIntBE, toBigIntLE, toBufferBE, toBufferLE } = require('bigint-buffer'); const n = 0xdeadbeef0123456789abcdef0011223344556677n
    say(toBufferBE(n, 24).toString('hex'), toBufferLE(n, 20).toString('hex'), toBigIntBE(Buffer.from('deadbeef00112233445566', 'hex')), toBigIntLE(toBufferLE(n, 32)) === n)
  },
  async farmhash () { const f = require('farmhash'); say(f.hash32('test'), f.hash64('test'), f.fingerprint32(text), f.fingerprint64('test'), f.hash64WithSeeds('test', 123, 456)) },
  async snappy () { const s = require('snappy'); const c = s.compressSync(text); say(hash(c), c.length, (await s.uncompress(await s.compress(text))).equals(text), s.uncompressSync(c, { asBuffer: false }).length, await caught(() => s.uncompress(Buffer.from('nonsense, not snappy')))) },
  async lz4 () {
    const lz4 = require('lz4'); const packed = lz4.encode(text); say(hash(packed), packed.length, lz4.decode(packed).equals(text)); const raw = Buffer.alloc(lz4.encodeBound(text.length)); const n = lz4.encodeBlockHC(text, raw); say(n, hash(raw.subarray(0, n)))
    const parts = []; for await (const part of require('node:stream').Readable.from([text, text]).pipe(lz4.createEncoderStream()).pipe(lz4.createDecoderStream())) parts.push(part); say(Buffer.concat(parts).equals(Buffer.concat([text, text])))
  },
  async zeromq () {
    const zmq = require('zeromq'); const [push, pull] = [new zmq.Push(), new zmq.Pull()]; await push.bind('tcp://127.0.0.1:*'); pull.connect(push.lastEndpoint)
    for (let i = 0; i < 3; i++) await push.send(`some work ${i}`); for (let i = 0; i < 3; i++) say(String((await pull.receive())[0])); push.close(); pull.close()
    const [reply, request] = [new zmq.Reply(), new zmq.Request()]; await reply.bind('inproc://x'); request.connect('inproc://x'); (async () => { for await (const [m] of reply) await reply.send(2 * Number(m)) })().catch(() => {}); await request.send('21'); say(String((await request.receive())[0])); request.close(); reply.close()
    const [pub, sub] = [new zmq.Publisher(), new zmq.Subscriber()]; await pub.bind('tcp://127.0.0.1:*'); sub.connect(pub.lastEndpoint); sub.subscribe('kitty'); await wait(300); await pub.send(['dogs', 'no']); await pub.send(['kitty cats', 'meow!']); say((await sub.receive()).map(String)); pub.close(); sub.close(); say(zmq.version)
  },
  async re2 () {
    const RE2 = require('re2'); const re = new RE2(/a(b*)/i); say(re.exec('abbC'), 'ABB abb'.match(new RE2('ab+', 'gi')), 'aBbb-ab'.replace(new RE2(/a(b*)/gi), (all, b) => b.length), new RE2('(?<year>\\d{4})').exec('in 2026 あ').groups.year, 'x,y;z'.split(new RE2('[,;]')))
    say(await caught(() => new RE2(/(a)\1/)), new RE2('あ+', 'u').exec('xああ').index, new RE2('(x+x+)+y').test('x'.repeat(5000)), re.toString(), new RE2.Set(['ab', 'cd']).match('xcd'))
  },
  async 'isolated-vm' () {
    const ivm = require('isolated-vm'); const isolate = new ivm.Isolate({ memoryLimit: 32 }); const context = isolate.createContextSync(); const jail = context.global
    jail.setSync('global', jail.derefInto()); jail.setSync('log', (...args) => say('inside:', ...args)); context.evalSync('log("hello", 1 + 2)')
    say(await (await isolate.compileScript('[...Array(5).keys()].map((x) => x * x).join()')).run(context), await context.evalClosure('return $0 + $1', [40, 2]), await context.eval('({ a: [1, new Date(0)] })', { copy: true }))
    say(await caught(() => context.eval('throw new TypeError("inner")')), await caught(() => context.eval('for (;;) {}', { timeout: 100 })), typeof isolate.getHeapStatisticsSync().used_heap_size)
    say(await caught(() => new ivm.Isolate({ memoryLimit: 8 }).createContextSync().eval('const a = []; for (;;) a.push(new Array(1e4).fill(1.5))'))); isolate.dispose()
  },
  async canvas () { const { createCanvas } = require('canvas'); const c = createCanvas(200, 100); const x = c.getContext('2d'); x.fillStyle = '#336699'; x.fillRect(10, 10, 50, 50); x.beginPath(); x.arc(120, 50, 30, 0, 6.3); x.stroke(); say(hash(x.getImageData(0, 0, 200, 100).data), c.toBuffer('image/png').subarray(1, 4).toString()); x.font = '20px Sans'; x.fillText('Hi', 5, 30); say(x.measureText('Hi').width > 0) },
  async usb () { const { getDeviceList, usb } = require('usb'); say(typeof usb, await caught(() => getDeviceList?.().length ?? 'none')) },
  async serialport () {
    const { SerialPort } = require('serialport'); say(await caught(async () => Array.isArray(await SerialPort.list())), await new Promise((resolve) => { new SerialPort({ path: '/dev/no-such', baudRate: 9600 }, (error) => resolve(String(error))) }))
    const pty = require('node-pty'); const child = pty.spawn('/bin/sh', ['-c', 'stty raw -echo; tty; exec sleep 5'], {}); const name = await new Promise((resolve) => child.onData((data) => resolve(data.trim())))
    const port = await new Promise((resolve, reject) => { const one = new SerialPort({ path: name, baudRate: 115200 }, (error) => (error ? reject(error) : resolve(one))) }); port.write('to the device\n'); say(await new Promise((resolve) => child.onData((data) => resolve(data.trim()))))
    child.write('from it'); say(String(await new Promise((resolve) => port.once('data', resolve)))); say(await caught(() => promisify(port.update).call(port, { baudRate: 57600 }))); await promisify(port.close).call(port); child.kill()
  },
  async fsevents () { say(await caught(() => require('fsevents'))) },
  async '@node-rs/argon2' () { const { hash: make, verify, hashSync, Algorithm } = require('@node-rs/argon2'); const salt = Buffer.from('0123456789abcdef'); say(hashSync('password', { salt, memoryCost: 4096, timeCost: 2 }), await make('password', { salt, algorithm: Algorithm?.Argon2i ?? 1, parallelism: 2 })); say(await verify(await make('x'), 'x'), await verify(hashSync('x'), 'y')) },
  async '@swc/core' () {
    const swc = require('@swc/core'); const source = 'enum A { B = 1 }\nexport const f = async <T,>(x: T): Promise<T> => <div>{x ?? A.B}</div> as any'
    const options = { filename: 'a.tsx', sourceMaps: true, jsc: { parser: { syntax: 'typescript', tsx: true }, target: 'es2017', transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } }
    const { code, map } = await swc.transform(source, options); say(code, hash(map), swc.transformSync(source, options).code === code, swc.minifySync('function foo(longName) { return longName + 1 }; foo(2)', { compress: true, mangle: true }).code, (await swc.parse('let a = 1')).body.length, (await caught(() => swc.transform('let = = 1', options))).slice(0, 60))
  },
  async lightningcss () { const { transform, bundle, browserslistToTargets, Features } = require('lightningcss'); const { code, map, exports } = transform({ filename: 'a.css', cssModules: true, minify: true, sourceMap: true, targets: { chrome: 80 << 16 }, code: Buffer.from('.a { color: lab(40% 56.6 39); .b & { inset: 0 } } @media (width > 10px) { .c { user-select: none } }') }); say(String(code), JSON.stringify(Object.entries(exports).sort()), hash(map)); say(await caught(() => transform({ filename: 'b.css', code: Buffer.from('.a { color: }} ') }))); const dir = folder(); fs.writeFileSync(path.join(dir, 'x.css'), '@import "y.css"; a { b: c }'); fs.writeFileSync(path.join(dir, 'y.css'), 'i { color: red }'); say(String(bundle({ filename: path.join(dir, 'x.css'), minify: true }).code), transform({ filename: 'v.css', code: Buffer.from('a{width:1px}'), visitor: { Length: (one) => ({ ...one, value: one.value * 2 }) }, minify: true }).code.toString()) }
}
if (require.main === module) {
  const name = process.argv[2]
  if (name === 'all') { for (const one of process.argv.slice(3)) { say(`== ${one}`); require('node:child_process').spawnSync(process.execPath, ['--no-node-snapshot', __filename, one], { stdio: 'inherit' }) } } else if (name === undefined) say(Object.keys(TESTS).join('\n'))
  else TESTS[name]().then(() => say('end'), (error) => { for (let one = error; one; one = one.cause) say('ERR', String(one.stack ?? one).split('\n').slice(0, 6).join('\n').slice(0, 900)); process.exitCode = 1 })
}
module.exports = TESTS
