// d8 --expose-gc --wasm-wasmfx cont-key.js -- <wasm-module-builder.js> [n]: a continuation that waits is all that holds the key of a WeakMap, and a chain of entries
// makes V8 mark WeakMaps by its linear algorithm. Its value has to be there when the continuation goes on.
d8.file.execute(arguments[0]); const N = Number(arguments[1] || 50), LINEAR = arguments[2] !== 'short';
const b = new WasmModuleBuilder(), rr = b.addType(kSig_r_r), rv = b.addType(kSig_r_v), crr = b.addCont(rr), crv = b.addCont(rv), tag = b.addTag(kSig_v_v);
const t = b.addTable(wasmRefNullType(crv), N, N).index;
const hold = b.addFunction('hold', rr).addBody([kExprSuspend, tag, kExprLocalGet, 0]).exportFunc();
b.addFunction('start', makeSig([kWasmI32, kWasmExternRef], [])).addLocals(wasmRefNullType(crv), 1).addBody([
  kExprBlock, kWasmRef, crv, kExprLocalGet, 1, kExprRefFunc, hold.index, kExprContNew, crr, kExprResume, crr, 1, kOnSuspend, tag, 0, kExprUnreachable, kExprEnd,
  kExprLocalSet, 2, kExprLocalGet, 0, kExprLocalGet, 2, kExprTableSet, t]).exportFunc();
b.addFunction('finish', makeSig([kWasmI32], [kWasmExternRef])).addBody([kExprLocalGet, 0, kExprTableGet, t, kExprResume, crv, 0]).exportFunc();
const { start, finish } = b.instantiate().exports;
const chain = new WeakMap(), values = new WeakMap(), first = {}; let bad = 0, len = 0, junk;
if (LINEAR) { const all = [first]; for (let i = 1; i < 3000; i++) all.push({ i }); for (let i = all.length - 2; i >= 0; i--) chain.set(all[i], all[i + 1]); }
(function () { for (let i = 0; i < N; i++) { const key = { i }; values.set(key, { i, list: Array.from({ length: 20 }, (_, j) => ({ j: i + j })) }); start(i, key); } })();
for (let r = 0; r < 4; r++) { gc(); for (let i = 0; i < 20; i++) junk = Array.from({ length: 20000 }, (_, k) => ({ k, r })); }
for (let i = 0; i < N; i++) { const key = finish(i), v = values.get(key); if (key.i !== i || !v || v.i !== i || v.list.some((x, j) => x.j !== i + j)) bad++; }
for (let k = first; k; k = chain.get(k)) len++;
print('bad', bad, 'of', N, 'chain', len);
