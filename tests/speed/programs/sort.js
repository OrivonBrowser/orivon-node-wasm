globalThis.run = () => {
  let x = 42; const next = () => (x = x * 1103515245 + 12345 & 0x7fffffff);
  const a = Array.from({ length: 8000 }, next); const o = a.map(v => ({ v, s: 'n' + v % 1000 }));
  a.sort((p, q) => p - q); o.sort((p, q) => p.v - q.v); const w = o.map(p => p.s).sort(); return a[7] + o[100].v + w[5];
};
