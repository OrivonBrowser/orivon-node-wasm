// Flags: --allow-natives-syntax
// A constant that the optimizer moves out of an index into the address: the sum of base and index may wrap.
const u8 = new Uint8Array(100), f64 = new Float64Array(100), i32 = new Int32Array(100), arr = [];
for (let i = 0; i < 100; i++) { u8[i] = i; f64[i] = i / 2; i32[i] = -i; arr.push(i * 3); }
const consts = [1, 100, 70000, 100000000, 200000000, 0x7fffff00, -1, -70000, -100000000];
let bad = 0, n = 0;
for (const a of ['u8', 'f64', 'i32', 'arr']) for (const c of consts) for (const tier of [1, 2]) {
  const read = new Function('a', 'i', `return a[(i + ${c}) | 0]`), write = new Function('a', 'i', 'v', `a[(i + ${c}) | 0] = v`);
  const v = { u8, f64, i32, arr }[a];
  %PrepareFunctionForOptimization(read); %PrepareFunctionForOptimization(write);
  for (let k = 0; k < 9; k++) { read(v, k - c); write(v, k - c, v[k]); }
  for (const f of [read, write]) if (tier === 1) %OptimizeMaglevOnNextCall(f); else %OptimizeFunctionOnNextCall(f);
  for (let k = 0; k < 100; k += 7) { const was = v[k]; n++; if (read(v, k - c) !== was) { bad++; print(a, c, tier, k, 'read'); } write(v, k - c, was + 1); if (v[k] !== was + 1) { bad++; print(a, c, tier, k, 'write'); } v[k] = was; }
}
print(n, bad);
