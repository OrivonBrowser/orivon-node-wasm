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
S = 21; const bits = new BigUint64Array([0xfff7fffffff7ffffn, 0x7ff7ffffffffffffn, 0xfff80000deadbeefn, 0x7ff0000000000001n, 0xfff6fffffff6ffffn, 0xfffffffffffffffen, 0x3ff0000000000000n, 0xfff0000000000001n]), F8 = new Float64Array(bits.buffer), F4 = new Float32Array(new Uint32Array([0xffbfffff, 0x7f800001, 0xfffbffff, 0x7fc00000, 0x3f800000, 0xff800001, 0x7fbfffff, 0]).buffer), dv = new DataView(bits.buffer), W8 = new WebAssembly.Global({ value: 'f64', mutable: true }, 0);
const OPS = ['a', 'a * 1', 'a + 0', 'a - 0', '0 + a', 'a / 1', '-a', '- -a', 'a * b', 'Math.abs(a)', 'Math.max(a, a)', 'Math.min(a, 1)', 'Math.floor(a)', 'Math.trunc(a)', 'Math.round(a)', 'Math.sqrt(a)', 'Math.fround(a)', 'i & 1 ? a : -a', 'a * -1', '(a, a)', 'a ** 1', 'Math.sign(a)', 'Math.cbrt(a)', 'a % 3', 'a < 0 ? 1 : a', 'id(a)', 'o.x', 'l[0]'], FROM = ['F8[i]', 'F4[i]', 'dv.getFloat64(i * 8, true)', 'G(i)'], TO = ['const r = [0.5, 1.5]; r[0] = v; return look(r);', 'return look([v, 0.5]);', 'const r = [0.5]; r.push(v); return look(r);', 'const r = [0.5, , 1.5]; r[1] = v; return look(r);', 'const r = new Array(3); r[2] = v; return look(r);', 'const p = { y: 0.5 }; p.y = v; return look([p.y]);', 'return look([1.5, 2.5].map((q) => v));', 'const r = [0.5, 0.25]; r.fill(v); return look(r);', 'const r = [0.5, v].concat([v]); return look(r);', 'let q = v; for (let k = 0; k < 3; k++) q = k === 1 ? v : q; const r = [0.5]; r[0] = q; return look(r);'];
const id = (x) => x; %NeverOptimizeFunction(id); const G = (i) => F8[i]; const look = (r) => { let s = ''; for (let k = 0; k < r.length; k++) s += (k in r) + ' ' + r[k] + ' ' + (r[k] === undefined) + ';'; r.forEach((x) => { s += x; }); return s; }; %NeverOptimizeFunction(look); let n = 0;
for (const op of OPS) for (const from of FROM) for (const to of TO) run('h' + n++, `function f(i) { const a = ${from}, b = F8[i], o = { x: a }, l = [a, 0.5]; const v = ${op}; ${to} }`, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i]));
