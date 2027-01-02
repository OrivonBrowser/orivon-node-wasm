// Flags: --allow-natives-syntax --stack-size=930 --max-optimized-bytecode-size=1000000
// Tiers: sparkplug, maglev, turbofan
// Limit: 400
// Functions on both sides of each size at which code goes to the engine another way: parts from 3,000 blocks on, 500 to a part, 5,000 calls, chunks of 64, 128 and more segments, graphs of 2,048 blocks
// in one another and of 32,768 in all, and straight code of over 512 KB. Each prints a sum over all its places, so a place that is left out or done twice shows.
const opt = (f, inputs) => { %PrepareFunctionForOptimization(f); for (let k = 0; k < 9; k++) for (const i of inputs) { f(i + k); f(i * 77 + k); } %OptimizeMaglevOnNextCall(f); f(inputs[0]); const h = hash(inputs.map((i) => f(i))); %OptimizeFunctionOnNextCall(f); f(inputs[0]); return h; };
const hash = (list) => list.reduce((h, v) => (Math.imul(h, 31) + (v | 0)) | 0, 7);
const show = (name, n, f, ...inputs) => { print(name, n, opt(f, inputs), hash(inputs.map((i) => f(i))), hash(inputs.map((i) => f(i + 1)))); };
const lines = (n, line) => Array.from({ length: n }, (_, i) => line(i)).join('\n');
// Conditions one after another.
for (const n of [490, 510, 1480, 1510, 2980, 3020]) show('ifs', n, new Function('x', `let t = x; ${lines(n, (i) => `if ((t ^ ${i}) & 4) t = (t * 5 + ${i}) | 0;`)} return t;`), 1, 2, 77);
// Conditions that jump out of a loop around all of them.
for (const n of [700, 1500, 2100]) show('leave', n, new Function('x', `let t = x, k = 0; a: for (let j = 0; j < 9; j++) { ${lines(n, (i) => `if (((t ^ ${i}) & 63) === 5) { t = (t + ${i}) | 0; ${i % 3 ? 'continue' : 'break'} a; } t = (t * 3 + 1) | 0;`)} k++; } return t * 8 + k;`), 1, 2, 77, 1000);
// Calls and nothing else.
globalThis.id = (a, b) => (a * 3 + b) | 0; %NeverOptimizeFunction(id);
for (const n of [900, 4980, 5030]) show('calls', n, new Function('x', `let t = x; const f = id; ${lines(n, (i) => `t = f(t, ${i});`)} return t;`), 1, 5);
// Dense tables: a block for each case.
for (const n of [62, 63, 64, 65, 127, 129, 191, 193, 449, 3000]) show('switch', n, new Function('x', `let t = 0; for (let k = -2; k < ${n + 2}; k += ${n > 1000 ? 97 : 7}) switch (k + x) { ${lines(n, (i) => `case ${i}: t = (t * 7 + ${i * 3 + 1}) | 0; ${i % 5 ? 'break;' : ''}`)} default: t = (t + 1) | 0; } return t;`), 0, 3, -5);
// The segments of a generator, each entered by its number.
for (const n of [30, 62, 64, 66, 190, 460]) { const g = new Function(`return function* (x) { let t = x; ${lines(n, (i) => `t = (t * 3 + (yield t) + ${i}) | 0;`)} return t; }`)(); const all = (x) => { const it = g(x); let h = 0, r; do { r = it.next(h & 7); h = (Math.imul(h, 31) + r.value) | 0; } while (!r.done); return h; };
  %PrepareFunctionForOptimization(g); show('yields', n, all, 1, 9); %OptimizeFunctionOnNextCall(g); print(all(3), all(4)); }
// Handlers one after another, and in one another.
for (const n of [31, 33, 64, 200]) show('try', n, new Function('x', `let t = x; ${lines(n, (i) => `try { if ((t & 7) === ${i & 7}) throw ${i}; t = (t * 3 + 1) | 0; } catch (e) { t = (t * 5 + e) | 0; }`)} return t;`), 1, 2, 3, 4);
for (const n of [10, 60, 130]) show('deep try', n, new Function('x', `let t = x; ${lines(n, (i) => `try { t = (t * 3 + ${i}) | 0;`)} if (x & 1) throw t; ${lines(n, (i) => `} catch (e) { t = (t ^ e) + ${i} | 0; if (t & 2) throw t; } finally { t = (t * 7) | 0; }`)} return t;`), 1, 2, 3, 4);
// Loops in one another.
for (const n of [5, 40, 90]) show('loops', n, new Function('x', `let t = x, k = 0; ${lines(n, (i) => `l${i}: for (let i${i} = 0; i${i} < 2; i${i}++) { if (++k > 3000) break l0; t = (t * 3 + ${i}) | 0;`)} if (t & 1) continue l${n >> 1}; ${lines(n, () => '}')} return t;`), 1, 2, 3);
