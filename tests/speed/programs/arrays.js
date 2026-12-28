globalThis.run = () => {
  let s = 0;
  for (let k = 0; k < 40; k++) {
    const a = []; for (let i = 0; i < 1000; i++) a.push(i * 3 % 1001);
    s = s + a.map(x => x + 1).filter(x => x & 1).reduce((p, x) => p + x, 0) | 0;
    a.forEach((x, i) => { a[i] = x + i; });
    s = s + a.indexOf(1998) + a.slice(10, 500).concat(a).length + (a.includes(-1) ? 1 : 0) | 0;
    while (a.length > 500) s = s + a.pop() | 0; for (let i = 0; i < 20; i++) s = s + a.shift() | 0;
    s = s + a.find(x => x > 900) + (a.some(x => x < 0) ? 1 : 0) | 0;
  }
  return s;
};
