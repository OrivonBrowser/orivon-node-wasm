// trace.mjs <traced.wasm> <secrets> [<op name part>]: runs each operation of ct.c under that many secrets and compares all it did: which way every
// branch went and every address it read or wrote (wasm-opt --instrument-memory --log-execution made the program say so). An operation is SAME, or
// the first place where two secrets part is named, with how many events differ. This proves nothing about secrets that were not run; a difference
// is proof that there is one.
// SIDE=<side module>: the operations are in that module, and all they call is the traced program's own code (named-exports.mjs).
import { readFileSync } from 'node:fs'
const [file, count = '4', only = ''] = process.argv.slice(2)
const bytes = readFileSync(file), module = new WebAssembly.Module(bytes)
let on = false, stop = -1, where = '', log = new Float64Array(1 << 20), n = 0, brk = 0
const add = (v) => { if (n === stop) where = new Error().stack.split('\n').filter((l) => /wasm:/.test(l)).slice(0, 3).map((l) => /at (\S+)/.exec(l)[1].replace(/^\S*\.(wasm|raw)\./, '')).join(' < ')
  if (n === log.length) { const more = new Float64Array(log.length * 2); more.set(log); log = more } log[n++] = v }
const memory = new WebAssembly.Memory({ initial: process.env.SIDE ? 4096 : 200, maximum: 65536, shared: true })
const view = () => new DataView(memory.buffer)
const imports = {}
for (const { module: from, name, kind } of WebAssembly.Module.imports(module)) {
  imports[from] ??= {}
  if (kind === 'memory') { imports[from][name] = memory; continue }
  if (kind !== 'function') throw new Error(`import ${from}.${name} ${kind}`)
  imports[from][name] = from === 'trace' ? () => { on = name === 'on' }
    // Events: a place in the program is odd, an address even with its place before it.
    : name === 'log_execution' ? (place) => { if (on) add(place * 4 + 1) }
    : name === 'load_ptr' || name === 'store_ptr' ? (place, size, offset, address) => { if (on) { add(place * 4 + (name === 'load_ptr' ? 2 : 3)); add(((address >>> 0) + (offset >>> 0)) * 4) } return address }
    : /^(load|store)_val/.test(name) ? (place, value) => value
    : name.startsWith('memory_grow') ? (place, a, b) => b === undefined ? a : b
    : name === 'random_get' ? (at, size) => { new Uint8Array(memory.buffer, at >>> 0, size).fill(7); return 0 }
    : name === 'args_sizes_get' || name === 'environ_sizes_get' ? (a, b) => { view().setUint32(a, 0, true); view().setUint32(b, 0, true); return 0 }
    : name === 'clock_time_get' ? (id, precision, at) => { view().setBigUint64(at, 1700000000000000000n, true); return 0 }
    : name === 'syscall' ? (...a) => { if (process.env.CALLS) console.error('syscall', a.map(String).join(' ')); return -38n }
    : name === 'preempt' ? () => 0
    : (...a) => { if (process.env.CALLS) console.error('call', from, name, a.map(String).join(' ')); return name === 'args_get' || name === 'environ_get' ? 0 : 8 }
}
const instance = new WebAssembly.Instance(module, imports)
let x = instance.exports
try {
  x.__wasm_call_ctors()
  if (process.env.SIDE) x = beside(x, new WebAssembly.Module(readFileSync(process.env.SIDE)))
} catch (e) { console.error('constructors', e, e.stack); process.exit(3) }
process.on('uncaughtException', (e) => { console.error(e.stack ?? e); process.exit(3) })
/** The side module in the program's memory and table, its calls bound to the program's functions. */
function beside (program, side) {
  const [info] = WebAssembly.Module.customSections(side, 'dylink.0'), table = program.__indirect_function_table, head = new Uint8Array(info)
  let at = 2; const next = () => { let v = 0; for (let s = 1; ; s *= 128) { const b = head[at++]; v += (b & 127) * s; if (b < 128) return v } }
  if (head[0] !== 1) throw new Error('dylink.0 does not begin with sizes')
  const size = next(), align = next(), slots = next(), from = (name) => program[`ct:${name}`], global = (value) => new WebAssembly.Global({ value: 'i32', mutable: true }, value)
  const base = from('aligned_alloc')(Math.max(16, 1 << align), size + 16), first = table.grow(slots + 64); let free = first + slots
  new Uint8Array(memory.buffer).fill(0, base, base + size)
  const given = { env: { memory, __indirect_function_table: table, __stack_pointer: program.__stack_pointer, __memory_base: base, __table_base: first }, trace: imports.trace ?? {}, 'GOT.func': {}, 'GOT.mem': {} }
  for (const { module: where, name, kind } of WebAssembly.Module.imports(side)) {
    if (where === 'GOT.func') { table.set(free, from(name)); given[where][name] = global(free++) } else if (where === 'trace') given.trace[name] = () => { on = name === 'on' }
    else if (where === 'GOT.mem') given[where][name] = global(0)
    else if (kind === 'function') given.env[name] = from(name)
  }
  const own = new WebAssembly.Instance(side, given).exports
  for (const [where, all] of [['GOT.func', given['GOT.func']], ['GOT.mem', given['GOT.mem']]]) for (const name in all) if (all[name].value === 0) { if (own[name] === undefined) throw new Error(`${where}.${name} is nowhere`); all[name].value = base + own[name].value }
  own.__wasm_apply_data_relocs?.(); own.__wasm_call_ctors?.()
  return own
}
const text = (at) => { let s = ''; for (const m = new Uint8Array(memory.buffer); m[at]; at++) s += String.fromCharCode(m[at]); return s }
let bad = 0
// What differs and is known to, each in the function where it first does: OpenSSL without assembly is like this on Linux too.
const LADDER = 'BIGNUM steps on a point blinded by a random factor, which is the same here in each run', RESULT = 'leading zero bytes of the result'
const known = { 'RSA PKCS#1 padding, message': ['ossl_rsa_padding_check_PKCS1_type_2', 'the length of what is returned, which a wrong message has too'],
  'P-521 k*G': ['bin2bn', RESULT], 'P-521 k*P': ['bin2bn', RESULT], 'secp256k1 k*G': ['BN_sub', LADDER], 'secp256k1 k*P': ['BN_sub', LADDER], 'brainpoolP256r1 k*P': ['BN_sub', LADDER] }
