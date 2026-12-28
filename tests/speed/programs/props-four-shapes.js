const make = [i => ({ v: i }), i => ({ a: 1, v: i }), i => ({ a: 1, b: 2, v: i }), i => ({ c: 1, a: 1, b: 2, v: i })];
const all = Array.from({ length: 1000 }, (_, i) => make[i & 3](i));
const read = o => o.v;
globalThis.run = () => { let s = 0; for (let k = 0; k < 500; k++) for (let i = 0; i < 1000; i++) { const o = all[i]; s = s + read(o) | 0; o.v = i; } return s; };
