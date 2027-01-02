// Flags: --allow-natives-syntax
// Tiers: turbofan turbolev alwaysturbofan alwaysturbolev deoptturbofan osr maglev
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
S = 4242;
const calls = [[0], [1], [2], [7], [16]], g = (x) => x; %NeverOptimizeFunction(g); const BI = new BigInt64Array([1n, -5n, 2n ** 62n, 77n]), F4 = new Float32Array([0.1, -3.5, 1e30, NaN]);
const init = { i: (k) => `${k * 3 + 1}`, d: (k) => `${k}.25 * g(1)`, f: (k) => `Math.fround(F4[${k & 3}] * ${k})`, b: (k) => `BigInt.asIntN(64, BI[${k & 3}] * ${k}n)`, t: (k) => `g('s${k}')`, u: (k) => `(g(${k}) - 3) >>> 0` };
const step = { i: (a, b) => `(${a} + 1) | 0`, d: (a) => `${a} + 0.5`, f: (a) => `Math.fround(${a} * 1.5)`, b: (a) => `BigInt.asIntN(64, ${a} + 3n)`, t: (a) => a, u: (a) => `(${a} + 7) >>> 0` };
for (let k = 0; k < 260; k++) { const n = 2 + rnd(34), kinds = pick(['i', 'd', 'idt', 'ib', 'b', 'f', 'fd', 'idfbtu', 'bu', 'td']), v = Array.from({ length: n }, (_, q) => kinds[rnd(kinds.length)]), name = v.map((t, q) => t + q);
  const shuffled = name.map((_, q) => q); const by = {}; name.forEach((x, q) => (by[v[q]] ||= []).push(q)); for (const t in by) { const l = by[t], m = [...l]; const mode = rnd(3); if (mode === 0) m.push(m.shift()); else if (mode === 1) for (let q = m.length - 1; q > 0; q--) { const r = rnd(q + 1); [m[q], m[r]] = [m[r], m[q]]; } else for (let q = 0; q + 1 < m.length; q += 2) [m[q], m[q + 1]] = [m[q + 1], m[q]]; l.forEach((x, q) => { shuffled[x] = m[q]; }); }
  const mid = pick(['', 'g(0);', 'if (q === 3) g(1);', 'if (q & 1) { ' + name.slice(0, 2).map((x, q) => x + ' = ' + step[v[q]](x)).join('; ') + '; }']), tmp = name.map((x, q) => `const T${q} = ${rnd(3) ? name[shuffled[q]] : step[v[q]](name[shuffled[q]])};`).join(' ');
  run('v' + k, `function f(n) { ${name.map((x, q) => `let ${x} = ${init[v[q]](q)};`).join(' ')} for (let q = 0; q < n; q++) { ${tmp} ${mid} ${name.map((x, q) => `${x} = T${q};`).join(' ')} } return [${name.join(', ')}]; }`, calls, [[3], [5]]); }
