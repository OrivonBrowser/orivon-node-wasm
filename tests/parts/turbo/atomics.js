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

S = 13; const KA = { I8: Int8Array, U8: Uint8Array, I16: Int16Array, U16: Uint16Array, I32: Int32Array, U32: Uint32Array, B: BigInt64Array, BU: BigUint64Array, F64: Float64Array, C8: Uint8ClampedArray }, o = {}; for (const k in KA) for (const [n, B] of [['', ArrayBuffer], ['s', SharedArrayBuffer]]) o[k + n] = new KA[k](new B(64));
globalThis.reset = () => { for (const k in o) for (let i = 0; i < o[k].length; i++) o[k][i] = k[0] === 'B' ? BigInt(i) * -1234567890123n : i * -77777 - 1; }; %NeverOptimizeFunction(reset); const N64 = [0n, 1n, -1n, 2n ** 63n, -(2n ** 63n), 2n ** 64n - 1n, 123456789012345n, 255n, 256n], ND = [0, 1, -1, 127, 128, 255, 256, 65535, 65536, 0x7fffffff, 0x80000000, 0xffffffff, 0x100000001, 1.9, -1.9, NaN, Infinity, 1e20, -0]; let n = 0;
for (const k in o) for (const op of ['add', 'sub', 'and', 'or', 'xor', 'exchange', 'compareExchange', 'load', 'store']) for (const at of ['i', '3', 'i & 3']) { const big = k[0] === 'B', x = big ? 'BigInt(v)' : 'v', args = op === 'load' ? '' : op === 'compareExchange' ? `, o.${k}[${at}] ${rnd(2) ? '' : big ? '+ BigInt(i & 1)' : '+ (i & 1)'}, ${x}` : ', ' + x;
  run('z' + n++, `function f(i, v) { const r = Atomics.${op}(o.${k}, ${at}${args}); return [r, o.${k}[${at}], o.${k}[1], o.${k}[0]]; }`, (big ? N64 : ND).flatMap((v) => [0, 1, 2, 3, 7, 8, 64, -1].map((i) => [i, v])), (big ? N64 : ND).flatMap((v) => [0, 1, 2, 3].map((i) => [i, v])), 6); }
