// WebAssembly with many locals that calls itself without end, cold and once hot.
// Tiers: default,liftoff,wasmturbo,wasmtier,direct,nodirect,nodirectturbo
const u = (n) => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>= 7; } while (n); return o; }, sec = (id, b) => [id, ...u(b.length), ...b];
const make = (L) => { const c = [1, ...u(L), 0x7f]; for (let i = 0; i < L; i++) c.push(0x20, 0, 0x41, i & 63, 0x6a, 0x21, ...u(i + 1));
  c.push(0x20, 0, 0x04, 0x7f, 0x20, 0, 0x41, 1, 0x6b, 0x10, 0, 0x05, 0x41, 0, 0x0b); for (let i = 0; i < L; i++) c.push(0x20, ...u(i + 1), 0x6a); c.push(0x0b);
  return new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [1, 0x60, 1, 0x7f, 1, 0x7f]), ...sec(3, [1, 0]), ...sec(7, [1, 1, 102, 0, 0]), ...sec(10, [1, ...u(c.length), ...c])]))).exports.f; };
for (const L of [1, 8, 24, 28, 32, 100, 500]) for (const warm of [0, 20000]) { const f = make(L); for (let i = 0; i < warm; i++) f(20); const said = []; for (let i = 0; i < 3; i++) { try { f(2000000); said.push('returned'); } catch (e) { said.push(e.name); } } print(L, warm, f(20), said.join()); }
