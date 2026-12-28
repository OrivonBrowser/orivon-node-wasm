// Flags: --allow-natives-syntax --expose-gc
// Maglev code that keeps objects alive which it does not use, and maps in and out of read-only space.
function P(a) { this.a = a; } P.prototype.get = function () { return this.a; };
function f(o) { const p = new P(o.a); const q = { x: p.get(), y: 1.5, z: [p.a, 2] }; return q.z[0] + q.x + (q instanceof P ? 1 : 0) + (p instanceof P ? 2 : 0); }
let s = 0;
%PrepareFunctionForOptimization(f); f(new P(1)); f(new P(2)); %OptimizeMaglevOnNextCall(f);
for (let i = 0; i < 300; i++) { s += f(new P(i)); if (i % 60 === 0) gc(); if (i === 150) Object.setPrototypeOf(P.prototype, { more: 1 }); }
print(s);
const m = new Map(), st = new Set();
function g(i) { m.set(i, i * 2); st.add('k' + i); return m.get(i) + (st.has('k' + (i - 1)) ? 1 : 0) + (m.has(-i) ? 5 : 0); }
%PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); for (let i = 3; i < 500; i++) s += g(i); %OptimizeFunctionOnNextCall(g); for (let i = 500; i < 900; i++) s += g(i);
print(s);
