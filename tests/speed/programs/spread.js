const base = { a: 1, b: 2, c: 3, d: 4 };
const sum = (...n) => { let s = 0; for (const x of n) s += x; return s; };
function opts({ a, b = 5, ...rest }, [x, y, ...z]) { return a + b + rest.c + x + y + z.length; }
globalThis.run = () => { let s = 0; for (let i = 0; i < 10000; i++) { const o = { ...base, i }; const l = [i, ...[1, 2, 3], 4]; s = s + sum(...l) + opts(o, l) + Math.max(...l) | 0; } return s; };
