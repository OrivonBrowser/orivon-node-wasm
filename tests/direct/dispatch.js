// A large function that goes from place to place by number, as Go and whatever takes apart control flow that is not nested leave it: a loop, a block for each place, a table at its head. Each call out says from where it came,
// so what goes to the engine in parts has to know every address of the whole.
d8.file.execute('test/mjsunit/wasm/wasm-module-builder.js');

const b = new WasmModuleBuilder();
b.addMemory(1, 1);
const from = b.addImport('m', 'from', kSig_i_i);
const get = (l) => [kExprLocalGet, l], set = (l) => [kExprLocalSet, l], i32 = (x) => wasmI32Const(x);
const u32 = (x) => wasmUnsignedLeb(x);
const [ARG, PLACE, X, TURNS] = [0, 1, 2, 3], N = 420;
const call = (i) => [...get(X), ...i32(i), kExprI32Add, kExprCallFunction, from, ...get(X), kExprI32Xor, ...set(X)];
// Ten conditions a place, some with a call, a store or a load.
const condition = (i, k) => [...get(X), ...i32(1 << ((i + k) % 12)), kExprI32And, kExprIf, kWasmVoid,
  ...(k === 3 && i % 5 === 0 ? call(i)
    : k === 5 ? [...i32((i % 200) * 4), ...get(X), kExprI32StoreMem, 2, 0]
      : k === 6 ? [...get(X), ...i32((i % 200) * 4), kExprI32LoadMem, 2, 0, kExprI32Xor, ...set(X)]
        : [...get(X), ...i32(i * 31 + k), kExprI32Add, ...set(X)]), kExprEnd];
// Where a place goes on: at the next, some after a division that may trap, at a number that is known, at one that is worked out. After 300 turns, out.
const turn = (i) => [...get(X), ...i32(1103515245), kExprI32Mul, ...i32(12345), kExprI32Add, ...set(X), ...get(TURNS), ...i32(1), kExprI32Add, kExprLocalTee, TURNS, ...i32(300), kExprI32GtU, kExprBrIf, ...u32(N - i)];
const onward = (i) => i % 4 === 0 ? i % 8 !== 0 ? [] : [...get(X), ...get(ARG), ...i32(i), kExprI32Sub, kExprI32DivS, ...get(X), kExprI32Add, ...set(X)]
  : [...turn(i), ...(i % 4 === 2 ? [...get(X), ...i32(N + 5), kExprI32RemU] : i32((i * 7 + 3) % N)), ...set(PLACE), kExprBr, ...u32(N - 1 - i)];
function dispatch (name, before, after) {
  const body = [...get(ARG), ...set(X), ...(before ? call(1000) : []), kExprBlock, kWasmVoid, kExprLoop, kWasmVoid];
  for (let i = 0; i < N; i++) body.push(kExprBlock, kWasmVoid);
  body.push(...get(PLACE), kExprBrTable, ...u32(N - 1));
  for (let i = 0; i < N; i++) body.push(...u32(i));
  body.push(kExprEnd);
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < 10; k++) body.push(...condition(i, k));
    body.push(...onward(i)); body.push(kExprEnd);
  }
  body.push(kExprEnd);
  b.addFunction(name, kSig_i_i).addLocals(kWasmI32, 3).addBody([...body, ...(after ? call(2000) : []), ...(after ? call(3000) : []), ...get(X)]).exportFunc();
}
dispatch('plain', false, false);
dispatch('around', true, true);
// All of a function that calls nothing lies in one block with a result, and a table goes to that block and to a small one, so it stays as it is. What comes after it traps, each time at another address.
b.addFunction('result', kSig_i_i).addLocals(kWasmI32, 3).addBody([
  kExprBlock, kWasmI32,
  ...get(ARG), ...set(X), ...Array.from({ length: 4000 }, (_, i) => [...get(X), ...i32(1 << (i % 12)), kExprI32And, kExprIf, kWasmVoid,
    ...(i % 40 === 7 ? [...get(X), ...i32(i), ...get(ARG), kExprI32Sub, kExprI32DivU, ...set(PLACE)] : [...get(X), ...i32(i * 5 + 1), kExprI32Add, ...set(X)]), kExprEnd]).flat(),
  kExprBlock, kWasmI32, ...get(X), ...get(ARG), ...i32(3), kExprI32RemU, kExprBrTable, 2, 0, 1, 0, kExprEnd,
  ...i32(9), kExprI32Add, kExprEnd,
  ...set(PLACE), ...get(PLACE), ...get(ARG), ...i32(5000), kExprI32Sub, kExprI32DivU, ...get(PLACE), ...get(ARG), ...i32(5003), kExprI32Sub, kExprI32RemU, kExprI32Add, ...get(PLACE), kExprI32Xor]).exportFunc();
const ARGS = [1, 2, 77, 4095, 8, 24, 80, 160, 216, 328, -1];
let places;
const { exports } = b.instantiate({ m: { from (x) { places.push((/wasm-function\[\d+\]:0x[0-9a-f]+/.exec(new Error().stack) || ['nowhere'])[0]); return x * 7 | 0; } } });
for (const [f, args] of [['plain', ARGS], ['around', ARGS], ['result', [1, 2, 3, 7, 47, 5000, 5003, 1287]]]) for (const arg of args) {
  places = []; let result;
  try { result = exports[f](arg); } catch (e) { result = e.name + ': ' + e.message + ' ' + (/wasm-function\[\d+\]:0x[0-9a-f]+/.exec(e.stack) || [''])[0]; }
  let sum = 0; for (const c of places.join()) sum = (sum * 31 + c.charCodeAt(0)) | 0;
  print(f, arg, result, places.length, sum, places.slice(0, 3).join(), places.slice(-3).join());
}
