// Flags: --allow-natives-syntax
// An index from 2 ** 32 to 2 ** 53 - 1 is an index like any other: what JavaScript looks at before it holds one against a buffer's length comes first, in a program whose addresses have 32 bits too.
const said = (f) => { const did = []; try { f((name, x) => ({ valueOf() { did.push(name); return x; } })); did.push('ended'); } catch (e) { did.push(e.constructor.name); } return did.join(' '); };
const gone = new ArrayBuffer(8), grows = new ArrayBuffer(8, { maxByteLength: 16 }), here = new ArrayBuffer(8), lost = new DataView(gone), view = new DataView(here);
%ArrayBufferDetach(gone);
const told = [], target = new Proxy(function () {}, { get: (_, name) => { told.push(String(name)); return Uint8Array.prototype; } });
const get = (v, i) => v.getInt16(i), set = (v, i, x) => v.setFloat64(i, x), set64 = (v, i, x) => v.setBigInt64(i, x);
const ask = () => {
  for (const i of [7, 8, 2 ** 31, 2 ** 32 - 1, 2 ** 32, 2 ** 32 + 1, 2 ** 40, 2 ** 53 - 1, 2 ** 53, -1, Infinity]) {
    print(i, 'live', said(() => get(view, i)), '|', said((v) => set(view, i, v('value', 1))), '|', said((v) => set64(view, v('index', i), v('value', 1n))));
    print(i, 'detached', said(() => get(lost, i)), '|', said((v) => set(lost, i, v('value', 1))), '|', said((v) => set64(lost, v('index', i), v('value', 1n))));
    for (const b of [here, gone, grows])
      print(i, 'arrays', said((v) => new Uint8Array(b, v('offset', i), v('length', 1))), '|', said((v) => new Float64Array(b, i)), '|', said((v) => new Uint16Array(b, 0, v('length', i))));
    print(i, 'transfer', said((v) => gone.transfer(v('length', i))), '|', said((v) => gone.transferToFixedLength(v('length', i))));
  }
};
ask();
told.length = 0; print(said(() => Reflect.construct(Uint8Array, [2 ** 52], target)), told.join(' '));
for (const f of [get, set, set64]) %PrepareFunctionForOptimization(f);
for (let i = 0; i < 30; i++) { get(view, i % 7); set(view, 0, i); set64(view, 0, BigInt(i)); }
for (const f of [get, set, set64]) %OptimizeFunctionOnNextCall(f);
get(view, 0); set(view, 0, 1); set64(view, 0, 1n);
ask();
