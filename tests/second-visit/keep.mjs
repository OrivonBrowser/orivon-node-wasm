// node tests/second-visit/keep.mjs <folder with node and icudt.dat>: the code of modules kept between starts (patch 1361), on the Node host: that it is kept, taken, and never taken for
// another source, another build or from a torn file. NW_HOST: the host's checkout.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, linkSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const from = resolve(process.argv[2])
const root = mkdtempSync(join(tmpdir(), 'nw-keep-'))
const put = (path, text) => { mkdirSync(join(root, path, '..'), { recursive: true }); writeFileSync(join(root, path), text) }
const link = (name, to) => { mkdirSync(join(root, to, '..'), { recursive: true }); try { linkSync(join(from, name), join(root, to)) } catch { copyFileSync(join(from, name), join(root, to)) } }
link('node', 'usr/bin/node'); link('icudt.dat', 'usr/lib/node/icudt.dat')
mkdirSync(join(root, 'tmp'))
const PACK = 'usr/lib/node/code.pack'
const KEPT = 'app/.kept'
const order = (name) => { put('usr/lib/node/code.order', `/${KEPT}\n${name}\n`) }
const run = (...args) => runWith({}, ...args)
const runWith = (env, ...args) => {
  const done = spawnSync(process.execPath, ['--experimental-wasm-exnref', join(process.env.NW_HOST, 'scripts/wasix-run.mjs'), '--dir', root, '--unmarked', '--env', 'NODE_ICU_DATA=/usr/lib/node', ...Object.entries(env).flatMap(([name, value]) => ['--env', `${name}=${value}`]), '--cwd', '/app', join(root, 'usr/bin/node'), ...args], { encoding: 'utf8', timeout: 120000 })
  assert.equal(done.status, 0, done.stdout + done.stderr)
  return done.stdout.trim()
}
const many = 12
put('app/package.json', '{}')
for (let i = 0; i < many; i++) put(`app/m${i}.js`, `exports.name = function () { return 'module ${i}' }\nexports.unused = function () { return ${i} }\n`)
put('app/e.mjs', 'export const e = () => "an ES module"\n')
put('app/main.js', `const all = []
for (let i = 0; i < ${many}; i++) all.push(require('./m' + i).name())
import('./e.mjs').then(({ e }) => { all.push(e()); console.log(all.join()) })
if (process.argv[2] === 'stay') setTimeout(() => {}, 6000)`)
const names = Array.from({ length: many }, (_, i) => `module ${i}`)
const expected = [...names, 'an ES module'].join()
let checks = 0
const same = (is, was, what) => { assert.deepEqual(is, was, what); console.log(`right: ${what}`); checks++ }

same(run('main.js', 'stay'), expected, 'a start that is told nothing')
same(existsSync(join(root, KEPT)), false, 'which keeps nothing')
order('build 1')
same(run('main.js'), expected, 'a start that ends before it is still')
same(existsSync(join(root, KEPT)), false, 'which keeps nothing either')
same(run('main.js', 'stay'), expected, 'a start that stays')
const kept = readFileSync(join(root, KEPT))
same(createHash('sha256').update(kept.subarray(32)).digest('hex'), kept.subarray(0, 32).toString('hex'), 'the file it leaves is whole')
same(readdirSync(join(root, 'app')).filter((name) => name.startsWith('.kept')), ['.kept'], 'and nothing is left beside it')
for (const text of ['/app/m0.js', '/app/m11.js', 'file:///app/e.mjs', '/app/main.js', 'build 1']) same(kept.includes(text), true, `it has ${text}`)

// Whether the code is taken: a pack whose code for m3 is that of a module which answers otherwise, under m3's own source, shows itself.
const swapped = () => {
  // The same length, so that V8 takes the one for the other: only the sum tells them apart.
  put('app/m3.js', readFileSync(join(root, 'app/m3.js'), 'utf8').replace('module 3', 'MODULE 3'))
}
writeFileSync(join(root, PACK), kept)
same(run('main.js'), expected, 'a start that is given it')
swapped()
same(run('main.js'), expected.replace('module 3', 'MODULE 3'), 'a source that was changed since, of the same length, is compiled')
const before = Buffer.from(kept)
// The sum of m3's new source in the place of the old: now nothing says that the code is another's, and the old answer comes. So it is the code that runs.
const { crc32 } = await import('node:zlib')
const at = before.indexOf(Buffer.from('/app/m3.js')) - 12
before.writeUInt32LE(crc32(readFileSync(join(root, 'app/m3.js'))), at)
createHash('sha256').update(before.subarray(32)).digest().copy(before)
writeFileSync(join(root, PACK), before)
same(run('main.js'), expected, 'the code in the file is what runs')
writeFileSync(join(root, PACK), kept)
order('build 2')
same(run('main.js', 'stay'), expected.replace('module 3', 'MODULE 3'), 'a file of another build is not taken')
same([readFileSync(join(root, KEPT)).includes('build 2'), readFileSync(join(root, KEPT)).includes('build 1')], [true, false], 'and its code goes')
for (const [what, bytes] of [['cut short', kept.subarray(0, kept.length / 2 | 0)], ['empty', Buffer.alloc(0)], ['changed by a bit', (() => { const b = Buffer.from(kept); b[b.length >> 1] ^= 1; return b })()]]) {
  order('build 1'); writeFileSync(join(root, PACK), bytes)
  same(run('main.js'), expected.replace('module 3', 'MODULE 3'), `a file that is ${what} is not taken`)
}
writeFileSync(join(root, PACK), kept)
same(run('--no-opt', 'main.js'), expected.replace('module 3', 'MODULE 3'), 'other flags of V8, with which it refuses the code')
same(run('-e', 'const { Worker } = require("worker_threads"); new Worker("require(\'./m1\'); require(\'worker_threads\').parentPort.postMessage(require(\'./m2\').name())", { eval: true }).on("message", console.log)'), 'module 2', 'a Worker')
rmSync(join(root, KEPT), { force: true }); writeFileSync(join(root, PACK), readFileSync(join(root, PACK)))
same(run('main.js', 'stay'), expected.replace('module 3', 'MODULE 3'), 'one module anew')
same(existsSync(join(root, KEPT)), false, 'is too little to write the file again')

