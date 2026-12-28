globalThis.run = () => {
  const n = 200000, sieve = new Uint8Array(n); let s = 0;
  for (let i = 2; i < n; i++) { if (sieve[i]) continue; s++; for (let j = i * 2; j < n; j += i) sieve[j] = 1; }
  const f = new Float64Array(20000), g = new Float32Array(20000); for (let r = 0; r < 10; r++) for (let i = 0; i < 20000; i++) { f[i] = f[i] * 0.5 + i; g[i] = f[i]; }
  const v = new DataView(new ArrayBuffer(4096)); for (let r = 0; r < 20; r++) for (let i = 0; i < 4096; i += 4) { v.setInt32(i, i + s, true); s = s + v.getInt32(i, false) | 0; }
  return s + g[77];
};
