// A WebAssembly function of thousands of blocks, loops and branches, run until it is compiled by every tier: the engine under this
// program cannot optimize so large a function whole.
const leb = (n) => { const out = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; out.push(b) } while (n); return out }
const sleb = (n) => { const out = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && (b & 64))) { out.push(b); return out } out.push(b | 128) } }
const section = (id, bytes) => [id, ...leb(bytes.length), ...bytes]
const vec = (list) => [...leb(list.length), ...list.flat()]
let seed = 1
const random = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n }

// Locals: 0 x, 1 sum, 2, 3 and 6 counters of loops, 4 a double, 5 a 64-bit number.
const get = (i) => [0x20, i], set = (i) => [0x21, i], i32 = (n) => [0x41, ...sleb(n)]
const mix = (n) => [...get(1), ...i32(n), 0x6a, ...i32(random(31) + 1), 0x77, ...get(0), 0x73, ...set(1)]
const odd = (n) => [...get(1), ...i32(n), 0x71]
function code (size) {
  const out = []
  let depth = 0
  const loops = []
  for (let n = 0; n < size; n++) {
    const kind = random(12)
    if (kind === 0 && loops.filter(Boolean).length < 2) { out.push(0x03, 0x40); depth++; loops.push(true) } else if (kind < 4) { out.push(0x02, 0x40); depth++; loops.push(false) }
    else if (kind < 8 && depth > 0) {
      const loop = loops.pop(); const counter = loops.filter(Boolean).length === 0 ? 2 : 6
      // A loop goes round until its counter is a multiple of four.
      if (loop) out.push(...get(counter), ...i32(1), 0x6a, 0x22, counter, ...i32(3), 0x71, 0x0d, 0)
      out.push(0x0b); depth--
    } else if (kind === 8 && depth > 1) {
      // Only out of blocks: a branch back is a loop's own.
      const to = random(Math.min(depth, 40))
      if (!loops[depth - 1 - to]) out.push(...odd(1 << random(8)), 0x0d, ...leb(to))
    } else if (kind === 9 && depth > 3) {
      const targets = [0, 1, 2, 3].filter((to) => !loops[depth - 1 - to])
      if (targets.length > 1) out.push(0x02, 0x40, ...odd(3), 0x0e, ...leb(targets.length - 1), ...targets.flatMap((to) => leb(to + 1)), 0x0b)
    } else if (kind === 10) out.push(...get(4), ...get(1), 0xb7, 0xa0, ...i32(3), 0xb7, 0xa3, ...set(4), ...get(5), ...get(1), 0xad, 0x7c, ...set(5))
    else out.push(...mix(random(100000)), ...odd(4), 0x04, 0x40, ...mix(n), 0x05, ...mix(-n), 0x0b)
  }
  while (depth-- > 0) out.push(0x0b)
  return out
}
// Around all of it a loop that ends when the counter says so, so that every part leads back to the first.
const body = [
  ...vec([[4 - 1, 0x7f], [1, 0x7c], [1, 0x7e], [1, 0x7f]]),
  0x03, 0x40, ...code(24000), ...get(3), ...i32(1), 0x6a, 0x22, 3, ...i32(5), 0x49, 0x0d, 0, 0x0b,
  ...get(1), ...get(4), 0xfc, 0x02, 0x73, ...get(5), 0xa7, 0x73, 0x0b
]
const bytes = Uint8Array.from([
  0, 97, 115, 109, 1, 0, 0, 0,
  ...section(1, vec([[0x60, 1, 0x7f, 1, 0x7f]])), ...section(3, vec([[0]])),
  ...section(7, vec([[1, 102, 0, 0]])), ...section(10, vec([[...leb(body.length), ...body]]))
])
const { f } = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
let sum = 0
for (let i = 0; i < 3000; i++) sum = (Math.imul(sum, 31) + f(i)) | 0
console.log(bytes.length, sum, f(-1), f(7))
