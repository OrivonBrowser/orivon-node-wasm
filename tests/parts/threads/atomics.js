// Flags: --allow-natives-syntax --harmony-struct --shared-string-table
// Every Atomics operation over every integer array, shared and not: what it answers and what it leaves, at the edges of the type, through a hot function with a constant and with a computed index.
const show = (v) => typeof v === 'bigint' ? v + 'n' : Object.is(v, -0) ? '-0' : String(v);
const N = [0, -0, 1, -1, 127, 128, 255, 256, -128, -129, 32767, 32768, 65535, 65536, -32769, 2 ** 31 - 1, 2 ** 31, 2 ** 32 - 1, 2 ** 32, -(2 ** 31), -(2 ** 31) - 1, 2 ** 53, -(2 ** 53), 1e300, 0.5, -0.99, 255.9, NaN, Infinity, -Infinity];
const B = [0n, 1n, -1n, 2n ** 31n, -(2n ** 31n), 2n ** 32n, 2n ** 32n - 1n, 2n ** 63n - 1n, 2n ** 63n, -(2n ** 63n), 2n ** 64n - 1n, 2n ** 64n, 2n ** 64n + 5n, -(2n ** 65n) - 7n];
const TYPES = [Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, BigInt64Array, BigUint64Array];
const OPS = ['add', 'sub', 'and', 'or', 'xor', 'exchange', 'store'];
let h = 0; const out = [];
const say = (s) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; out.push(s); };
for (const T of TYPES) for (const shared of [true, false]) {
  const big = T === BigInt64Array || T === BigUint64Array, V = big ? B : N, buffer = shared ? new SharedArrayBuffer(64) : new ArrayBuffer(64), a = new T(buffer, 8);
  for (const op of OPS) {
    // A function of its own for each, so that its feedback is of one kind.
    const f = new Function('a', 'i', 'v', `return Atomics.${op}(a, i, v)`), g = new Function('a', 'v', `const r = Atomics.${op}(a, 1, v); return [r, a[1], Atomics.load(a, 1), a[0], a[2]]`), w = new Function('a', 'i', 'v', `Atomics.${op}(a, i, v)`);
    for (const x of [f, g, w]) %PrepareFunctionForOptimization(x);
    for (let i = 0; i < 400; i++) { f(a, i % 5, V[i % V.length]); g(a, V[i % V.length]); w(a, i % 5, V[(i * 7) % V.length]); }
    for (const v of V) { const line = []; for (const start of V) { a.fill(V[1]); a[1] = start; line.push(show(f(a, 1, v)) + '>' + show(a[1])); a[1] = start; line.push(g(a, v).map(show).join('/')); a[1] = start; w(a, 1, v); line.push(show(a[1])); } say(`${T.name} ${shared} ${op} ${show(v)}: ${line.join(' ')}`); }
  }
  const c = new Function('a', 'i', 'e', 'v', 'return Atomics.compareExchange(a, i, e, v)'), l = new Function('a', 'i', 'return Atomics.load(a, i)'); %PrepareFunctionForOptimization(c); %PrepareFunctionForOptimization(l);
  for (let i = 0; i < 400; i++) { c(a, i % 5, V[i % V.length], V[(i * 3) % V.length]); l(a, i % 5); }
  for (const e of V) for (const v of [V[1], V[3], V[V.length - 2]]) { const line = []; for (const start of V) { a[1] = start; line.push(show(c(a, 1, e, v)) + '>' + show(a[1]) + '=' + show(l(a, 1))); } say(`${T.name} ${shared} cas ${show(e)} ${show(v)}: ${line.join(' ')}`); }
  for (const i of [-1, 1.5, a.length, 2 ** 32, 'x', NaN, null, '1', true, { valueOf: () => 2 }]) for (const run of [() => l(a, i), () => c(a, i, V[0], V[1]), () => Atomics.add(a, i, V[2]), () => Atomics.store(a, i, V[2])]) { let r; try { r = show(run()); } catch (x) { r = x.name + ' ' + x.message; } say(`${T.name} index ${String(i)}: ${r}`); }
}
for (const n of [0, 1, 2, 3, 4, 5, 8, 16, -4, 4.5, '4', NaN, Infinity]) say(`lock free ${n}: ${Atomics.isLockFree(n)}`);
for (let i = 0; i < out.length; i += 23) print(out[i]);
print(out.length, h);