// What a program is told of a source is that source's, however it comes to the engine: changed by the program itself before it is loaded and between two loads, by two paths, and by `vm`.
order('build 1'); writeFileSync(join(root, PACK), kept)
put('app/turns.js', `const fs = require('fs'), { createRequire } = require('module'), said = []
const say = (name) => { said.push(require(name).name()) }
const text = (n, word) => 'exports.name = function () { return ' + "'" + word + ' ' + n + "'" + ' }\\nexports.unused = function () { return ' + n + ' }\\n'
fs.writeFileSync('/app/m4.js', text(4, 'MODULE')); say('./m4')
say('./m5'); delete require.cache[require.resolve('./m5')]; fs.writeFileSync('/app/m5.js', text(5, 'Module')); say('./m5')
fs.symlinkSync('m6.js', '/app/other.js'); const m = { exports: {} }
new (require('vm').Script)('(function (exports) {' + fs.readFileSync('/app/m6.js', 'latin1').replace('module', 'script') + '})', { filename: '/app/m6.js' }).runInThisContext()(m.exports); said.push(m.exports.name()); say('./other'); say('./m6')
const { Worker } = require('worker_threads'); fs.writeFileSync('/app/m7.js', text(7, 'WORKER'))
new Worker("const { parentPort } = require('worker_threads'); parentPort.postMessage([require('./m7').name(), require('./m8').name()].join())", { eval: true }).on('message', (each) => { said.push(each); console.log(said.join()) })`)
same(run('turns.js'), 'MODULE 4,module 5,Module 5,script 6,module 6,module 6,WORKER 7,module 8', 'sources that change while the program runs, by two paths, by vm and in a Worker')
for (const n of [4, 5, 7]) put(`app/m${n}.js`, `exports.name = function () { return 'module ${n}' }\nexports.unused = function () { return ${n} }\n`)
put('app/m3.js', readFileSync(join(root, 'app/m3.js'), 'utf8').replace('MODULE 3', 'module 3'))

// A program that is started anew in one visit, as when a file of its folder changes, is given nothing of what the first of them kept: it leaves the file as it is.
rmSync(join(root, PACK)); rmSync(join(root, KEPT), { force: true })
same(run('main.js', 'stay'), expected, 'a first start of the visit')
const written = statSync(join(root, KEPT), { bigint: true })
same(run('main.js', 'stay'), expected, 'and one after it')
same(statSync(join(root, KEPT), { bigint: true }).ino === written.ino && statSync(join(root, KEPT), { bigint: true }).mtimeNs === written.mtimeNs, true, 'which has nothing new to keep, and writes nothing')

// Whoever counts what runs is told the same with the code as without: of a function's blocks too.
put('app/blocks.js', 'exports.of = function (n) { if (n > 1) { return "more" } else { return "less" } }\nexports.never = function () { return 1 }\n')
put('app/counted.js', 'require("./blocks").of(2)\nif (process.argv[2] === "stay") setTimeout(() => {}, 6000)\nfor (let i = 0; i < 12; i++) require("./m" + i).name()\n')
const counts = () => {
  rmSync(join(root, 'cov'), { recursive: true, force: true })
  runWith({ NODE_V8_COVERAGE: '/cov' }, 'counted.js')
  const [file] = readdirSync(join(root, 'cov'))
  return JSON.parse(readFileSync(join(root, 'cov', file), 'utf8')).result.filter(({ url }) => url.startsWith('file:///app/')).map(({ url, functions }) => ({ url, functions }))
}
const plain = counts()
same(plain.find(({ url }) => url.endsWith('blocks.js')).functions.find(({ functionName }) => functionName.endsWith('of')).isBlockCoverage, true, 'blocks are counted')
run('counted.js', 'stay')
writeFileSync(join(root, PACK), readFileSync(join(root, KEPT)))
same(readFileSync(join(root, PACK)).includes('/app/blocks.js'), true, 'the code of the counted modules is kept')
same(counts(), plain, 'and what is counted with it there is what was counted without')
rmSync(root, { recursive: true, force: true })
console.log(`${checks} right`)
