// Flags: --allow-natives-syntax --expose-gc
// Tiers: default, maglev
// Limit: 200
// Three Workers and the main thread make, optimise, drop and collect functions at once, and modules of WebAssembly that all of them call: the numbers of the code tables belong to the program, the tables to
// each thread. A Worker ends in the middle and another begins; one waits without running anything, so the numbers that were given back wait for it.
const text = `
let seed = 1; const R = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) | 0, (seed >>> 16) % n);
function churn(id, rounds, module) { seed = id * 77 + 1; let sum = 0, wrong = 0; const kept = [];
  for (let r = 0; r < rounds; r++) { const k = R(100000);
    const [f, g] = new Function('const f = function(a, b) { return (a * ' + k + ' + b) | 0; }; const g = function(a) { return (f(a, 1) ^ f(a, 2)) + 1; }; return [f, g];')();
    for (const h of [f, g]) { %PrepareFunctionForOptimization(h); h(1, 2); h(2, 3); if (R(2)) %OptimizeMaglevOnNextCall(h); else %OptimizeFunctionOnNextCall(h); h(3, 4); }
    kept.push([f, g, k]); if (kept.length > 30) kept.splice(R(30), 1 + R(3));
    if (r % 8 === 0) { const i = new WebAssembly.Instance(module, {}); for (let n = 0; n < 40; n++) { const x = i.exports.w(n, r); if (x !== ((n * 3 + r) | 0)) wrong++; } }
    for (let n = 0; n < 3; n++) { const [f, g, k] = kept[R(kept.length)], a = R(1000), w = (((a * k + 1) | 0) ^ ((a * k + 2) | 0)) + 1; if (g(a) !== w || f(a, 5) !== ((a * k + 5) | 0)) wrong++; sum = (sum + f(a, n)) % 1000003; }
    if (r % 50 === 49) gc(); if (r % 20 === 7) gc({type: 'minor'}); }
  return [id, wrong, sum]; }`;
(0, eval)(text + '\nthis.churn = churn;');
// (func (export "w") (param i32 i32) (result i32) local.get 0 i32.const 3 i32.mul local.get 1 i32.add), and a name that makes each module another one.
const bytes = (n) => new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 7, 1, 96, 2, 127, 127, 1, 127, 3, 2, 1, 0, 7, 5, 1, 1, 119, 0, 0, 10, 12, 1, 10, 0, 32, 0, 65, 3, 108, 32, 1, 106, 11, 0, 6, 1, 120, 1, n, n, n]);
const start = (id, rounds, module) => { const w = new Worker(text + `onmessage = (e) => { const [id, rounds, module] = e.data; if (rounds === 0) { postMessage('idle'); return; } postMessage(churn(id, rounds, module)); };`, { type: 'string' }); w.postMessage([id, rounds, module]); return w; };
const lines = []; const idle = start(0, 0); lines.push(idle.getMessage());
for (let turn = 0; turn < 4; turn++) { const module = new WebAssembly.Module(bytes(turn + 1)); const workers = [1, 2, 3].map((n) => start(turn * 10 + n, 60 + n * 20, module));
  lines.push(churn(turn * 10 + 4, 100, module)); const last = workers.pop(); for (const w of workers) lines.push(w.getMessage()); if (turn === 2) last.terminate(); else { lines.push(last.getMessage()); last.terminate(); } for (const w of workers) w.terminate(); }
idle.terminate(); for (const l of lines) print(JSON.stringify(l));
