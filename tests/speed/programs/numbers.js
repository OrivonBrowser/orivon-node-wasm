globalThis.run = () => {
  let s = 0; for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) { let a = 0, b = 0, n = 0; const u = x / 30 - 1.5, v = y / 30 - 1; while (n < 200 && a * a + b * b < 4) { const t = a * a - b * b + u; b = 2 * a * b + v; a = t; n++; } s += n; }
  let h = 1; for (let i = 0; i < 1000000; i++) h = Math.imul(h ^ i, 0x01000193) >>> 1; return s + h;
};
