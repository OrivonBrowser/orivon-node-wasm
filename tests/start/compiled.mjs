#!/usr/bin/env node
// Writes the numbers of the functions that the engine compiles when they are first called, in the order starts of Node.js call them:
//   compiled.mjs <program.wasm, rewritten for the host> <folder with icudt.dat> <list.json>
// The Node.js under the host says it in its trace events.
import { spawnSync } from 'node:child_process'
import { copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [program, data, to] = process.argv.slice(2)
if (to === undefined) { process.stderr.write('usage: compiled.mjs <program.wasm> <folder with icudt.dat> <list.json>\n'); process.exit(64) }

/** What is started, the most ordinary first: a line, a file with modules of its own, a thread. */
const CASES = [
  { args: ['-p', '1+1'], prints: '2\n' },
  { args: ['/app/main.js'], prints: 'a file, 3 modules\n' },
  { args: ['/app/main.mjs'], prints: 'a module\n' },
  { args: ['-e', 'new (require("worker_threads").Worker)("console.log(1)", { eval: true })'], prints: '1\n' }
]
const FILES = {
  'package.json': '{"name":"app"}',
  'main.js': 'const fs = require("fs"); const path = require("path"); const b = require("./lib/b"); setTimeout(() => console.log("a file, %d modules", [fs, path, b].length), 1)',
  'lib/b.js': 'class B extends require("events") {}; module.exports = new B()',
  'main.mjs': 'import fs from "node:fs"; import b from "./lib/b.js"; await 1; console.log(fs && b ? "a module" : "nothing")'
}

const folder = mkdtempSync(join(tmpdir(), 'node-compiled-'))
const into = (from, path) => { try { linkSync(from, path) } catch { copyFileSync(from, path) } }
try {
  for (const each of ['root/usr/bin', 'root/usr/lib/node', 'root/app/lib', 'root/tmp']) mkdirSync(join(folder, each), { recursive: true })
  into(program, join(folder, 'root/usr/bin/node'))
  into(join(data, 'icudt.dat'), join(folder, 'root/usr/lib/node/icudt.dat'))
  for (const [name, text] of Object.entries(FILES)) writeFileSync(join(folder, 'root/app', name), text)
  // wasix-run ends by another program in its place, which would leave the trace unwritten.
  writeFileSync(join(folder, 'stays.cjs'), 'process.execve = undefined')
  const found = new Set()
  for (const { args, prints } of CASES) {
    const trace = join(folder, 'trace.json')
    const { status, stdout, stderr } = spawnSync(join(process.env.NW_ROOT, 'bin/node24'), ['--experimental-wasm-exnref', '--max-old-space-size=4096', '--require', join(folder, 'stays.cjs'),
      '--trace-event-categories', 'v8.wasm,v8.wasm.detailed,disabled-by-default-v8.wasm.detailed', '--trace-event-file-pattern', trace,
      join(process.env.NW_HOST, 'scripts/wasix-run.mjs'), '--dir', join(folder, 'root'), '--path', '/usr/bin/node', '--cwd', '/app', '--env', 'NODE_ICU_DATA=/usr/lib/node', '--env', 'HOME=/tmp', join(folder, 'root/usr/bin/node'), ...args], { encoding: 'utf8', timeout: 120000 })
    if (status !== 0 || stdout !== prints) throw new Error(`node ${args.join(' ')} ended with ${status}: ${stdout}${stderr}`)
    const events = JSON.parse(readFileSync(trace, 'utf8')).traceEvents.filter(({ name, args }) => name === 'wasm.CompileLazy' && args.func_index !== undefined).sort((a, b) => a.ts - b.ts)
    if (events.length < 1000) throw new Error(`the engine named ${events.length} functions of ${args.join(' ')}: does this Node.js still say what it compiles?`)
    for (const { args: { func_index: index } } of events) found.add(index)
    rmSync(trace)
  }
  writeFileSync(to, JSON.stringify([...found]))
  process.stdout.write(`${found.size} functions listed\n`)
} finally {
  rmSync(folder, { recursive: true, force: true })
}
