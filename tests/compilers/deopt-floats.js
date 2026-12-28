// Flags: --allow-natives-syntax
// An optimised WebAssembly function whose speculated call_ref fails goes on in Liftoff: each float it held must still be there.
// main(i32 a, f32, f64, i64, f32, f64, ref f) = f(a, a) + the others.
const bytes = 'AGFzbQEAAAABEwJgAn9/AX9gB399fH59fGQAAXwDBAMAAAEHFAMDYWRkAAADbXVsAAEEbWFpbgACCi8DBwAgACABagsHACAAIAFsCx0AIAAgACAGFAC3IAG7oCACoCADuaAgBLugIAWgCwAYBG5hbWUBEQMAA2FkZAEDbXVsAgRtYWlu';
const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', raw = [];
for (let i = 0, acc = 0, n = 0; i < bytes.length; i++) { acc = (acc << 6 | abc.indexOf(bytes[i])) & 0xffffff; n += 6; if (n >= 8) { n -= 8; raw.push(acc >> n & 255); } }
const e = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(raw))).exports;
for (let i = 0; i < 30; i++) e.main(i, 1.5, 2.25, 3n, 4.5, 5.125, e.add);
%WasmTierUpFunction(e.main);
print(e.main(7, 1.5, 2.25, 3n, 4.5, 5.125, e.add), e.main(7, 1.5, 2.25, 3n, 4.5, 5.125, e.mul), e.main(9, -1.5, 1e100, -3n, 0.1, 5.125, e.mul), e.main(9, NaN, 1, 1n, 1, 1, e.add));
