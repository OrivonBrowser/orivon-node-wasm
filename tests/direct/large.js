// Functions with more places where control flow joins than the engine takes in one function: they go to it in parts, with their operands, locals and traps as they were.
d8.file.execute('test/mjsunit/wasm/wasm-module-builder.js');

const b = new WasmModuleBuilder();
b.addMemory(1, 4);
b.addExport('grow', b.addFunction('grow', kSig_i_i).addBody([kExprLocalGet, 0, kExprMemoryGrow, 0]).index);
b.addGlobal(kWasmI64, true, false, wasmI64Const(3)).exportAs('g');
const leaf = b.addFunction('leaf', kSig_i_ii).addBody([kExprLocalGet, 0, kExprLocalGet, 1, kExprI32Xor]);

// `n` conditions; what each does depends on the last: stores, loads, calls, a loop, a division that may trap, an early return. With `under`, two operands lie below all of them.
function large(name, n, under) {
  const body = under ? [kExprLocalGet, 0, kExprI64Const, 5] : [];
  for (let i = 0; i < n; i++) {
    body.push(kExprLocalGet, 2, ...wasmI32Const(1 << (i % 13)), kExprI32And, kExprIf, kWasmVoid);
    switch (i % 7) {
      case 0: body.push(kExprLocalGet, 2, ...wasmI32Const(i * 7 + 1), kExprI32Add, kExprLocalSet, 2); break;
      case 1: body.push(...wasmI32Const(i % 500 * 4), kExprLocalGet, 2, kExprI32StoreMem, 2, 0); break;
      case 2: body.push(kExprLocalGet, 2, ...wasmI32Const(i % 500 * 4), kExprI32LoadMem, 2, 0, kExprCallFunction, leaf.index, kExprLocalSet, 2); break;
      case 3: body.push(kExprLocalGet, 3, kExprF64Const, 0, 0, 0, 0, 0, 0, 0xf8, 0x3f, kExprF64Mul, kExprLocalSet, 3); break;
      case 4: body.push(kExprLocalGet, 0, kExprI32Const, i & 63, kExprI32Eq, kExprBrIf, 0, kExprGlobalGet, 0, kExprI64Const, 9, kExprI64Mul, kExprGlobalSet, 0); break;
      case 5: body.push(kExprI32Const, 3, kExprLocalSet, 4, kExprLoop, kWasmVoid, kExprLocalGet, 2, kExprI32Const, 1, kExprI32Rol, kExprLocalSet, 2, kExprLocalGet, 4, kExprI32Const, 1, kExprI32Sub, kExprLocalTee, 4, kExprBrIf, 0, kExprEnd); break;
      case 6: body.push(kExprLocalGet, 2, kExprLocalGet, 1, ...wasmI32Const(i), kExprI32Sub, kExprI32DivU, kExprLocalGet, 2, kExprI32Add, kExprLocalSet, 2); break;
    }
    body.push(kExprEnd);
    if (i % 900 === 899) body.push(kExprLocalGet, 2, ...wasmI32Const(0x2a5), kExprI32Eq, kExprIf, kWasmVoid, kExprI32Const, 77, kExprReturn, kExprEnd);
  }
  if (under) body.push(kExprI32ConvertI64, kExprI32Add, kExprLocalGet, 2, kExprI32Xor);
  else body.push(kExprLocalGet, 2);
  body.push(kExprLocalGet, 3, kExprI32SConvertF64, kExprI32Add);
  return b.addFunction(name, kSig_i_iii).addLocals(kWasmF64, 1).addLocals(kWasmI32, 1)
      .addBody([kExprF64Const, 0, 0, 0, 0, 0, 0, 0xf0, 0x3f, kExprLocalSet, 3, ...body]).exportFunc();
}
large('flat', 5000, false);
large('under', 5000, true);
const { exports } = b.instantiate();
for (const f of ['flat', 'under']) {
  for (const args of [[1, -1, 1], [2, -5, 0x1fff], [3, -9, 12345], [4, 4998, -1], [5, 6, 0x1fff], [63, -7, 0x2a5], [0, 0, 0]]) {
    let result;
    try { result = exports[f](...args); } catch (e) { result = e.name + ': ' + e.message + ' ' + (/wasm-function\[\d+\]:0x[0-9a-f]+/.exec(e.stack) || [''])[0]; }
    print(f, args.join(), result, exports.g.value, exports.g.value = 3n);
  }
  print('grow', exports.grow(1));
}
