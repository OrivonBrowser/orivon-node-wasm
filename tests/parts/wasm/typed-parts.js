// Limit: 300
// Functions so large that the engine gets them in parts, with blocks, loops, conditions and handlers whose type is one of the module's: with parameters, or with more than one result.
const leb = (n) => { const o = []; do { o.push((n & 127) | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; };
const sleb = (n) => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
const vec = (l) => [...leb(l.length), ...l.flat()], i32 = (n) => [0x41, ...sleb(n)];
const sec = (id, b) => [id, ...leb(b.length), ...b];
const make = (kind, n, padding) => {
  // Types: 0 (a, b) -> r, then as many others as `padding` says, then what the blocks have.
  const types = [[0x60, 2, 0x7f, 0x7f, 1, 0x7f]]; for (let i = 0; i < padding; i++) types.push([0x60, 1, 0x7e, ...vec(Array.from({ length: i % 90 + 2 }, (_, k) => [k & 1 ? 0x7d : 0x7c]))]);
  const T = types.length; types.push([0x60, 1, 0x7f, 1, 0x7f], [0x60, 0, 2, 0x7f, 0x7f], [0x60, 2, 0x7f, 0x7f, 2, 0x7f, 0x7f], [0x60, 1, 0x7f, 0]);
  const A = [0x20, 0], B = [0x20, 1], S = [0x20, 2], setS = [0x21, 2], t = (k) => sleb(T + k), step = (i) => [...S, ...i32(i * 7 + 1), 0x6a, ...B, 0x73];
  const some = {
    block: (i) => [...step(i), 0x02, ...t(0), ...i32(3), 0x6c, 0x22, 2, ...S, ...i32(1), 0x71, 0x0d, 0, ...i32(i), 0x6a, 0x0b, ...setS],
    loop: (i) => [...i32(3), ...setS, ...step(i), 0x03, ...t(0), ...i32(1), 0x6a, 0x22, 2, ...S, ...i32(3), 0x71, 0x0d, 0, 0x0b, ...setS],
    if: (i) => [...step(i), ...S, ...i32(1), 0x71, 0x04, ...t(0), ...i32(5), 0x6c, 0x05, ...i32(i), 0x73, 0x0b, ...setS],
    two: (i) => [0x02, ...t(1), ...step(i), ...S, 0x0b, 0x02, ...t(2), 0x6b, ...B, ...S, ...i32(1), 0x71, 0x0d, 0, ...i32(i), 0x6a, 0x0b, 0x6a, ...setS],
    try: (i) => [...step(i), 0x06, ...t(0), 0x22, 2, ...i32(3), 0x71, 0x45, 0x04, 0x40, ...S, 0x08, 0, 0x0b, ...S, ...i32(9), 0x6a, 0x07, 0, ...i32(i), 0x6a, 0x0b, ...setS],
    table: (i) => [0x02, 0x7f, 0x1f, ...t(1), 1, 0, 0, 0, ...step(i), 0x22, 2, ...i32(3), 0x71, 0x45, 0x04, 0x40, ...S, 0x08, 0, 0x0b, ...S, ...i32(i), 0x0b, 0x6a, 0x0b, ...setS],
  };
  const b = [...A, ...setS]; for (let i = 0; i < n; i++) { b.push(...some[kind](i), ...S, ...i32(i & 7), 0x76, ...i32(1), 0x71, 0x04, 0x40, ...S, ...i32(i | 1), 0x6c, ...setS, 0x0b); if (i % 40 === 39) b.push(0x02, 0x40, 0x0b); }
  const body = [1, 1, 0x7f, ...b, ...S, 0x0b];
  return Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, vec(types)), ...sec(3, vec([[0]])), ...sec(13, vec([[0, ...leb(T + 3)]])), ...sec(7, vec([[1, 102, 0, 0]])), ...sec(10, vec([[...leb(body.length), ...body]]))]);
};
for (const kind of ['block', 'loop', 'if', 'two', 'try', 'table']) for (const [n, padding] of [[40, 0], [2500, 0], [2500, 70]]) {
  try {
    const { f } = new WebAssembly.Instance(new WebAssembly.Module(make(kind, n, padding))).exports; let h = 0;
    for (let i = 0; i < 40; i++) h = Math.imul(h ^ f(i * 1234567, i - 9), 0x01000193) + 7 | 0;
    print(kind, n, padding, h >>> 0);
  } catch (e) { print(kind, n, padding, e.name, e.message.slice(0, 160)); }
}
