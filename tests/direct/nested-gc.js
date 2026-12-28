d8.file.execute('test/mjsunit/wasm/wasm-module-builder.js');
const b = new WasmModuleBuilder(); b.addMemory(1, 40); b.exportMemoryAs('mem');
const sig7 = makeSig([kWasmI32, kWasmI64, kWasmF64, kWasmI32, kWasmF32, kWasmI32, kWasmI32, kWasmI32, kWasmI32], [kWasmI32]);
const i1 = b.addImport('m', 'a', kSig_i_i), i2 = b.addImport('m', 'b', kSig_i_iii), i3 = b.addImport('m', 'c', sig7);
const ty = b.addType(kSig_i_i);
const f = b.addFunction('f', kSig_i_i); f.addBody([kExprLocalGet, 0, kExprCallFunction, i1, kExprLocalGet, 0, kExprI32Const, 3, kExprI32And, kExprI32LoadMem, 0, 4, kExprI32Add]).exportFunc();
b.addFunction('g', kSig_i_i).addLocals(kWasmI32, 2).addBody([
 kExprLoop, kWasmVoid,
  kExprLocalGet, 1, kExprCallFunction, f.index, kExprLocalGet, 1, kExprLocalGet, 2, kExprCallFunction, i2, kExprLocalGet, 2, kExprI32Add, kExprLocalSet, 2,
  kExprLocalGet, 1, kExprLocalGet, 1, kExprI64SConvertI32, kExprLocalGet, 1, kExprF64SConvertI32, kExprI32Const, 7, kExprLocalGet, 1, kExprF32SConvertI32, kExprI32Const, 1, kExprI32Const, 2, kExprI32Const, 3, kExprLocalGet, 2, kExprCallFunction, i3, kExprLocalSet, 2,
  kExprLocalGet, 2, kExprI32Const, 0, kExprCallIndirect, ty, 0, kExprLocalSet, 2,
  kExprLocalGet, 1, kExprI32Const, 1, kExprI32Add, kExprLocalTee, 1, kExprLocalGet, 0, kExprI32LtS, kExprBrIf, 0, kExprEnd, kExprLocalGet, 2]).exportFunc();
b.addTable(kWasmFuncRef, 3, 3).exportAs('t'); b.addActiveElementSegment(0, wasmI32Const(0), [f.index]);
let e, phase = 0, objs = [{x: 1}, {y: 2, x: 2}, {z: 1, x: 3}], depth = 0;
function poly(o) { return o.x; }
function a(n) { if (phase == 2 && n % 97 == 0) poly({q: n, x: 1}); let s = 0; for (let i = 0; i < 20; i++) s += poly(objs[(n + i) % Math.min(3, phase + 1)]); if (n % 100 == 99) { gc(); } return s & 0xff; }
function bb(p, q, r) { if (depth < 2 && p % 50 == 7) { depth++; try { p += e.g(5); } finally { depth--; } } if (p % 211 == 5) { try { inner(p); } catch (x) { p++; } } return (p + q + r) & 0xffff; }
function inner(p) { if (p & 1) throw new Error('x' + p); return e.f(p); }
function c(p, l, d, s, fl, t, u, v, w) { return (p + Number(l) + d + s + fl + t + u * v + w + (phase > 1 ? 0.5 : 0)) & 0xffff; }
e = b.instantiate({m: {a, b: bb, c}}).exports;
let h = 0; for (phase = 0; phase < 4; phase++) { if (phase == 1) objs[1] = {yy: 2, x: 2.5}; for (let k = 0; k < 6; k++) { h = (h * 31 + e.g(300)) | 0; for (let j = 0; j < 3000; j++) h = (h + e.f(j)) | 0; } if (e.mem.grow) e.mem.grow(1); print(phase, h); }
