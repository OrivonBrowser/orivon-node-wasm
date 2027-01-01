// Tiers: default
// Limit: 60
// 2000 instances that a program keeps, of one module of 4 MB, beside an ordinary heap. The module's bytes are there once: nothing asks for a collection at each instance, which makes minutes of seconds.
const heap = []; for (let i = 0; i < 1500000; i++) heap.push({ i, s: [i] });
const size = 4 << 20, leb = (n) => { const out = []; do { const b = n & 127; n >>>= 7; out.push(n ? b | 128 : b); } while (n); return out; };
const head = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 0x60, 0, 1, 0x7f, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 6, 1, 4, 0, 0x41, 7, 11, 0, ...leb(size + 2), 1, 120];
const bytes = new Uint8Array(head.length + size); bytes.set(head);
const m = new WebAssembly.Module(bytes), keep = [];
for (let i = 0; i < 2000; i++) keep.push(new WebAssembly.Instance(m).exports.f);
print(keep.length, heap.length, keep.reduce((a, f) => a + f(), 0));
