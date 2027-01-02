function hotleaf(n) { let s = 0; for (let i = 0; i < n; i++) s = (s + i * 7) % 1000003; return s; }
let t = Date.now(), r = 0; while (Date.now() - t < 3000) r += hotleaf(1e5);
console.log('done', r > 0);