for (let op = 0; ; op++) {
  const at = x.ct_name(op); if (!at) break
  const name = text(at); if (!name.includes(only)) continue
  // The first runs also fetch and make tables. Then all of memory is kept, and put back before each run: what an earlier run left in the heap is no difference.
  const ran = []; let failed
  for (let k = 0; k < 2; k++) { n = 0; on = false; const r = x.ct(op, 2); if (r <= 0) failed = r }
  if (failed !== undefined) { console.log(`${name.padEnd(36)} did not run (${failed})`); bad = 1; continue }
  const kept = new Uint8Array(memory.buffer).slice()
  const run = (which) => { const now = new Uint8Array(memory.buffer); now.set(kept); now.fill(0, kept.length); n = 0; on = false; x.ct(op, which) }
  for (let which = 0; which < Number(count); which++) { run(which); ran.push(log.slice(0, n)) }
  // Two runs with one secret must agree, or the comparison says nothing.
  run(2); const again = log.slice(0, n)
  const part = (a, b) => { const l = Math.min(a.length, b.length); for (let i = 0; i < l; i++) if (a[i] !== b[i]) return i; return a.length === b.length ? -1 : l }
  if (part(again, ran[2] ?? ran[0]) >= 0 && ran.length > 2) { console.log(`${name.padEnd(36)} differs between two runs with one secret`); bad = 1; continue }
  let worst = -1, by
  for (const other of [...ran.keys()].slice(1)) { const p = part(ran[0], ran[other]); if (p >= 0 && (worst < 0 || p < worst)) { worst = p; by = other } }
  // Without the two extreme secrets: what random secrets alone show.
  let random = -1; for (let i = 3; i < ran.length; i++) if (part(ran[2], ran[i]) >= 0) random = i
  const kind = (i, t) => t[i] === undefined ? 'end' : t[i] % 4 === 1 ? 'branch' : t[i] % 4 === 0 ? 'address' : 'access'
  if (worst < 0) console.log(`${name.padEnd(36)} SAME       ${ran[0].length} events, ${ran.length} secrets`)
  else {
    stop = worst; run(by); stop = -1
    const expected = known[name] !== undefined && where.split(' < ')[0].endsWith(known[name][0])
    if (!expected) bad = 1
    const others = new Set(ran.map((r) => r.length))
    console.log(`${name.padEnd(36)} ${expected ? 'KNOWN    ' : 'DIFFERENT'}  ${expected ? known[name][1] + ': ' : ''}${kind(worst, ran[0])} in ${where}, event ${worst} of ${ran[0].length}; random secrets ${random >= 0 ? 'differ' : 'do not'}; ${others.size === 1 ? 'as many events each' : 'events ' + [...others].join(' ')}`)
  }
}
process.exit(bad)
