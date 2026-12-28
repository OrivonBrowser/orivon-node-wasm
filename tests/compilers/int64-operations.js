// Flags: --allow-natives-syntax --no-wasm-direct
// Each operation on numbers of 64 bits that WebAssembly has, once from the first compiler and once from the optimizing one, which takes them apart into halves.
const name = s => [s.length, ...[...s].map(c => c.charCodeAt(0))];
const section = (id, ...items) => { const body = [items.length, ...items.flat()]; return [id, body.length, ...body]; };
const make = (op, params, result) => new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, [0x60, params, ...Array(params).fill(0x7e), 1, result]), ...section(3, [0]), ...section(7, [...name('f'), 0, 0]),
  ...section(10, (() => { const code = [0, ...Array.from({ length: params }, (_, i) => [0x20, i]).flat(), op, 0x0b]; return [code.length, ...code]; })())]));
const values = [0n, 1n, -1n, 63n, 64n, 65n, 31n, 32n, 33n, 0x8000000000000000n, 0x7fffffffffffffffn, 0xffffffffn, 0x100000000n, 0x0123456789abcdefn, -0x0123456789abcdefn, 0x80000000n];
const all = f => { const out = []; for (const a of values) for (const b of f.length === 1 ? [0n] : values) { let r; try { r = f(a, b); } catch (e) { r = e.message; } out.push(typeof r === 'bigint' ? BigInt.asUintN(64, r).toString(16) : r); } return out.join(); };
for (const [params, result, ops] of [[1, 0x7f, [0x50]], [2, 0x7f, [0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a]], [1, 0x7e, [0x79, 0x7a, 0x7b, 0xc2, 0xc3, 0xc4]], [2, 0x7e, [0x7c, 0x7d, 0x7e, 0x7f, 0x80, 0x81, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a]]])
  for (const op of ops) { const { f } = new WebAssembly.Instance(make(op, params, result)).exports; const first = all(f); %WasmTierUpFunction(f); const second = all(f); let sum = 0; for (const c of first) sum = Math.imul(sum, 31) + c.charCodeAt(0) | 0; print(op.toString(16), sum, first === second, first.slice(0, 60)); }
