#!/usr/bin/env node
// Makes the program a site ships out of the one the linker wrote:
//   ship.mjs <linked.wasm> <out.wasm> [--no-optimize]
// Out go the debug sections, the exports with a C++ or Rust name (N1 and dlopen(null) of node:ffi reach C names; a mangled one would only be a root the
// collector of unused functions stops at, and work for the engine at the start of each thread) and what Binaryen finds to spare. Each memory.grow becomes a call of the program's own, which takes more at a time. The host's rewriting comes
// last, so that no start does it. The names of the functions go to <out.wasm>.names, which `ship.mjs --names <out.wasm.names> < trace` puts into a stack trace.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const [CUSTOM, IMPORT, EXPORT, CODE] = [0, 2, 7, 10]
const utf8 = new TextDecoder()
/** What memory.size and memory.grow are in the program (src/base/platform/memory-grow-wasm.h of V8's port). */
const STEPS = ['__orivon_memory_size', '__orivon_memory_grow']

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

/** The place behind the instruction at `at`. It knows what this program is made of, and throws at any other. */
function after (code, at) {
  const skip = (from) => { while (code[from] > 127) from++; return from + 1 }
  const places = (from) => skip(code[from] & 64 ? skip(skip(from)) : skip(from)) // The alignment, whose bit 6 says that a memory is named, and the offset.
  const type = (from) => code[from] === 0x63 || code[from] === 0x64 ? skip(from + 1) : skip(from)
  const list = (from, one) => { let [count, next] = leb(code, from); for (; count > 0; count--) next = one(next); return next }
  const op = code[at++]
  if (op >= 0x45 && op <= 0xc4 || [0x00, 0x01, 0x05, 0x0a, 0x0b, 0x0f, 0x19, 0x1a, 0x1b, 0xd1, 0xd3, 0xd4].includes(op)) return at
  if (op >= 0x28 && op <= 0x3e) return places(at)
  if (op >= 0x20 && op <= 0x26 || [0x07, 0x08, 0x09, 0x0c, 0x0d, 0x10, 0x12, 0x14, 0x15, 0x18, 0x3f, 0x40, 0x41, 0x42, 0xd0, 0xd2, 0xd5, 0xd6].includes(op)) return skip(at)
  switch (op) {
    case 0x02: case 0x03: case 0x04: case 0x06: return type(at)
    case 0x0e: return skip(list(at, skip))
    case 0x11: case 0x13: return skip(skip(at))
    case 0x1c: return list(at, type)
    case 0x1f: return list(type(at), (from) => skip(code[from] < 2 ? skip(from + 1) : from + 1))
    case 0x43: return at + 4
    case 0x44: return at + 8
    case 0xfc: case 0xfd: case 0xfe: { const [sub, next] = leb(code, at)
      if (op === 0xfc) return sub < 8 ? next : [8, 10, 12, 14].includes(sub) ? skip(skip(next)) : skip(next)
      if (op === 0xfe) return sub === 3 ? next + 1 : places(next)
      return sub < 12 || sub === 92 || sub === 93 ? places(next) : sub < 14 ? next + 16 : sub > 20 && sub < 35 ? next + 1 : sub > 83 && sub < 92 ? places(next) + 1 : next }
  }
  throw new Error(`instruction 0x${op.toString(16)} is none that ship.mjs knows`)
}

/** The code section with a call of `size` for each memory.size and of `grow` for each memory.grow but those in the two functions themselves (src/base/platform/memory-grow-wasm.h of V8's port). */
function growsBySteps ({ body }, imported, size, grow) {
  const parts = [], calls = { 0x3f: Buffer.concat([Buffer.from([0x10]), number(size)]), 0x40: Buffer.concat([Buffer.from([0x10]), number(grow)]) }
  let [count, at] = leb(body, 0), own = 0, others = 0
  parts.push(number(count))
  for (let index = imported; count > 0; count--, index++) {
    const [length, start] = leb(body, at), end = start + length, made = []
    let from = start, here = start
    for (let groups = leb(body, here), left = (here = groups[1], groups[0]); left > 0; left--) { here = leb(body, here)[1]; here = leb(body, body[here] === 0x63 || body[here] === 0x64 ? here + 1 : here)[1] }
    while (here < end) {
      const next = after(body, here), call = calls[body[here]]
      if (call !== undefined) {
        if (index === size || index === grow) own++
        else { others++; made.push(body.subarray(from, here), call); from = next }
      }
      here = next
    }
    if (here !== end || body[end - 1] !== 0x0b) throw new Error(`function ${index} was read wrongly`)
    if (made.length === 0) parts.push(body.subarray(at, end))
    else { made.push(body.subarray(from, end)); const whole = Buffer.concat(made); parts.push(number(whole.length), whole) }
    at = end
  }
  if (own === 0 || others === 0) throw new Error('the memory is grown by no function that ship.mjs knows')
  process.stdout.write(`memory.size and memory.grow: ${others} places call the program's own\n`)
  const made = Buffer.concat(parts)
  return Buffer.concat([Buffer.from([CODE]), number(made.length), made])
}

/** How many functions are imported, and the numbers of the exported functions `wanted`. */
function functionsOf (all, wanted) {
  const imports = all.find(({ id }) => id === IMPORT)?.body, found = {}
  let imported = 0
  if (imports !== undefined) for (let [count, at] = leb(imports, 0); count > 0; count--) {
    for (let text = 0; text < 2; text++) { const [length, start] = leb(imports, at); at = start + length }
    const kind = imports[at++]
    if (kind === 0) { imported++; at = leb(imports, at)[1] } else if (kind === 4) at = leb(imports, at + 1)[1]
    else if (kind === 3) at = leb(imports, imports[at] === 0x63 || imports[at] === 0x64 ? at + 1 : at)[1] + 1
    else { if (kind === 1) at = leb(imports, imports[at] === 0x63 || imports[at] === 0x64 ? at + 1 : at)[1]; const [flags, least] = leb(imports, at); at = leb(imports, least)[1]; if (flags & 1) at = leb(imports, at)[1] }
  }
  const { body } = all.find(({ id }) => id === EXPORT)
  for (let [count, at] = leb(body, 0); count > 0; count--) {
    const [length, text] = leb(body, at), name = utf8.decode(body.subarray(text, text + length)), [index, next] = leb(body, text + length + 1)
    if (wanted.includes(name)) found[name] = index
    at = next
  }
  return { imported, numbers: wanted.map((name) => found[name]) }
}

function fewerExports ({ body }) {
  const kept = []
  let [count, at] = leb(body, 0)
  for (; count > 0; count--) {
    const from = at
    const [length, text] = leb(body, at)
    const name = utf8.decode(body.subarray(text, text + length))
    ;[, at] = leb(body, text + length + 1)
    if (!/^_(Z|R)/.test(name) && !STEPS.includes(name)) kept.push(body.subarray(from, at))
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
const parts = [...sections(linked)].filter(({ id, name }) => id !== CUSTOM || !name.startsWith('.debug'))
const { imported, numbers: [size, grow] } = functionsOf(parts, STEPS)
if (grow === undefined) process.stdout.write('memory.grow stays as it is: the program has no function for it\n')
let bytes = joined(linked, parts.map((each) => each.id === EXPORT ? fewerExports(each) : each.id === CODE && grow !== undefined ? growsBySteps(each, imported, size, grow) : each.all))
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
