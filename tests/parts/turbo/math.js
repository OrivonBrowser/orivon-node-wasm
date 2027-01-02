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
const D = [0, -0, 1, -1, 2, -2, 3, 7, -7, 31, 32, 33, 63, 64, 127, 128, -128, -129, 255, 256, 32767, 32768, -32768, 65535, 65536, 46341, -46341, 0x3fffffff, 0x40000000, -0x40000000, -0x40000001, 0x7ffffffe, 0x7fffffff, 0x80000000, -0x7fffffff, -0x80000000, -0x80000001, 0xfffffffe, 0xffffffff, 0x100000000, 0x100000001, -0x100000000,
  0.5, -0.5, 1.5, 2.5, -1.5, -2.5, 0.1, -0.9999999999999999, 0.49999999999999994, 2147483646.5, 2147483647.5, -2147483648.5, -2147483648.9, 4294967295.5, 1e10, -1e10, 2 ** 52, 2 ** 52 + 0.5, 2 ** 53 - 1, 2 ** 53, -(2 ** 53) + 1, -(2 ** 53), 2 ** 62, 2 ** 63, -(2 ** 63), 2 ** 63 + 2048, 2 ** 64, -(2 ** 64), 2 ** 64 + 4096, 1e19, 2 ** 84 + 2 ** 40, 1.5e300, 5e-324, 2.2250738585072014e-308, 1.1754943508222875e-38, 1e-45, 3.4028234663852886e38, 3.4028235677973366e38, 1.7976931348623157e308, Infinity, -Infinity, NaN];
const I = D.filter((x) => Number.isInteger(x) && Math.abs(x) <= 2 ** 32);

const A = { F64: new Float64Array([...D, 709.78, 710, -745.2, 1e-10, 0.7853981633974483, 1.5707963267948966, 3.141592653589793, 1e22, 2 ** 1023, 0.9999999999999999, 1.0000000000000002, -1e-300, 8388607.5, 8388608.5, 4503599627370495.5, 4503599627370497.5, -0.2]), F32: new Float32Array(D), I32: new Int32Array(D), U32: new Uint32Array(D) };
const U = 'abs acos acosh asin asinh atan atanh cbrt ceil clz32 cos cosh exp expm1 floor fround f16round log log1p log10 log2 round sign sin sinh sqrt tan tanh trunc'.split(' '), B = 'atan2 imul max min pow hypot'.split(' ');
const wrap = [(e) => e, (e) => `Math.fround(${e})`, (e) => `(${e}) | 0`, (e) => `(${e}) >>> 0`, (e) => `(${e}) < 1 ? 7 : a`, (e) => `[${e}, a * 2]`, (e) => `1 / (${e})`]; let n = 0;
// The last digit of a power is the C library's, and Linux's is another.
const near = (r) => typeof r === 'number' ? Number(r.toPrecision(14)) : Array.isArray(r) ? r.map(near) : r;
for (const m of U) for (const k in A) for (const w of wrap) { if (k !== 'F64' && rnd(3)) continue; run('m' + n++, `function f(i) { const a = A.${k}[i]; return ${w(`Math.${m}(a)`)}; }`, Array.from(A[k], (_, i) => [i])); }
for (const m of [...B, '**', '%', '/']) for (const k in A) for (const l in A) for (const w of wrap) { if (rnd(6)) continue; const c = []; for (let i = 0; i < A[k].length; i++) for (let j = 0; j < 9; j++) c.push([i, (i * 3 + j * 10) % A[l].length]); run('m' + n++, `function f(i, j) { const a = A.${k}[i], b = A.${l}[j]; return ${w(m.length < 3 ? `(a ${m} b)` : `Math.${m}(a, b)`)}; }`, c, c, 4, /pow|\*/.test(m) ? near : undefined); }
