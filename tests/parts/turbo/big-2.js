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
S = 30971726;
const Z = [0n, 1n, -1n, 2n, -2n, 3n, 7n, -7n, 10n, 31n, 32n, 63n, 64n, 65n, 0x7fffffffn, 0x80000000n, -0x80000000n, -0x80000001n, 0xffffffffn, 0x100000000n, 0x100000001n, -0xffffffffn, -0x100000000n, 3037000500n, -3037000500n, 2n ** 53n, 2n ** 53n + 1n, 2n ** 62n, -(2n ** 62n), 2n ** 63n - 2n, 2n ** 63n - 1n, 2n ** 63n, -(2n ** 63n) + 1n, -(2n ** 63n), 2n ** 64n - 1n, 2n ** 64n - 2n];
const BI = new BigInt64Array(Z), BU = new BigUint64Array(Z), o = new BigInt64Array(1), u = new BigUint64Array(1), dv = new DataView(new ArrayBuffer(32)), I32 = new Int32Array([0, 1, -1, 5, 0x7fffffff, -0x80000000, 77]);
const KIND = { bi: ['BI[i]', 'BI[j]', Z.map((_, i) => i)], bu: ['BU[i]', 'BU[j]', Z.map((_, i) => i)], sml: ['i', 'j', Z.filter((x) => x < 2n ** 63n && x > -(2n ** 63n))], any: ['i', 'j', [...Z, 2n ** 70n, -(2n ** 90n) + 5n]] };
const OPS = ['a + b', 'a - b', 'a * b', 'a / b', 'a % b', 'a & b', 'a | b', 'a ^ b', 'a << (b & 63n)', 'a >> (b & 63n)', 'a << 64n', 'a >> 64n', 'a >> 70n', 'a << 33n', 'a >> 31n', '-a', '~a', 'a < b', 'a <= b', 'a > b', 'a >= b', 'a == b', 'a === b', 'a !== b', '(a + b) * b', 'a * b + a', '(a ^ b) - 1n', '(a & 0xffffffffn) * (b & 0xffffffffn)', '((a << 13n) | (I64(a) >> 51n))', 'Number(a) + 1', 'BigInt(Number(I64(a)) | 0) + b', 'a / 7n', 'a % 10n', 'a / -8n', 'a % 8n', 'a * 0x100000001n', 'a == 0n', 'a / 1n', 'a % -1n', 'a / -1n', 'a + 1n', 'a - 1n'];
const I64 = (x) => BigInt.asIntN(64, x);
const USES = [(e) => `return ${e};`, (e) => `return BigInt.asIntN(64, BigInt(${e}));`, (e) => `return BigInt.asUintN(64, BigInt(${e}));`, (e) => `return BigInt.asUintN(32, BigInt(${e}));`, (e) => `return BigInt.asIntN(17, BigInt(${e}));`, (e) => `return BigInt.asIntN(63, BigInt(${e}));`, (e) => `o[0] = BigInt(${e}); return o[0];`, (e) => `u[0] = BigInt(${e}); return u[0] >> 1n;`, (e) => `if (${e}) return a; return b;`, (e) => `return (${e}) ? 1 : 2.5;`, (e) => `dv.setBigInt64(3, BigInt(${e})); return [dv.getUint8(3), dv.getInt32(5), dv.getBigUint64(3, true)];`, (e) => `return Number(BigInt.asIntN(64, BigInt(${e})));`, (e) => `return Number(BigInt.asUintN(64, BigInt(${e})));`, (e) => `let s = a; for (let k = 0; k < 3; k++) s = BigInt.asIntN(64, s + BigInt(${e})); return s;`, (e) => `let s = a, t = b, w = 1; for (let k = 0; k < 5; k++) { const x = s; s = t; t = BigInt.asUintN(64, x + BigInt(${e})); w = w * 3 | 0; } return [s, t, w];`, (e) => `return BigInt.asIntN(64, BigInt(${e})) < BigInt.asIntN(64, b);`];
for (let k = 0; k < 420; k++) { const kind = pick(['bi', 'bu', 'bi', 'bu', 'sml', 'any']), other = rnd(3) ? kind : pick(['bi', 'bu']), [a] = KIND[kind], [, b] = kind === 'sml' || kind === 'any' ? KIND[kind] : KIND[other], l = KIND[kind][2]; let op = OPS[k % OPS.length].replace(/I64\(a\)/g, 'BigInt.asIntN(64, a)').replace(/\ba\b/g, () => rnd(4) ? 'a' : pick(['BigInt.asIntN(64, a)', 'BigInt.asUintN(64, a)', 'BigInt.asUintN(32, a)', 'BigInt.asIntN(8, a)']));
  if (kind === 'any') op = op.replace(/ << /g, ' >> '); const calls = []; for (const x of l) for (let q = 0; q < 8; q++) calls.push([x, l[(l.indexOf(x) * 5 + q * 11 + 1) % l.length]]);
  run('b' + k, `function f(i, j) { const a = ${a}, b = ${b}; ${pick(USES)(op)} }`, calls, rnd(2) ? calls : calls.slice(8, 30), 6); }
