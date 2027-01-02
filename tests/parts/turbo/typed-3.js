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

S = 23757;
const A = { I8: new Int8Array(D), U8: new Uint8Array(D), I16: new Int16Array(D), U16: new Uint16Array(D), I32: new Int32Array(D), U32: new Uint32Array(D), F32: new Float32Array(D), F64: new Float64Array(D) }, kinds = Object.keys(A);
const o = { I8: new Int8Array(1), U8: new Uint8Array(1), C8: new Uint8ClampedArray(1), I16: new Int16Array(1), U16: new Uint16Array(1), I32: new Int32Array(1), U32: new Uint32Array(1), F32: new Float32Array(1), F64: new Float64Array(1) }, T = Array.from({ length: 64 }, (_, i) => i * 3), TD = Float64Array.from(T, (x) => x + 0.5);
const OPS = ['a + b', 'a - b', 'a * b', 'a / b', 'a % b', 'a & b', 'a | b', 'a ^ b', 'a << b', 'a >> b', 'a >>> b', 'Math.imul(a, b)', 'Math.min(a, b)', 'Math.max(a, b)', '(a * b) + a', '(a - b) - b', '(a >>> 0) + (b >>> 0)', '(a | 0) + (b | 0)', '(a | 0) * (b | 0)', '(a | 0) - (b | 0)', '(a | 0) / (b | 0)', '(a | 0) % (b | 0)', '(a >>> 0) / (b >>> 0)', '(a >>> 0) % (b >>> 0)',
  'a < b', 'a <= b', 'a > b', 'a >= b', 'a == b', 'a != b', '!(a < b)', '!(a <= b)', 'a - (b | 0)', '-a', '~a', '-a * b', '(a << 24) >> 24', '(a << 16) >> 16', '(a >>> b) & 255', '(a & b) === 0', '(a & b) !== 0', '((a | 0) + (b | 0) | 0) < 0', 'Math.clz32(a)', '(a >> 8) & 0xff00', '((a << b) | (a >>> (32 - b)))', '((a << 8) & 0xff00ff00) | ((a >>> 8) & 0xff00ff)', 'Math.fround(a) + Math.fround(b)', 'Math.fround(a * b)', 'Math.fround(Math.fround(a) / Math.fround(b))', 'Math.fround(a) < Math.fround(b)', 'Math.abs(a | 0)', 'Math.abs(a) - b', 'Math.sign(a) * b'];
const CONST = ['0', '-0', '1', '-1', '2', '3', '-3', '7', '10', '-10', '8', '16', '31', '32', '33', '255', '256', '65535', '65536', '1000000007', '0x40000000', '-0x40000000', '0x7fffffff', '-0x7fffffff', '-0x80000000', '0x80000000', '0xffffffff', '0x100000000', '0.5', '-1.5', '1e10', 'NaN', 'Infinity', '2 ** 53', '641', '6700417', '-7'];
const USES = [(e) => `return ${e};`, (e) => `return (${e}) | 0;`, (e) => `return (${e}) >>> 0;`, (e) => `if (${e}) return 1; return 2;`, (e) => `return (${e}) ? i : -5;`, (e) => `return T[(${e}) & 63];`, (e) => `return T[${e}];`, (e) => `return TD[${e}];`, (e) => `return !(${e});`, (e) => `return Math.fround(${e});`, (e) => `return (${e}) + 1;`, (e) => `return (${e}) === 0;`, (e) => `return (${e}) ? 0.5 : a;`, (e) => `return [${e}, a, b];`,
  ...Object.keys(o).map((k) => (e) => `o.${k}[0] = ${e}; return o.${k}[0];`)];
const N = D.length, calls = []; for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) calls.push([i, (i * 7 + j * 13 + 1) % N]);
for (let k = 0; k < 500; k++) { const ka = pick(kinds), kb = pick(kinds), how = rnd(5), op = rnd(4) ? OPS[k % OPS.length] : pick(OPS), use = pick(USES);
  let a = `A.${ka}[i]`, b = `A.${kb}[j]`; if (how === 1 || how === 2) b = pick(CONST); if (how === 3) a = pick(CONST);
  run('t' + k, `function f(i, j) { const a = ${a}, b = ${b}; ${use(op)} }`, calls); }
