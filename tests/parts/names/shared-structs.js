// Flags: --allow-natives-syntax --harmony-struct --shared-string-table
// Tiers: ignition sparkplug maglev turbofan turbolev default
// Shared structs, arrays, the mutex and the condition, and the atomics on them from code of every tier.
const S = new SharedStructType(['a', 'b']);
const s = new S(), arr = new SharedArray(4);
const m = new Atomics.Mutex(), c = new Atomics.Condition();
function xchg(o, k, v) { return Atomics.exchange(o, k, v); }
function cas(o, k, e, v) { return Atomics.compareExchange(o, k, e, v); }
function store(o, k, v) { return Atomics.store(o, k, v); }
function load(o, k) { return Atomics.load(o, k); }
const vals = [1, 'str', null, undefined, true, 2.5, s, arr, -0, 2 ** 31];
const show = (v) => typeof v === 'object' && v ? (v === s ? 's' : v === arr ? 'arr' : 'o') : Object.is(v, -0) ? '-0' : String(v);
for (let i = 0; i < 400; i++) {
  const v = vals[i % vals.length], w = vals[(i + 3) % vals.length];
  const out = [show(store(s, 'a', v)), show(xchg(s, 'a', w)), show(cas(s, 'a', w, v)), show(cas(s, 'a', w, w)), show(load(s, 'a')), show(store(arr, i & 3, v)), show(xchg(arr, i & 3, w)), show(cas(arr, i & 3, w, v)), show(load(arr, i & 3))].join();
  if (i < 40 || i % 37 === 0) print(i, out);
}
print(SharedArray.isSharedArray(arr), SharedArray.isSharedArray([]), SharedStructType.isSharedStruct(s), SharedStructType.isSharedStruct({}), s instanceof S, ({}) instanceof S);
print(Atomics.Mutex.isMutex(m), Atomics.Mutex.isMutex(c), Atomics.Condition.isCondition(c), Atomics.Condition.isCondition(m));
print(Atomics.Mutex.lock(m, () => 7), Atomics.Mutex.lockWithTimeout(m, () => 8, 1).value, Atomics.Mutex.tryLock(m, () => 9).value);
print(Atomics.Mutex.lock(m, () => Atomics.Mutex.tryLock(m, () => 1).success), Atomics.Condition.notify(c), Atomics.Mutex.lock(m, () => Atomics.Condition.wait(c, m, 1)));
let p = 0; for (let i = 0; i < 500; i++) { Atomics.pause(); p++; } print(p);
