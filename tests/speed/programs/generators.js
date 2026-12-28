function* range(n) { for (let i = 0; i < n; i++) yield i; }
function* map(it, f) { for (const x of it) yield f(x); }
function* tree(d) { if (d > 0) { yield* tree(d - 1); yield d; yield* tree(d - 1); } }
globalThis.run = () => { let s = 0; for (const x of map(range(20000), x => x * 2)) s += x; for (const x of tree(9)) s += x; const [a, b] = range(5); return s + a + b; };
