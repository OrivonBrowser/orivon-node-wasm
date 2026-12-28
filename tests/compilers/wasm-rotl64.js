// A WebAssembly function with i64.rotl and i64.rotr that V8 compiles itself, made anew by its optimizing compiler.
const op = code => new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(
  [0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 126, 126, 1, 126, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 9, 1, 7, 0, 32, 0, 32, 1, code, 11]))).exports.f;
const left = op(0x89), right = op(0x8a);
let x = 0x0123456789abcdefn, wrong = 0;
for (let i = 0; i < 300000; i++) {
  const by = BigInt(i & 127), r = left(x, by), word = BigInt.asUintN(64, x), n = by & 63n;
  if (BigInt.asUintN(64, r) !== BigInt.asUintN(64, word << n | word >> (64n - n))) wrong++;
  if (right(r, by) !== x) wrong++;
  x = r ^ 0x9e3779b97f4a7c15n; x = BigInt.asIntN(64, x);
}
(globalThis.print || console.log)(wrong, String(x));
