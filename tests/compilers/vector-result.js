// Flags: --no-liftoff --no-wasm-lazy-compilation --no-wasm-inlining
// WebAssembly, the optimizing compiler: a function whose one result is a vector gives it back on the stack, and the caller keeps room for it there,
// apart from what it holds itself across the call. The functions, as tests/fuzz/wasm-asm.js writes them:
//   f0() = the vector 1, 2, 3, 4; f1(a, b) = a * 10 + (b + lane 3 of f0()); f2(v) = v + f0(); f3(a, b) = b - lane 2 of f2(a, a, a, a); f4(a, b) = a, then f0(), then + b
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 25, 5, 96, 0, 1, 123, 96, 2, 127, 127, 1, 127, 96, 1, 123, 1, 123, 96, 2, 127, 127, 1, 124, 96, 0, 0, 3, 6, 5, 0, 1, 
  2, 1, 3, 4, 4, 1, 112, 0, 6, 5, 4, 1, 1, 1, 3, 13, 3, 1, 0, 4, 6, 22, 1, 123, 1, 253, 12, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 
  0, 0, 0, 11, 7, 35, 6, 6, 109, 101, 109, 111, 114, 121, 2, 0, 2, 102, 48, 0, 0, 2, 102, 49, 0, 1, 2, 102, 50, 0, 2, 2, 102, 51, 0, 3, 2, 102, 52, 0, 
  4, 9, 11, 1, 0, 65, 0, 11, 5, 0, 1, 2, 3, 4, 10, 116, 5, 26, 3, 1, 125, 1, 124, 1, 123, 253, 12, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4, 
  0, 0, 0, 11, 22, 3, 1, 125, 1, 124, 1, 123, 32, 0, 65, 10, 108, 32, 1, 16, 0, 253, 27, 3, 106, 106, 11, 15, 3, 1, 125, 1, 124, 1, 123, 32, 0, 16, 0, 253, 
  174, 1, 11, 20, 3, 1, 125, 1, 124, 1, 123, 32, 1, 32, 0, 253, 17, 16, 2, 253, 27, 2, 107, 11, 27, 4, 1, 124, 1, 125, 1, 124, 1, 123, 32, 0, 183, 33, 2, 65, 
  0, 17, 0, 0, 26, 32, 2, 32, 1, 183, 160, 11]);
const x = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
for (const f of ['f1', 'f3', 'f4']) print(f, x[f](100, 20000), x[f](-7, 5), x[f](0, 0));
