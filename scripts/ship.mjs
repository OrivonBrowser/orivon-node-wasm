#!/usr/bin/env node
// Makes the program a site ships out of the one the linker wrote:
//   ship.mjs <linked.wasm> <out.wasm> [--no-optimize]
// Out go the debug sections, the exports with a C++ or Rust name (N1 and dlopen(null) of node:ffi reach C names; a mangled one would only be a root the
// collector of unused functions stops at, and work for the engine at the start of each thread) and what Binaryen finds to spare. The host's rewriting comes
// last, so that no start does it. The names of the functions go to <out.wasm>.names, which `ship.mjs --names <out.wasm.names> < trace` puts into a stack trace.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [CUSTOM, EXPORT] = [0, 7]
const utf8 = new TextDecoder()

function leb (bytes, at) {
  for (let value = 0, scale = 1; ; scale *= 128) { const byte = bytes[at++]; value += (byte & 127) * scale; if (byte < 128) return [value, at] }
}
function number (value) {
  const out = []
  do { out.push((value & 127) | (value > 127 ? 128 : 0)); value >>>= 7 } while (value !== 0)
  return Buffer.from(out)
}
function * sections (bytes) {
  for (let at = 8; at < bytes.length;) {
    const [size, body] = leb(bytes, at + 1)
    const found = { id: bytes[at], all: bytes.subarray(at, body + size), body: bytes.subarray(body, body + size) }
    if (found.id === CUSTOM) { const [length, from] = leb(found.body, 0); found.name = utf8.decode(found.body.subarray(from, from + length)); found.rest = found.body.subarray(from + length) }
    yield found
    at = body + size
  }
}
const joined = (bytes, parts) => Buffer.concat([bytes.subarray(0, 8), ...parts])

function fewerExports ({ body }) {
  const kept = []
  let [count, at] = leb(body, 0)
  for (; count > 0; count--) {
    const from = at
    const [length, text] = leb(body, at)
    const name = utf8.decode(body.subarray(text, text + length))
    ;[, at] = leb(body, text + length + 1)
    if (!/^_(Z|R)/.test(name)) kept.push(body.subarray(from, at))
  }
  const made = Buffer.concat([number(kept.length), ...kept])
  return Buffer.concat([Buffer.from([EXPORT]), number(made.length), made])
}

/** `runnable` of the host in `folder`: a checkout of orivon-shim, or the package as npm installs it, which carries its sources and not scripts/wasix-runnable.mjs. */
async function hostsRewriting (folder) {
  const { default: esbuild } = await import(pathToFileURL(createRequire(join(folder, 'package.json')).resolve('esbuild')).href)
  const made = mkdtempSync(join(tmpdir(), 'nw-runnable-'))
  try {
    const out = join(made, 'prepare.mjs')
    await esbuild.build({ entryPoints: [join(folder, 'src/shim/wasix/kernel/programs/prepare.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' })
    return (await import(pathToFileURL(out).href)).runnable
  } finally {
    rmSync(made, { recursive: true, force: true })
  }
}

/** The names of the functions, by their numbers. */
function namesIn (section) {
  const found = []
  for (let at = 0; at < section.length;) {
    const [size, body] = leb(section, at + 1)
    if (section[at] === 1) {
      let [count, from] = leb(section, body)
      for (; count > 0; count--) {
        const [index, next] = leb(section, from)
        const [length, text] = leb(section, next)
        found[index] = utf8.decode(section.subarray(text, text + length))
        from = text + length
      }
    }
    at = body + size
  }
  return found
}

const [from, to, ...options] = process.argv.slice(2)
if (from === '--names') {
  const names = namesIn(readFileSync(to))
  process.stdout.write(readFileSync(0, 'utf8').replace(/(wasm-function\[)(\d+)(\])/g, (all, open, index, close) => names[index] === undefined ? all : `${open}${index} ${names[index]}${close}`))
  process.exit(0)
}
if (to === undefined) { process.stderr.write('usage: ship.mjs <linked.wasm> <out.wasm> [--no-optimize]\n'); process.exit(64) }

const linked = readFileSync(from)
const part = `${to}.part`
const said = (what, bytes) => { process.stdout.write(`${what.padEnd(34)} ${String(bytes.length).padStart(11)}\n`) }
said('as linked', linked)
let bytes = joined(linked, [...sections(linked)].filter(({ id, name }) => id !== CUSTOM || !name.startsWith('.debug')).map((each) => each.id === EXPORT ? fewerExports(each) : each.all))
said('without debug sections and exports', bytes)
if (!options.includes('--no-optimize')) {
  writeFileSync(part, bytes)
  // Nothing is inlined: a function made of many takes the engine several times as long to compile when it is hot, and takes more of the engine's stack
  // (kHostStackSize in V8's port counts on what its frames are).
  const features = ['threads', 'bulk-memory', 'bulk-memory-opt', 'simd', 'exception-handling', 'tail-call', 'reference-types', 'multivalue', 'mutable-globals', 'nontrapping-float-to-int', 'sign-ext', 'extended-const', 'call-indirect-overlong']
  execFileSync(join(process.env.KIT, 'toolchain/binaryen/bin/wasm-opt'), [...features.map((name) => `--enable-${name}`), '-Os', '--skip-pass=inlining-optimizing', '--skip-pass=inlining', '-g', part, '-o', part], { stdio: 'inherit', env: { ...process.env, BINARYEN_CORES: process.env.JOBS ?? '3' } })
  bytes = readFileSync(part)
}
const all = [...sections(bytes)]
const names = all.find(({ name }) => name === 'name')
if (names !== undefined) writeFileSync(`${to}.names`, names.rest)
bytes = joined(bytes, all.filter(({ id, name }) => id !== CUSTOM || !['name', 'producers', 'target_features'].includes(name)).map((each) => each.all))
said('optimized, its names beside it', bytes)
writeFileSync(part, bytes)
const rewritten = await hostsRewriting(process.env.NW_HOST)
bytes = rewritten(new Uint8Array(readFileSync(part)))
writeFileSync(part, bytes)
said('rewritten for the host', bytes)
renameSync(part, to)
rmSync(part, { force: true })
