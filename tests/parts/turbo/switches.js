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
S = 99; const I = Int32Array.from({ length: 32 }, (_, i) => (i - 9) * (i > 20 ? 0x10000000 : 1));
const edge = [0, 1, -1, 2, 5, 10, 63, 64, 65, 255, 1000, -5, -64, 0x3fffffff, 0x40000000, -0x40000000, 0x7fffffff, 0x7ffffffe, -0x80000000, -0x7fffffff, 0xffffffff, 0x80000000, 0.5, -0, NaN];
for (let k = 0; k < 220; k++) { const n = 1 + rnd(40), base = pick([0, 0, 1, -3, 100, -0x80000000, 0x7fffffff - n * 2, -0x40000000, 0x3fffffff - 3]), gap = pick([1, 1, 1, 2, 5, 1000, 1 << 24]), set = new Set(); for (let q = 0; q < n; q++) { const c = base + q * gap; if (Math.abs(c) <= 0x80000000 && c < 0x80000000 && rnd(8)) set.add(c); } if (rnd(3) === 0) set.add(pick([-0x80000000, 0x7fffffff]));
  const cs = [...set]; if (rnd(2)) cs.reverse(); const sel = pick(['x', 'x | 0', 'x >>> 0', '(x | 0) + 1 | 0', 'x & 255', 'I[x & 31]']), body = pick([(q) => `return ${q};`, (q) => `r = r * 3 + ${q}; ${q % 3 ? 'break;' : ''}`, (q) => `r += ${q}.5; ${q % 4 ? 'break;' : ''}`]);
  const c = [...edge, ...cs, ...cs.map((x) => x + 1), ...cs.map((x) => x - 1)].map((x) => [x]); run('w' + k, `function f(x) { let r = 1; switch (${sel}) { ${cs.map((v, q) => `case ${v}: ${body(q)}`).join(' ')} ${rnd(3) ? 'default: r = -r;' : ''} } return r; }`, c, rnd(2) ? c : c.slice(0, 9)); }
