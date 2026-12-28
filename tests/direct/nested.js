// A large function all of which lies in blocks and conditions with results, as compilers for WebAssembly and tools that rewrite it leave it: a loop around, arms of thousands of conditions, branches with an operand out of any depth. It goes to the engine in parts all the same.
d8.file.execute('test/mjsunit/wasm/wasm-module-builder.js');

const b = new WasmModuleBuilder();
b.addMemory(1, 1);
const note = b.addImport('m', 'note', kSig_v_i);
const i32 = (x) => wasmI32Const(x), get = (l) => [kExprLocalGet, l], set = (l) => [kExprLocalSet, l];
// Parameters 0 and 1; local 2 is a state that every condition looks at and changes, 3 counts the turns.
const step = (i) => [...get(2), ...i32(1 << (i % 11)), kExprI32And, kExprIf, kWasmVoid,
  ...(i % 3 === 0 ? [...get(2), ...i32(i * 13 + 5), kExprI32Add, ...set(2)]
    : i % 3 === 1 ? [...i32((i % 300) * 4), ...get(2), kExprI32StoreMem, 2, 0]
      : [...get(2), ...i32((i % 300) * 4), kExprI32LoadMem, 2, 0, kExprI32Xor, ...set(2)]),
  ...(i % 5 === 0 ? [kExprElse, ...get(2), ...i32(1), kExprI32Rol, ...set(2)] : []), kExprEnd];
const steps = (from, n) => Array.from({ length: n }, (_, i) => step(from + i)).flat();
// Leaves by an operand, `depth` blocks out, if the state has all bits of `bits`.
const leave = (depth, bits, value) => [...i32(value), ...get(2), ...i32(bits), kExprI32And, ...i32(bits), kExprI32Eq, kExprBrIf, depth, kExprDrop];

b.addFunction('nested', kSig_i_ii).addLocals(kWasmI32, 2).addBody([
  ...get(0), ...set(2),
  kExprBlock, kWasmI32,                                    // The way out.
    kExprLoop, kWasmVoid,
      ...get(3), ...i32(1), kExprI32Add, ...set(3),
      kExprBlock, kWasmI32,                                // What a turn gives.
        ...get(2), ...get(1), kExprI32And, kExprIf, kWasmI32,
          ...steps(0, 1500), ...leave(3, 0x71, 1001), ...leave(1, 0x92, 1002), ...steps(1500, 1500), ...leave(0, 0x44, 1003),
          kExprBlock, kWasmVoid, kExprBlock, kWasmVoid, kExprBlock, kWasmVoid,
            ...get(2), ...i32(3), kExprI32And, kExprBrTable, 2, 0, 1, 2,
          kExprEnd, ...steps(3000, 700), kExprEnd, ...steps(3700, 700), kExprEnd,
          ...steps(4400, 200), ...get(2),
        kExprElse,
          kExprBlock, kWasmI32,
            ...steps(5000, 1200), ...i32(1005), ...get(2), ...i32(3), kExprI32And, kExprBrTable, 2, 0, 1, 2,
          kExprEnd,
          ...set(2), ...steps(6200, 1200), ...get(2), kExprCallFunction, note, ...i32(7),
        kExprEnd,
      kExprEnd,
      ...get(2), kExprI32Xor, ...set(2),
      ...get(3), ...i32(9), kExprI32LtS, kExprBrIf, 0,
    kExprEnd,
    ...get(2),
  kExprEnd,
  ...get(3), ...i32(0x01000000), kExprI32Mul, kExprI32Add]).exportFunc();
let noted = 0;
const { nested } = b.instantiate({ m: { note(x) { noted = Math.imul(noted ^ x, 0x01000193); if ((x & 0xff) === 0x5a) throw new Error('at ' + x); } } }).exports;
for (let i = 0; i < 40; i++) {
  let result;
  try { result = nested(Math.imul(i + 1, 0x9e3779b1), [0, -1, 1, 0x10, 0x8000][i % 5]); } catch (e) { result = e.message + ' ' + /wasm-function\[\d+\]:0x[0-9a-f]+/.exec(e.stack)[0]; }
  print(i, result, noted);
}
