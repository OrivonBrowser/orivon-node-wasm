// node --expose-gc held.js: what is in use stays and what is dropped goes, in collections that begin in the middle of a function. Says the same on every computer.
'use strict'
const vm = require('node:vm')
const v8 = require('node:v8')
const { createHash, createSecretKey } = require('node:crypto')
const contexts = () => v8.getHeapStatistics().number_of_native_contexts
const say = (what, right) => { console.log(`${what}: ${right ? 'right' : 'WRONG'}`); if (!right) process.exitCode = 1 }

// In use across collections, with calls between them that make more of the same.
const made = []
for (let at = 0; at < 40; at++) {
  const context = vm.createContext({ at, collect: gc })
  const script = new vm.Script('collect(); var kept = at * 2; collect(); (() => { collect(); return kept + at })')
  made.push({ at, add: script.runInContext(context), context, script })
  gc()
}
say('contexts and scripts in use', made.every(({ at, add, context, script }) => add() === at * 3 && context.kept === at * 2 && script.runInContext(context)() === at * 3))

// A script whose own object nobody holds while it runs.
say('a script dropped while it runs', new vm.Script('collect(); let sum = 0; for (let i = 0; i < 1000; i++) { sum += i; if (i % 100 === 0) { collect() } } sum').runInNewContext({ collect: gc }) === 499500)

const formats = []
for (let at = 0; at < 60; at++) { formats.push(new Intl.NumberFormat('en-US', { minimumFractionDigits: at % 5 })); if (at % 9 === 0) gc() }
say('Intl objects in use', formats.every((format, at) => format.format(1234.5) === (1234.5).toLocaleString('en-US', { minimumFractionDigits: at % 5 })))

const hashes = Array.from({ length: 50 }, (_, at) => createHash('sha256').update(String(at)))
const keys = Array.from({ length: 50 }, (_, at) => createSecretKey(Buffer.alloc(32, at)))
gc()
say('hashes and keys in use', hashes.every((hash, at) => hash.digest('hex') === createHash('sha256').update(String(at)).digest('hex')) && keys.every((key, at) => key.export()[0] === at))

const bytes = Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0, 7, 7, 1, 3, 97, 100, 100, 0, 0, 10, 9, 1, 7, 0, 32, 0, 32, 1, 106, 11])
const adds = Array.from({ length: 60 }, (_, at) => { if (at % 7 === 0) gc(); return new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.add })
gc()
say('WebAssembly in use', adds.every((add, at) => add(at, 1) === at + 1))

// Dropped, and freed before the function returns.
made.length = 0
const before = contexts()
for (let at = 0; at < 100; at++) vm.createContext({ at })
gc(); gc()
say('dropped contexts go in the same turn', contexts() <= Math.min(before, 3))

// More than the heap could hold at once.
let last
for (let at = 0; at < 1500; at++) last = vm.createContext({ at })
say('1500 contexts in one turn', vm.runInContext('at', last) === 1499)

const started = process.memoryUsage().rss
for (let at = 0; at < 20000; at++) formats[at % 60] = new Intl.NumberFormat('de-DE', { minimumFractionDigits: at % 5 })
say('20000 Intl objects in one turn', process.memoryUsage().rss - started < 250 * 1048576)
