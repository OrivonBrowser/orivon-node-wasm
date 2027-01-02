// Flags: --allow-natives-syntax
// Tiers: turbofan turbolev alwaysturbofan maglev
// Limit: 240
// Written by make.mjs.

const only = (globalThis.arguments || [])[0];
let S = 1; const rnd = (n) => { S = (Math.imul(S, 1103515245) + 12345) >>> 0; return (S >>> 8) % n; }, pick = (l) => l[rnd(l.length)];
const F = new Float64Array(1), W = new Uint32Array(F.buffer);
const show = (v) => typeof v === 'number' ? (Object.is(v, -0) ? '-0' : String(v)) : typeof v === 'bigint' ? v + 'n' : typeof v === 'string' ? JSON.stringify(v) : Array.isArray(v) ? '[' + v.map(show).join() + ']' : String(v);
class Hash { constructor () { this.a = 0x811c9dc5; this.n = 0; this.all = []; }
  add (v) { const s = show(v); this.n++; if (only !== undefined) this.all.push(s); for (let i = 0; i < s.length; i++) this.a = Math.imul(this.a ^ s.charCodeAt(i), 0x01000193) >>> 0; this.a = Math.imul(this.a ^ 10, 0x01000193) >>> 0; }
  toString () { return this.n + ':' + this.a.toString(16); } }
%NeverOptimizeFunction(show);
const tell = (name, source, h, args) => { if (only === undefined) print(name + ' ' + source.replace(/\s+/g, ' ').slice(0, 240) + ' => ' + h); else if (only === name) { print(source); h.all.forEach((s, i) => print((args ? args(i) + ' -> ' : '') + s)); } };
const optimized = (f) => (%GetOptimizationStatus(f) & 8) !== 0;
// Runs a function made from text over all calls, optimized: one that lost its code is made and optimized anew, at most `again` times.
function run (name, source, calls, warm = calls, again = 4, as = (x) => x) { if (only !== undefined && only !== name) return; const h = new Hash(); let f, left = again;
  const fresh = () => { f = (0, eval)('(' + source + ')'); %PrepareFunctionForOptimization(f); for (let k = 0; k < 2; k++) for (const c of warm) { try { f(...c); } catch {} } %OptimizeFunctionOnNextCall(f); };
  fresh(); for (const c of calls) { let r; globalThis.reset?.(); try { r = f(...c); } catch (e) { r = String(e); } h.add(as(r)); if (left > 0 && !optimized(f)) { left--; fresh(); } }
  tell(name, source, h, (i) => show(calls[i])); }
for (const [n, base, every] of [[65520, 0, 997], [65521, 0, 1000], [131050, -7, 5000]]) { let s = ''; for (let i = 0; i < n; i++) s += `case ${i + base}:` + (i % every === every - 1 ? `r += ${i}; ${i % 3 ? 'break;' : ''}` : '');
  for (const loop of n === 65521 ? [0, 1] : [0]) { const source = `function f(x) { let r = 1; ${loop ? 'for (let k = 0; k < 3; k++, x += 65520)' : ''} switch (x) { ${s} return 5; default: r = -r; } return r; }`, h = new Hash(), f = (0, eval)('(' + source + ')'), at = [0, 1, 2, every - 1, every, n - 2, n - 1, n, 65518, 65519, 65520, 65521, 65522, 131039, 131040, 131041, -1].flatMap((x) => [x, x + base]);
    %PrepareFunctionForOptimization(f); for (const x of at) f(x); %OptimizeFunctionOnNextCall(f); for (const x of [...at, 1e9, -0x80000000, 0x7fffffff, 4294967295]) h.add(f(x)); tell('l' + n + '.' + loop, base + ' ' + every, h); } }
