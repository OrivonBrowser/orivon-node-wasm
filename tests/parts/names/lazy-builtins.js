// Flags: --allow-natives-syntax
// Tiers: maglev turbofan turbolev default deoptmaglev deoptturbofan
// A callback that throws away the code of the function that inlined the builtin, at the first, a middle and the last element.
const hooks = { fn: null, at: -1 };
const poke = (i) => { if (i === hooks.at) %DeoptimizeFunction(hooks.fn); };
const cases = {
  every: (a) => a.every((v, i) => { poke(i); return v < 100; }), some: (a) => a.some((v, i) => { poke(i); return v > 100; }),
  find: (a) => a.find((v, i) => { poke(i); return v === 3; }), findIndex: (a) => a.findIndex((v, i) => { poke(i); return v === 4.5; }),
  findLast: (a) => a.findLast((v, i) => { poke(i); return v === 1; }), map: (a) => a.map((v, i) => { poke(i); return v * 2; }).join(),
  filter: (a) => a.filter((v, i) => { poke(i); return v & 1; }).join(), forEach: (a) => { let s = 0; a.forEach((v, i) => { poke(i); s += v; }); return s; },
  reduce: (a) => a.reduce((s, v, i) => { poke(i); return s + v; }), reduceInit: (a) => a.reduce((s, v, i) => { poke(i); return s + v; }, 10),
  reduceRight: (a) => a.reduceRight((s, v, i) => { poke(i); return s + ',' + v; }), reduceRightInit: (a) => a.reduceRight((s, v, i) => { poke(i); return s - v; }, 0.5),
  ceil: (a) => { let s = ''; for (let i = 0; i < a.length; i++) s += Math.ceil({ valueOf() { poke(i); return a[i] + 0.25; } }) + ';'; return s; },
  floor: (a) => { let s = ''; for (let i = 0; i < a.length; i++) s += Math.floor({ valueOf() { poke(i); return a[i] - 0.25; } }) + ';'; return s; },
  round: (a) => { let s = ''; for (let i = 0; i < a.length; i++) s += Math.round({ valueOf() { poke(i); return a[i] - 0.5; } }) + ';'; return s; },
  string: (a) => { let s = ''; for (let i = 0; i < a.length; i++) s += String({ toString() { poke(i); return 'v' + a[i]; } }) + new String({ toString() { poke(i); return 'w'; } }); return s; },
  bool: (a) => { let s = 0; for (let i = 0; i < a.length; i++) { const o = { get p() { poke(i); return a[i]; } }; if (o.p) s++; } return s; },
  forof: (a) => { let s = 0, i = 0; const it = { [Symbol.iterator]() { let k = 0; return { next() { poke(k); const done = k >= a.length, value = a[k++]; return { get done() { poke(k - 1); return done; }, get value() { poke(k - 1); return value; } }; } }; } }; for (const v of it) s += v; return s; },
  iterget: (a) => { let s = 0; for (let i = 0; i < a.length; i++) { const o = { get [Symbol.iterator]() { poke(i); return Array.prototype[Symbol.iterator]; }, 0: a[i], length: 1 }; for (const v of o) s += v; } return s; },
  sort: (a) => a.slice().sort((x, y) => { poke(hooks.n++); return y - x; }).join(),
};
const arrays = [[1, 2, 3, 4, 5], [1.5, 2.5, 3, 4.5, 5.5], [1, , 3, , 5], [{ valueOf: () => 1 }, 2, 3, 4, 1]];
async function asyncFn(x) { await 0; poke(x); await 0; return x + 1; }
for (const [name, body] of Object.entries(cases)) for (let k = 0; k < arrays.length; k++) for (const at of [0, 2, 4]) {
  const f = new Function('body', 'a', 'return body(a);'); const g = (a) => body(a); hooks.fn = g; hooks.at = -1; hooks.n = 0; let out;
  try { %PrepareFunctionForOptimization(body); %PrepareFunctionForOptimization(g); g(arrays[k]); g(arrays[k]); %OptimizeFunctionOnNextCall(g); g(arrays[k]); hooks.at = at; hooks.n = 0; out = [g(arrays[k]), g(arrays[k])].join('|'); } catch (e) { out = e.constructor.name; }
  print(name, k, at, out);
}
