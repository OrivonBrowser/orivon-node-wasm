// Flags: --allow-natives-syntax
// An optimised WebAssembly function with a large frame that recurses without end throws, and writes nothing below the stack.
// f(i32 d) -> f64: sets N locals from the global, calls f(d - 1) unless d is 0, and returns the sum of its result and the locals.
const u = n => { const o = []; do { o.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return o; };
const sec = (id, b) => [id, ...u(b.length), ...b], N = 12000;
const body = [1, ...u(N), 0x7c];
for (let i = 1; i <= N; i++) body.push(0x23, 0, 0x44, 0, 0, 0, 0, 0, 0, 0xf0, 0x3f, 0xa0, 0x24, 0, 0x23, 0, 0x21, ...u(i)); // g += 1; local i = g
body.push(0x20, 0, 0x45, 0x04, 0x7c, 0x44, 0, 0, 0, 0, 0, 0, 0, 0, 0x05, 0x20, 0, 0x41, 1, 0x6b, 0x10, 0, 0x0b);
for (let i = 1; i <= N; i++) body.push(0x20, ...u(i), 0xa0);
body.push(0x0b);
const wasm = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [1, 0x60, 1, 0x7f, 1, 0x7c]), ...sec(3, [1, 0]), ...sec(6, [1, 0x7c, 1, 0x44, 0, 0, 0, 0, 0, 0, 0, 0, 0x0b]), ...sec(7, [1, 1, 102, 0, 0]), ...sec(10, [1, ...u(body.length), ...body])]);
const mod = new WebAssembly.Module(wasm), fresh = () => new WebAssembly.Instance(mod).exports.f, f = fresh(); // g starts at 0 in each.
const says = g => { try { return g(); } catch (e) { return e.constructor.name; } };
print(says(() => fresh()(0)), says(() => fresh()(2)), says(() => fresh()(-1)));
%WasmTierUpFunction(f);
print(says(() => fresh()(0)), says(() => fresh()(2)), says(() => fresh()(-1)), says(() => fresh()(-1)), says(() => fresh()(3)));
