// named-exports.mjs <shipped program> <its .names> <out.wasm> <side module>: the program as scripts/ship.mjs made it, not one instruction changed, that also exports every function <side module> asks
// of it, and with its names back in it. Prints what the side module wants and the program does not have.
import { readFileSync, writeFileSync } from 'node:fs'
const [from, names, to, side] = process.argv.slice(2)
const text = new TextDecoder(), bytes = readFileSync(from), rest = readFileSync(names)
const leb = (b, at) => { for (let v = 0, s = 1; ; s *= 128) { const x = b[at++]; v += (x & 127) * s; if (x < 128) return [v, at] } }
const number = (v) => { const out = []; do { out.push((v & 127) | (v > 127 ? 128 : 0)); v >>>= 7 } while (v); return Buffer.from(out) }
const section = (id, body) => Buffer.concat([Buffer.from([id]), number(body.length), body])
const numbers = new Map()
for (let at = 0; at < rest.length;) {
  const [size, body] = leb(rest, at + 1)
  if (rest[at] === 1) { let [count, i] = leb(rest, body); for (; count > 0; count--) { const [index, a] = leb(rest, i), [length, b] = leb(rest, a); i = b + length; const name = text.decode(rest.subarray(b, i)); if (!numbers.has(name)) numbers.set(name, index) } }
  at = body + size
}
const wanted = [...new Set(WebAssembly.Module.imports(new WebAssembly.Module(readFileSync(side))).filter((i) => (i.module === 'env' && i.kind === 'function') || i.module === 'GOT.func').map((i) => i.name))]
const missing = wanted.filter((name) => !numbers.has(name)), parts = [bytes.subarray(0, 8)]
for (let at = 8; at < bytes.length;) {
  const [size, body] = leb(bytes, at + 1), end = body + size
  if (bytes[at] === 7) {
    const [count, first] = leb(bytes, body), more = wanted.filter((name) => numbers.has(name)).map((name) => { const n = Buffer.from(`ct:${name}`); return Buffer.concat([number(n.length), n, Buffer.from([0]), number(numbers.get(name))]) })
    parts.push(section(7, Buffer.concat([number(count + more.length), bytes.subarray(first, end), ...more])))
  } else parts.push(bytes.subarray(at, end))
  at = end
}
parts.push(section(0, Buffer.concat([Buffer.from([4]), Buffer.from('name'), rest])))
writeFileSync(to, Buffer.concat(parts))
if (missing.length) { console.error(`not in the program: ${missing.join(' ')}`); process.exit(1) }
