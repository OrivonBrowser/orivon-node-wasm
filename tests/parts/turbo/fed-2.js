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

S = 209458;
const K = { smi: [0, 1, -1, 2, 5, 7, 31, 32, 100, 255, 65536, 0x3fffffff, -0x40000000], int: [0, 1, -1, 3, 33, 0x40000000, -0x40000001, 0x7fffffff, -0x80000000, 46341, 65536], uint: [0, 1, 0x7fffffff, 0x80000000, 0xffffffff, 2, 31], safe: [0, 1, -1, 2 ** 31, 2 ** 32, 2 ** 53 - 1, -(2 ** 53) + 1, 2 ** 53 - 2, 4503599627370496, -2147483649, 123456789012], num: [0, -0, 0.5, -1.5, 1e10, NaN, Infinity, -Infinity, 2 ** 53, 5e-324, 2147483648], odd: [0, 1, true, false, null, undefined, 0.5, -1] }, names = Object.keys(K);
const X = [-0, 0.5, NaN, 2 ** 31, -(2 ** 31), 2 ** 32, 2 ** 53, 2 ** 63, '7', true, null, undefined, 0, -1];
const OPS = ['a + b', 'a - b', 'a * b', 'a / b', 'a % b', 'a & b', 'a | b', 'a ^ b', 'a << b', 'a >> b', 'a >>> b', 'a < b', 'a <= b', 'a > b', 'a >= b', 'a == b', 'a === b', 'a != b', '-a', '~a', '+a', '!a', 'a + b + 1', 'a * b - a', '(a + b) - b', 'a++ + b', '--a * b', 'Math.min(a, b)', 'Math.max(a, b)', 'Math.floor(a / b)', 'Math.trunc(a / b)', 'Math.round(a)', 'Math.ceil(a / 2)', 'a + b | 0', 'a - b >>> 0', 'a * b | 0', 'a / b | 0', 'a % b | 0', 'a / b >>> 0', 'Math.max(a, 0) + b', 'Math.imul(a, b)', 'Math.floor(a) & 7'];
const C = ['0', '1', '-1', '2', '3', '-3', '4', '10', '-8', '31', '0x3fffffff', '0x7fffffff', '-0x80000000', '0x80000000', '0xffffffff', '4294967296', '9007199254740991', '0.5'];
const USES = [(e) => `return ${e};`, (e) => `if (${e}) return a; return b;`, (e) => `return (${e}) ? a : 77;`, (e) => `const r = ${e}; return r === r ? r : 'n';`, (e) => `const r = ${e}; return [r, a, b];`, (e) => `let s = 0; for (let k = 0; k < 3; k++) s += ${e}; return s;`, (e) => `let s = 0; for (let k = 0; k < 4; k++) { s = (${e}) + s; if (s > 5) s = s - 1; } return s;`, (e) => `return '' + (${e});`, (e) => `return Object.is(${e}, -0);`, (e) => `return 1 / (${e});`];
for (let k = 0; k < 500; k++) { const ka = pick(names), kb = rnd(3) ? ka : pick(names), op = OPS[k % OPS.length], how = rnd(3), x = how === 1 ? pick(C) : how === 2 ? pick(C) : '';
  let e = op; if (how === 1) e = e.replace(/\bb\b/g, '(' + x + ')'); if (how === 2 && !/\+\+|--/.test(e)) e = e.replace(/\ba\b/g, '(' + x + ')');
  const warm = [], calls = []; for (const a of K[ka]) for (const b of K[kb]) { calls.push([a, b]); if (warm.length < 20 && (a !== 0 || b !== 0)) warm.push([a, b]); } for (const y of X) calls.push([y, K[kb][1]], [K[ka][2], y], [y, y]);
  run('f' + k, `function f(a, b) { ${pick(USES)(e)} }`, calls, rnd(2) ? calls : warm.slice(rnd(4), 6 + rnd(14)), 10); }
