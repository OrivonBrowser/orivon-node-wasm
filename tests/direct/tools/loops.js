d8.file.execute('test/mjsunit/wasm/wasm-module-builder.js');
const b = new WasmModuleBuilder(); b.addMemory(100, 200);
const fib = b.addFunction('fib', kSig_i_i); fib.addBody([
  kExprLocalGet, 0, kExprI32Const, 2, kExprI32LtS, kExprIf, kWasmI32, kExprLocalGet, 0, kExprElse,
  kExprLocalGet, 0, kExprI32Const, 1, kExprI32Sub, kExprCallFunction, fib.index,
  kExprLocalGet, 0, kExprI32Const, 2, kExprI32Sub, kExprCallFunction, fib.index, kExprI32Add, kExprEnd]).exportFunc();
b.addFunction('sum', kSig_i_i).addLocals(kWasmI32, 1).addBody([
  kExprLoop, kWasmVoid,
  kExprLocalGet, 1, kExprLocalGet, 0, kExprI32LoadMem, 2, 0, kExprI32Add, kExprLocalSet, 1,
  kExprLocalGet, 0, kExprI32Const, 4, kExprI32Sub, kExprLocalTee, 0, kExprBrIf, 0, kExprEnd,
  kExprLocalGet, 1]).exportFunc();
// matrix product, f64, n x n: a at 0, b at n*n*8, c at 2*n*n*8 ; locals n, i, j, k, s
b.addFunction('mat', kSig_v_i).addLocals(kWasmI32, 3).addLocals(kWasmF64, 1).addBody([
 kExprLoop, kWasmVoid, kExprI32Const, 0, kExprLocalSet, 2,
  kExprLoop, kWasmVoid, kExprI32Const, 0, kExprLocalSet, 3, ...wasmF64Const(0), kExprLocalSet, 4,
   kExprLoop, kWasmVoid,
    kExprLocalGet, 4,
    kExprLocalGet, 1, kExprLocalGet, 0, kExprI32Mul, kExprLocalGet, 3, kExprI32Add, kExprI32Const, 3, kExprI32Shl, kExprF64LoadMem, 3, 0,
    kExprLocalGet, 3, kExprLocalGet, 0, kExprI32Mul, kExprLocalGet, 2, kExprI32Add, kExprI32Const, 3, kExprI32Shl, kExprF64LoadMem, 3, ...wasmUnsignedLeb(2000000),
    kExprF64Mul, kExprF64Add, kExprLocalSet, 4,
    kExprLocalGet, 3, kExprI32Const, 1, kExprI32Add, kExprLocalTee, 3, kExprLocalGet, 0, kExprI32LtS, kExprBrIf, 0, kExprEnd,
   kExprLocalGet, 1, kExprLocalGet, 0, kExprI32Mul, kExprLocalGet, 2, kExprI32Add, kExprI32Const, 3, kExprI32Shl, kExprLocalGet, 4, kExprF64StoreMem, 3, ...wasmUnsignedLeb(4000000),
   kExprLocalGet, 2, kExprI32Const, 1, kExprI32Add, kExprLocalTee, 2, kExprLocalGet, 0, kExprI32LtS, kExprBrIf, 0, kExprEnd,
  kExprLocalGet, 1, kExprI32Const, 1, kExprI32Add, kExprLocalTee, 1, kExprLocalGet, 0, kExprI32LtS, kExprBrIf, 0, kExprEnd]).exportFunc();
const ty = b.addType(kSig_i_i);
const inc = b.addFunction('inc', ty).addBody([kExprLocalGet, 0, kExprI32Const, 1, kExprI32Add]);
b.appendToTable([inc.index]);
b.addFunction('ind', kSig_i_i).addLocals(kWasmI32, 1).addBody([
  kExprLoop, kWasmVoid, kExprLocalGet, 1, kExprI32Const, 0, kExprCallIndirect, ty, kTableZero, kExprLocalTee, 1, kExprLocalGet, 0, kExprI32LtS, kExprBrIf, 0, kExprEnd, kExprLocalGet, 1]).exportFunc();
b.addFunction('dir', kSig_i_i).addLocals(kWasmI32, 1).addBody([
  kExprLoop, kWasmVoid, kExprLocalGet, 1, kExprCallFunction, inc.index, kExprLocalTee, 1, kExprLocalGet, 0, kExprI32LtS, kExprBrIf, 0, kExprEnd, kExprLocalGet, 1]).exportFunc();
const e = b.instantiate().exports;
const time = (n, f) => { let t = []; for (let i = 0; i < 12; i++) { const s = performance.now(); f(); t.push(performance.now() - s); } print(n.padEnd(12), 'first', t[0].toFixed(1), 'best', Math.min(...t).toFixed(2)); };
time('fib30', () => e.fib(30)); time('sum 1.6M x5', () => { for (let i = 0; i < 5; i++) e.sum(6400000); }); time('mat 300', () => e.mat(300));
time('indirect 5M', () => e.ind(5e6)); time('direct 20M', () => e.dir(2e7)); time('js->wasm 1M', () => { for (let i = 0; i < 1e6; i++) e.fib(1); });
