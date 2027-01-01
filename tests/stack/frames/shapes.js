const warm = Number(arguments[0] ?? 0), only = new RegExp(arguments[1] ?? '.');
const u = (n) => wasmUnsignedLeb(n), i32c = (n) => wasmI32Const(n), S = (op) => op > 127 ? [kSimdPrefix, op & 127 | 128, 1] : [kSimdPrefix, op];
const splat = [kSimdPrefix, 0x11], x4add = S(0xae), vxor = S(0x51), lane0 = [kSimdPrefix, 0x1b, 0];
const T = {
  i32: [kWasmI32, (i) => [kExprLocalGet, 0, ...i32c(i * 7 + 3), kExprI32Add], [kExprI32Xor], []],
  i64: [kWasmI64, (i) => [kExprLocalGet, 0, kExprI64SConvertI32, ...wasmI64Const(i * 7 + 3), kExprI64Add], [kExprI64Xor], [kExprI32ConvertI64]],
  f64: [kWasmF64, (i) => [kExprLocalGet, 0, kExprF64SConvertI32, ...wasmF64Const(i + 0.5), kExprF64Add], [kExprF64Add], [kExprI32SConvertF64]],
  s128: [kWasmS128, (i) => [kExprLocalGet, 0, ...splat, ...i32c(i), ...splat, ...x4add], vxor, lane0],
};
const REC = [kExprLocalGet, 0, kExprIf, kWasmI32, kExprLocalGet, 0, kExprI32Const, 1, kExprI32Sub, kExprCallFunction, 0, kExprElse, kExprI32Const, 0, kExprEnd];
const sum = (t, n, get) => { const [, val, mix, end] = T[t], c = []; for (let i = 0; i < n; i++) { c.push(...(get ? get(i) : val(i))); if (i) c.push(...mix); } c.push(...end); return c; };
const shapes = {
  live(t, n) { const c = [];
    for (let i = 0; i < n; i++) c.push(...T[t][1](i), kExprLocalSet, ...u(i + 1));
    c.push(...REC, kExprLocalSet, ...u(n + 1), ...sum(t, n, (i) => [kExprLocalGet, ...u(i + 1)]), kExprLocalGet, ...u(n + 1), kExprI32Add);
    return [kSig_i_i, [[T[t][0], n], [kWasmI32, 1]], c]; },
  common(t, n) { return [kSig_i_i, [], [...sum(t, n), ...REC, kExprI32Add, ...sum(t, n, (i) => T[t][1](n - 1 - i)), kExprI32Add]]; },
  derived(t, n) { const at = (i) => [...T[t][1](i), ...T[t][1](i + 1), ...T[t][2]];
    return [kSig_i_i, [], [...sum(t, n, at), ...REC, kExprI32Add, ...sum(t, n, (i) => at(n - 1 - i)), kExprI32Add]]; },
  shadow(t, n) { const c = [kExprLocalGet, 0, kExprI32Const, 7, kExprI32And, kExprLocalSet, 1], at = (i) => [kExprLocalGet, 1, ...i32c(1024 + i * 4), kExprI32Add];
    for (let i = 0; i < n; i++) c.push(...at(i), kExprLocalGet, 0, kExprI32StoreMem, 2, 0);
    c.push(...REC); for (let i = 0; i < n; i++) c.push(...at(i), kExprI32LoadMem, 2, 0, kExprI32Add);
    return [kSig_i_i, [[kWasmI32, 1]], c]; },
  calls(t, n) { const c = [...sum(t, n), ...REC, kExprI32Add];
    for (let k = 0; k < 8; k++) c.push(kExprLocalGet, 0, kExprCallFunction, 1, kExprI32Add, ...sum(t, n, (i) => T[t][1]((i * (2 * k + 3)) % n)), kExprI32Add);
    return [kSig_i_i, [], c]; },
  args(t, n) { const c = [kExprLocalGet, 0, kExprIf, kWasmI32, kExprLocalGet, 0, kExprI32Const, 1, kExprI32Sub];
    for (let i = 0; i < n; i++) c.push(...T[t][1](i));
    c.push(kExprCallFunction, 0, kExprElse, kExprI32Const, 0, kExprEnd, ...sum(t, n, (i) => [kExprLocalGet, ...u(i + 1)]), kExprI32Add);
    return [makeSig([kWasmI32, ...Array(n).fill(T[t][0])], [kWasmI32]), [], c]; },
  operands(t, n) { const c = []; for (let i = 0; i < n; i++) c.push(...T[t][1](i));
    c.push(...REC, kExprLocalSet, 1); for (let i = 1; i < n; i++) c.push(...T[t][2]);
    c.push(...T[t][3], kExprLocalGet, 1, kExprI32Add); return [kSig_i_i, [[kWasmI32, 1]], c]; },
  joins(t, n) { const c = [];
    for (let i = 0; i < n * 4; i++) c.push(kExprLocalGet, 0, ...i32c(i), kExprI32And, kExprIf, kWasmVoid, kExprLocalGet, i % 8 + 1, ...i32c(i), kExprI32Xor, kExprLocalSet, i % 8 + 1, kExprEnd);
    c.push(...REC); for (let i = 0; i < 8; i++) c.push(kExprLocalGet, i + 1, kExprI32Add);
    return [kSig_i_i, [[kWasmI32, 8]], c]; },
};
const TY = { shadow: ['i32'], joins: ['i32'] }, one = { i32: [kExprI32Const, 1], i64: [kExprI64Const, 1], f64: wasmF64Const(1), s128: [kExprI32Const, 1, ...splat] };
for (const s in shapes) for (const t of TY[s] ?? ['i32', 'i64', 'f64', 's128']) for (const n of [4, 28, 100, 400, 1000, 4000]) {
  const name = `${s} ${t} ${n}`; if (!only.test(name) || (s == 'calls' || s == 'args') && n >= 1000) continue;
  const b = new WasmModuleBuilder(); b.addMemory(1, 1); const [sig, locals, code] = shapes[s](t, n);
  const f0 = b.addFunction('f', sig); for (const [ty, k] of locals) f0.addLocals(ty, k); f0.addBody(code); if (sig == kSig_i_i) f0.exportFunc();
  b.addFunction('leaf', kSig_i_i).addBody([kExprLocalGet, 0]);
  if (sig != kSig_i_i) b.addFunction('g', kSig_i_i).addBody([kExprLocalGet, 0, ...Array(n).fill(one[t]).flat(), kExprCallFunction, 0]).exportAs('f');
  let f; try { f = b.instantiate().exports.f; } catch (e) { print(name, String(e).slice(0, 200)); continue; }
  for (let i = 0; i < warm; i++) f(20);
  if (warm < 0) { f(2); continue; }
  let lo = 0, hi = 1 << 20, how = 'caught';
  while (lo < hi) { const m = (lo + hi + 1) >> 1; try { f(m); lo = m; } catch (e) { hi = m - 1; how = e.name; } }
  print(name, how, lo);
}
