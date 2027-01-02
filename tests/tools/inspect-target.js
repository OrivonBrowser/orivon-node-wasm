let count = 0;
function hot(x) { return x + 1; }
function work(n) { let s = 0; for (let i = 0; i < n; i++) s = hot(s); return s; }
async function later(a) { await null; const local = a * 2; debugger; return local; }
function outer(v) { const kept = v + 1; return inner(kept); }
function inner(k) { debugger; return k * 3; }
const t = setInterval(async () => { work(1e5); count++; if (globalThis.go === 1) { globalThis.go = 0; console.log('outer', outer(5)); } if (globalThis.go === 2) { globalThis.go = 0; console.log('later', await later(21)); } if (globalThis.done) { clearInterval(t); console.log('end', work(10), hot(1)); } }, 20);
