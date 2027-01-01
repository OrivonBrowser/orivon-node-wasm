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

S = 606; const DF = [...D, 65504, 65519.99, 65520, 5.960464477539063e-8, 2.980232238769531e-8, 2.9802322387695316e-8, 6.097555160522461e-5, 1.00048828125, 1.00146484375];
const buf = new ArrayBuffer(4096), KA = { I8: Int8Array, U8: Uint8Array, C8: Uint8ClampedArray, I16: Int16Array, U16: Uint16Array, F16: Float16Array, I32: Int32Array, U32: Uint32Array, F32: Float32Array, F64: Float64Array }, A = {}, o = {}, odd = new DataView(new ArrayBuffer(64), 3), big = {}, plain = { SMI: DF.filter((x) => x === (x | 0) && !Object.is(x, -0) && Math.abs(x) < 2 ** 30), DBL: DF.map((x) => x + 0.25), HOLE: [0.5, , -0, , NaN, 7.5], OBJ: DF.map((x, i) => i & 1 ? x : { valueOf () { return x; } }) };
for (const k in KA) { A[k] = new KA[k](DF); o[k] = new KA[k](8); big[k] = new KA[k](new SharedArrayBuffer(512, { maxByteLength: 1024 })); } for (const k in plain) A[k] = plain[k]; const VIEW = 'Int8 Uint8 Int16 Uint16 Int32 Uint32 Float16 Float32 Float64'.split(' ');
const at = ['i', 'i + 1', 'i - 1', '(i + 100000000) | 0', 'i & 7', 'i * 2', '7 - i', 'i >>> 1', 'i / 2', "'' + i"], val = ['a', 'a + 1', 'a * 0.5', '-a', 'a | 0', 'Math.fround(a)', 'a >>> 1', 'Math.f16round(a)']; const all = Object.keys(A), to = Object.keys(o);
globalThis.reset = () => { for (let i = 0; i < 56; i += 8) odd.setFloat64(i, 0); for (const k in o) { o[k].fill(0); big[k].fill(0); } }; %NeverOptimizeFunction(reset);
for (let k = 0; k < 520; k++) { const from = pick(all), t = pick(to), x = pick(at), v = pick(val), w = pick(VIEW), end = pick(['true', 'false', 'i > 5']), idx = pick(at), body = [
  `const a = A.${from}[${x}]; return a;`, `const a = A.${from}[${x}]; o.${t}[i & 7] = ${v}; return o.${t}[i & 7];`, `const a = A.${from}[i], z = ${v}; odd.set${w}(i & 7, z < Infinity || z > 0 ? z : 0, ${end}); return [odd.get${w}(i & 7, ${end}), odd.getInt32(i & 7), odd.getUint32(4, true)];`, `const a = A.${from}[i]; big.${t}[${idx}] = ${v}; return [big.${t}[${idx}], big.${t}.length];`, `let s = 0; for (let q = 0; q < 9; q++) { const a = A.${from}[(i + q) % 40]; s += ${v}; } return s;`, `const a = A.${from}[i]; const l = [${v}, a, 0.5]; l[${idx}] = 5; return [l[0], l[i], l.length, 3 in l];`, `const a = A.${from}[i]; const n = new ${KA[t].name}(4); n[1] = ${v}; n[2] = n[1]; return [n[1], n[2] === n[1], n[0]];`][k % 7];
  run('a' + k, `function f(i) { ${body} }`, [...Array.from({ length: 74 }, (_, i) => [i]), [-1], [0.5], [2 ** 31], [2 ** 32], [-(2 ** 31)], [1e10], [NaN]], Array.from({ length: 16 }, (_, i) => [i + 2]), 8); }
