// BigInts that fit 64 bits and that no asUintN says so of: a counter, a greatest divisor, squares, and arrays and views of 64-bit numbers.
globalThis.run = () => {
  let s = 0n; for (let i = 0n; i < 1000n; i += 1n) s += i * i;
  for (let i = 1n; i < 60n; i += 1n) { let a = 1234567890123n + i, b = 98765432n * i; while (b > 0n) { const t = a % b; a = b; b = t; } s += a; }
  const a = new BigInt64Array(1000), d = new DataView(a.buffer); for (let i = 0; i < 1000; i++) a[i] = BigInt(i) * 3n; for (let i = 0; i < 1000; i++) s += a[i] + (d.getBigInt64(i * 8, true) >> 1n);
  return String(s);
};
