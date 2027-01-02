// Tail calls round three functions, one with a reference: a million rounds take no stack.
// Tiers: default,liftoff,wasmturbo,direct,nodirect
const fn = (b) => [b.length + 1, 0, ...b], next = (to, ref) => fn([0x20, 0, 0x45, 4, 0x40, 0x41, 1, 0x0f, 0x0b, 0x20, 0, 0x41, 1, 0x6b, ...(ref ? [0xd0, 0x6f] : []), 0x12, to, 0x0b]), sec = (id, b) => [id, b.length, ...b];
const f = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [2, 0x60, 1, 0x7f, 1, 0x7f, 0x60, 2, 0x7f, 0x6f, 1, 0x7f]), ...sec(3, [3, 0, 0, 1]), ...sec(7, [1, 1, 102, 0, 0]), ...sec(10, [3, ...next(1), ...next(2, true), ...next(0)])]))).exports.f;
for (const n of [1, 2, 3, 100000, 1000000]) { try { print(n, f(n)); } catch (e) { print(n, String(e)); } }
