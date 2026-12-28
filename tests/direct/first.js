d8.file.execute('test/mjsunit/wasm/wasm-module-builder.js');
const b = new WasmModuleBuilder();
b.addMemory(1, 4); b.exportMemoryAs('mem');
const imp = b.addImport('m', 'f', kSig_i_ii);
const g = b.addGlobal(kWasmI32, true, false, wasmI32Const(5)).exportAs('g');
const sum = b.addFunction('sum', kSig_i_i).addLocals(kWasmI32, 1).addBody([
  kExprLoop, kWasmVoid,
  kExprLocalGet, 1, kExprLocalGet, 0, kExprI32LoadMem, 2, 0, kExprI32Add, kExprLocalSet, 1,
  kExprLocalGet, 0, kExprI32Const, 4, kExprI32Sub, kExprLocalTee, 0, kExprBrIf, 0, kExprEnd,
  kExprLocalGet, 1]).exportFunc();
b.addFunction('load', kSig_i_i).addBody([kExprLocalGet, 0, kExprI32LoadMem, 2, 0]).exportFunc();
b.addFunction('store', kSig_v_ii).addBody([kExprLocalGet, 0, kExprLocalGet, 1, kExprI32StoreMem, 2, 0]).exportFunc();
const fib = b.addFunction('fib', kSig_i_i); fib.addBody([
  kExprLocalGet, 0, kExprI32Const, 2, kExprI32LtS, kExprIf, kWasmI32, kExprLocalGet, 0, kExprElse,
  kExprLocalGet, 0, kExprI32Const, 1, kExprI32Sub, kExprCallFunction, fib.index,
  kExprLocalGet, 0, kExprI32Const, 2, kExprI32Sub, kExprCallFunction, fib.index, kExprI32Add, kExprEnd]).exportFunc();
b.addFunction('callimp', kSig_i_ii).addBody([kExprLocalGet, 0, kExprLocalGet, 1, kExprCallFunction, imp, kExprI32Const, 1, kExprI32Add]).exportFunc();
b.addFunction('glob', kSig_i_i).addBody([kExprGlobalGet, g.index, kExprLocalGet, 0, kExprI32Add, kExprGlobalSet, g.index, kExprGlobalGet, g.index]).exportFunc();
b.addFunction('div', kSig_i_ii).addBody([kExprLocalGet, 0, kExprLocalGet, 1, kExprI32DivS]).exportFunc();
b.addFunction('trunc', makeSig([kWasmF64],[kWasmI32])).addBody([kExprLocalGet, 0, kExprI32SConvertF64]).exportFunc();
b.addFunction('grow', kSig_i_i).addBody([kExprLocalGet, 0, kExprMemoryGrow, 0]).exportFunc();
b.addFunction('size', kSig_i_v).addBody([kExprMemorySize, 0]).exportFunc();
const add64 = b.addFunction('add64', makeSig([kWasmI64, kWasmF32, kWasmF64, kWasmI64, kWasmI32, kWasmI32, kWasmI32], [kWasmI64, kWasmF32, kWasmF64, kWasmI32, kWasmI64])).addBody([
  kExprLocalGet, 0, kExprLocalGet, 3, kExprI64Add, kExprLocalGet, 1, kExprLocalGet, 2, kExprLocalGet, 6, kExprLocalGet, 0]).exportFunc();
const ty = b.addType(kSig_i_ii);
const plus = b.addFunction('plus', ty).addBody([kExprLocalGet, 0, kExprLocalGet, 1, kExprI32Add]);
b.appendToTable([plus.index, imp, fib.index]);
b.addFunction('ind', kSig_i_iii).addBody([kExprLocalGet, 0, kExprLocalGet, 1, kExprLocalGet, 2, kExprCallIndirect, ty, kTableZero]).exportFunc();
b.addFunction('un', kSig_v_v).addBody([kExprUnreachable]).exportFunc();
const deep = b.addFunction('deep', kSig_i_i); deep.addBody([kExprLocalGet, 0, kExprI32Const, 1, kExprI32Add, kExprCallFunction, deep.index]).exportFunc();
const wasmbytes = b.toBuffer();
let depth = 0, inst;
inst = new WebAssembly.Instance(new WebAssembly.Module(wasmbytes), {m: {f(a, b) { if (a == 99) throw new Error('js'); if (a == 7) { gc(); return inst.exports.sum(4 * b); } if (a==8) return new Error().stack.split('\n').length; return a * b; }}});
const e = inst.exports;
const tr = f => { try { return f(); } catch (x) { return x.constructor.name + ': ' + x.message + ' | ' + (x.stack.split('\n').slice(1, 5).map(s => s.trim()).join(' ; ')); } };
for (let i = 0; i < 100; i++) e.store(4 * i, i);
print('sum', e.sum(396), 'load', e.load(40), 'fib', e.fib(20), 'imp', e.callimp(6, 7), 'nested', e.callimp(7, 99), 'stack', e.callimp(8, 1));
print(tr(() => e.callimp(99, 1)));
print('glob', e.glob(3), e.glob(4), e.g.value);
print('div', e.div(7, -2), tr(() => e.div(1, 0)), tr(() => e.div(-2147483648, -1)));
print('trunc', e.trunc(-3.9), tr(() => e.trunc(1e10)), tr(() => e.trunc(NaN)));
print(tr(() => e.load(65533)), e.load(65532), e.grow(1), e.size(), e.load(65533), e.grow(100), new Uint32Array(e.mem.buffer).length);
print('multi', String(e.add64(1n, 1.5, 2.5, 0x100000000n, 5, 6, 7)));
print('ind', e.ind(3, 4, 0), e.ind(3, 4, 1), tr(() => e.ind(1, 1, 2)), tr(() => e.ind(1, 1, 3)), e.ind(7, 99, 1));
print(tr(() => e.un()));
print(tr(() => e.deep(0)).slice(0, 80));
print(tr(() => e.deep(0)).slice(0, 80), e.fib(10));
