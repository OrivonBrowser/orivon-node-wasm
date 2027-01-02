// Work that takes every compiler of the program, and one line that says what it gave: the same on any Node.js. visits.test.ts runs it in a site's tab that is reloaded, closed and killed in the middle.
const { createHash } = require('node:crypto')
module.exports = function hot (rounds = 40, step = () => {}) {
  const h = createHash('sha256'), say = (x) => { h.update(`${typeof x} ${Object.is(x, -0) ? '-0' : String(x)};`) }
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 6, 1, 0x60, 1, 0x7f, 1, 0x7f, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 30, 1, 28, 0, 0x20, 0, 0x41, 2, 0x48, 0x04, 0x7f, 0x20, 0, 0x05, 0x20, 0, 0x41, 1, 0x6b, 0x10, 0, 0x20, 0, 0x41, 2, 0x6b, 0x10, 0, 0x6a, 0x0b, 0x0b]))).exports
  const ints = (n) => { let a = 1, b = 0; for (let i = 0; i < n; i++) { a = Math.imul(a ^ i, 0x9e3779b1); b = (b + (a >>> (i & 63)) | 0) - (a % 7 | 0) } return b }
  const floats = (n) => { let x = 0.5; for (let i = 1; i < n; i++) { x = Math.sqrt(x * i) / (1 + x) + Math.floor(x) - 1 / i; if (x !== x) x = 0.25 } return x }
  const big = (n) => { let a = 1n; for (let i = 0n; i < n; i++) a = BigInt.asUintN(64, a * 6364136223846793005n + i); return a }
  const words = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(97 + i * 7 % 26); return s.replace(/([aeiou])(?=[^aeiou]{2})/g, (m, v) => v.toUpperCase()).split(/[A-Z]/).map((w) => w.length).join('') }
  class A { constructor (v) { this.v = v } get g () { return this.v } m (o) { return o.v + this.v } }
  class B extends A { m (o) { try { if (o.v % 97 === 0) throw new RangeError(String(o.v)); return super.m(o) } catch (e) { return e.message.length } } }
  const objects = (n) => { const m = new Map(); let t = 0; for (let i = 0; i < n; i++) { const o = i & 1 ? new A(i) : new B(i); m.set(i % 101, o); t += o.m(m.get(i * 31 % 101) ?? o) + o.g; if (i === n - 5) t += [o].flatMap((x) => [x.v, -0.5])[1] } return t }
  for (let r = 0; r < rounds; r++) { say(ints(20000 + r)); say(floats(20000 + r)); say(big(2000n + BigInt(r))); say(words(3000 + r)); say(objects(8000 + r)); say(wasm.f(15 + r % 6)); step(r) }
  return h.digest('hex').slice(0, 16)
}
if (require.main === module) console.log(module.exports())
