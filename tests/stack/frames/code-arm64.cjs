// node --perf-basic-prof --no-wasm-code-gc --no-wasm-lazy-compilation [--liftoff-only | --no-liftoff --no-wasm-inlining] code-arm64.cjs <list.json> <out.json>
// On an arm64 engine (Node.js, or Electron with ELECTRON_RUN_AS_NODE=1; qemu-aarch64 will do): the frame of each function of the modules in the list, read from the machine code in this process's own
// memory, since a release has no disassembler (Electron) or takes an hour to print what this reads in seconds (Node.js under qemu). Writes [[file, [[index, bytes], ...]], ...].
const fs = require('node:fs'), [list, out] = process.argv.slice(2), map = `/tmp/perf-${process.pid}.map`
const memory = fs.openSync('/proc/self/mem', 'r'), names = fs.openSync(map, 'r'), all = [], kept = []
const PAIRS = 32 // The return address, the frame pointer, the kind of the frame and the instance: stored before sp is moved.
/** The most that one instruction takes from sp: `sub sp, sp, #n`, or `sub sp, sp, xN, lsl #n` of a number that movz and movk made. */
function taken (code) { let most = 0; const x = {}
  for (let at = 0; at + 4 <= code.length; at += 4) { const word = code.readUInt32LE(at), part = (word >>> 5 & 0xffff) << (word >>> 21 & 3) * 16; let n = 0
    if ((word & 0xff8003ff) >>> 0 === 0xd10003ff) n = (word >>> 10 & 0xfff) << (word >>> 22 & 1) * 12
    else if ((word & 0xff800000) >>> 0 === 0xd2800000) x[word & 31] = part
    else if ((word & 0xff800000) >>> 0 === 0xf2800000) x[word & 31] |= part
    else if ((word & 0xffe0e3ff) >>> 0 === 0xcb2063ff) { const by = x[word >>> 16 & 31]; if (by === undefined) throw new Error('a frame of a size that is not read'); n = by * 2 ** (word >>> 10 & 7) }
    most = Math.max(most, n) }
  return most + PAIRS }
let at = 0
for (const file of JSON.parse(fs.readFileSync(list))) {
  try { kept.push(new WebAssembly.Module(fs.readFileSync(file))) } catch (e) { console.log('ERR', file, String(e)); continue }
  const text = Buffer.alloc(fs.fstatSync(names).size - at); fs.readSync(names, text, 0, text.length, at); at += text.length
  const last = new Map(); for (const line of text.toString('latin1').split('\n')) { const m = /^(?:0x)?([0-9a-f]+) ([0-9a-f]+) .*wasm-function\[(\d+)\]/.exec(line); if (m) last.set(+m[3], [BigInt(`0x${m[1]}`), parseInt(m[2], 16)]) }
  all.push([file, [...last].map(([index, [address, size]]) => { const code = Buffer.alloc(size); fs.readSync(memory, code, 0, size, address); return [index, taken(code)] })]) }
fs.writeFileSync(out, JSON.stringify(all)); fs.unlinkSync(map)
