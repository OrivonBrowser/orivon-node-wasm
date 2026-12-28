const keys = Array.from({ length: 2000 }, (_, i) => 'key' + i * 17);
globalThis.run = () => {
  let s = 0; const m = new Map(), n = new Map(), set = new Set();
  for (let i = 0; i < 2000; i++) { m.set(keys[i], i); n.set(i * 3, keys[i]); set.add(i & 511); }
  for (let k = 0; k < 10; k++) for (let i = 0; i < 2000; i++) { s = s + m.get(keys[i]) | 0; if (n.has(i)) s++; if (set.has(i)) s++; }
  for (const [k, v] of m) s = s + k.length + v | 0; m.forEach(v => { s = s + v | 0; }); for (const k of keys) m.delete(k);
  return s + m.size + set.size;
};
