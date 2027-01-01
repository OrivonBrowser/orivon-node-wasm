let count = 0;
function hot(x) { return x + 1; }
function work(n) { let s = 0; for (let i = 0; i < n; i++) s = hot(s); return s; }
async function later(a) { await null; const local = a * 2; debugger; return local; }
function outer(v) { const kept = v + 1; return inner(kept); }
function inner(k) { debugger; return k * 3; }
const t = setInterval(() => { work(1e5); if (++count > 250) { clearInterval(t); console.log("end"); } }, 20);
