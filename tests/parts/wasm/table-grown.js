// Flags: --wasm-max-initial-code-space-reservation=1
// Tiers: wasmtier
// A ring of tail calls through a table that never leaves WebAssembly, while another thread makes its functions' better code and puts it in the table: in memory the program was just given, where the module's own space is used up.
// An engine that compares each load with the memory's size, --wasm-enforce-bounds-checks, tells that thread of the new size only when it enters a function.
const leb = (n) => { const o = []; do { const b = n & 127; n >>>= 7; o.push(n ? b | 128 : b); } while (n); return o; };
const sleb = (n) => { const o = []; for (;;) { const b = n & 127; n >>= 7; if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) { o.push(b); return o; } o.push(b | 128); } };
const sec = (id, c) => [id, ...leb(c.length), ...c], vec = (l) => [...leb(l.length), ...l.flat()];
function ring (K, ops, seed, slow = 35000) {
  const bodies = [];
  for (let k = 0; k < K; k++) {
    const b = [0x20, 0, 0x45, 0x04, 0x40, 0x20, 1, 0x0f, 0x0b, 0x20, 0, 0x41, 1, 0x6b, 0x20, 1, 0x21, 1, 0x1a, 0x20, 1];
    // Code that never runs, so that the function needs room of its own; then a long way with no call and no loop: numbers too small to be computed fast.
    b.push(0x21, 1, 0x20, 0, 0x41, ...sleb(0x7ffffff), 0x46, 0x04, 0x40, 0x20, 1);
    for (let i = 0; i < ops; i++) b.push(0x20, 0, 0x6a, 0x41, ...sleb((k * 7919 + i * 104729 + seed) | 0x100001), 0x73, 0x20, 0, 0x41, ...sleb(3 + i), 0x72, 0x6f);
    b.push(0x21, 1, 0x0b, 0x20, 1, 0xad, 0x42, 0x93, 0xad, 0xf0, 0, 0x7c, 0xbf, 0x21, 2, 0x20, 2);
    for (const [l, c] of [[3, 1.75], [4, 0.5714285714 + k / 1e5]]) b.push(0x44, ...new Uint8Array(new Float64Array([c]).buffer), 0x21, l);
    for (let i = 0; i < slow; i++) b.push(0x20, 3 + (i & 1), 0xa2);
    b.push(0xbd, 0xa7, 0x20, 1, 0x6a, 0x21, 1, 0x20, 0, 0x41, 1, 0x6b, 0x20, 1);
    b.push(0x41, ...sleb((k * 7 + 1) % K), 0x13, 0, 0, 0x0b);
    const body = [1, 3, 0x7c, ...b]; bodies.push([...leb(body.length), ...body]);
  }
  const bytes = [0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, vec([[0x60, 2, 0x7f, 0x7f, 1, 0x7f]])), ...sec(3, vec(bodies.map(() => [0]))), ...sec(4, vec([[0x70, 0, ...leb(K)]])),
    ...sec(7, vec([[1, 102, 0, 0]])), ...sec(9, vec([[0, 0x41, 0, 0x0b, ...vec(bodies.map((_, k) => leb(k)))]])), ...sec(10, vec(bodies))];
  return new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(bytes))).exports.f;
}
const keep = [], A = (globalThis.arguments ?? []).map(Number), [K = 2, ops = 600, steps = 120, rounds = 4] = A;
for (let t = 0; t < rounds; t++) { const f = ring(K, ops, t); keep.push(f); print(t, f(steps, t)); }
