// Flags: --allow-natives-syntax --enable-experimental-regexp-engine
// Tiers: maglev turbofan turbolev default
// Builtins and nodes that only optimized code of a certain shape reaches.
const out = (...a) => print(...a.map((v) => (Object.is(v, -0) ? '-0' : typeof v === 'object' && v ? JSON.stringify(v) : String(v))));
const hot = (name, f, warm, then) => { %PrepareFunctionForOptimization(f); for (const a of warm) try { f(...a); } catch {} %OptimizeFunctionOnNextCall(f); for (const a of warm) try { f(...a); } catch {}
  for (const a of then ?? warm) { let r; try { r = f(...a); } catch (e) { r = e.constructor.name; } out(name, r); } };
class C { constructor(...a) { this.v = a.join(); } }
function fwd() { return new C(...arguments).v; }
class D extends C { constructor() { super(...arguments); } }
hot('forward', fwd, [[1, 2], [3]]); hot('derived', (a, b) => new D(a, b).v, [[1, 2], ['x', 3]]);
hot('tonumber', (x) => +(x), [['1'], [null], [undefined], [true], ['0x10']], [['1.5'], [null], [undefined], [false], [''], [' 7 ']]);
hot('tonumber2', (a, i) => Math.abs(a[i]) + (a[i] - 0), [[['1', null, undefined, true], 0], [['1', null, undefined, true], 1], [['1', null, undefined, true], 2], [['1', null, undefined, true], 3]]);
hot('lower', (s) => String.prototype.toLowerCase.call(s), [['A'], ['bC']], [['Ab'], [null], [undefined]]);
hot('indexof', (s) => String.prototype.indexOf.call(s, 'b'), [['abc'], ['b']], [['ab'], [null]]);
hot('dv', (d, i) => d.getInt16(i), [[new DataView(new ArrayBuffer(8)), 0]], [[new DataView(new ArrayBuffer(8)), 6], [new DataView(new ArrayBuffer(8)), 7], [new DataView(new ArrayBuffer(8)), -1]]);
{ const b = new ArrayBuffer(8), d = new DataView(b); const g = (i) => d.getInt8(i); hot('dvdet', g, [[0], [1]]); b.transfer(); hot('dvdet2', g, [[0]]); try { out(g(0)); } catch (e) { out(e.constructor.name); } }
hot('dvtype', (d) => DataView.prototype.getInt8.call(d, 0), [[new DataView(new ArrayBuffer(1))]], [[{}]]);
const dict = [1, 2]; dict[100000] = 3; hot('join', (a) => a.join('').length, [[dict]]); out(dict.join('-').length, [dict, dict].toString().length);
class Sub extends Array {} for (let i = 0; i < 3; i++) out('subarray', Reflect.construct(Array, [], Sub).length, Reflect.construct(Array, [], class extends Array {}).concat(1.5, {}).length, new Sub().length, new (class extends Array {})().push(1.5));
hot('arraynew', () => [Array().length, new Array().push(1.5), new Sub().length], [[]]);
hot('typeofeval', (s) => { eval(s); return [typeof notThere, typeof Math, typeof x1]; }, [['var x1 = 1'], ['var q = 2']]);
globalThis.gg = 3; hot('lookup', (s) => { eval(s); return [gg, typeof gg]; }, [['1'], ['var zz']], [['var gg = 9'], ['1']]);
const sw = new String('wrap'); hot('unwrap', (s) => s + 'x' + s, [[sw], [new String('b')]], [[sw], ['prim']]);
hot('strwrap', (s) => `${s}|` + s.length, [['a'], [new String('bb')]], [[new String('c')], ['dd'], [5]]);
hot('ne', (a, b) => a !== b, [[{}, {}], [dict, dict], [null, undefined]], [[dict, dict], [{}, {}], ['a', 'a'], [1.5, 1.5], [NaN, NaN]]);
const box = { d: -0 }; box.d = -0; hot('same', (v) => { box.d = v; return Object.is(box.d, v); }, [[-0]], [[-0], [0], [NaN]]);
class K { static z = 1.5; } const k = new K(); k.q = 1.5; hot('constfield', (v) => { k.q = v; return k.q; }, [[1.5]], [[1.5], [2.5], [-0]]);
const holey = [1.5, , 3, -0, 4294967295, 2 ** 31]; hot('hsmi', (i) => { const v = holey[i]; const a = [0, 1]; a[0] = v; return a; }, [[0], [2], [0]]);
const smis = [1, 2, 3]; hot('tosmi', (i) => { smis[0] = holey[i]; return smis[0]; }, [[2], [2]], [[2], [0], [1], [3], [4]]);
hot('idx', (a, i) => a[holey[i]], [[smis, 2], [smis, 2]], [[smis, 2], [smis, 1], [smis, 3]]);
hot('shift', (i) => (holey[i] >>> 0) + (holey[i] | 0), [[2], [4]], [[0], [1], [2], [3], [4], [5]]);
hot('u32', (i) => { const t = new Uint32Array(2); t[0] = holey[i]; return new Array(t[0] & 7).length + 'abc'.charCodeAt(holey[i] >>> 31); }, [[2]], [[4], [1]]);
hot('gc', () => { const o = { p: [1.5] }; %MajorGCForCompilerTesting(); return o.p[0]; }, [[]]);
hot('destr', (x) => { const [a, b] = x; return [a, b]; }, [['ab'], [new Set([1, 2])], [new Map([[1, 2], [3, 4]])], [[1, 2]]]);
hot('spreadlit', (x, y) => [...x, y], [[[1], 2], [['a'], 1.5], [[1.5], {}], [new Set([7]), 'z'], ['st', null], [[, 1], 2]]);
hot('bigliteral', () => ({ a: 1, b: [1, 2, { c: 3 }], d: { e: { f: 1.5 } }, __proto__: null }), [[]]);
hot('emptyfn', () => [Function.prototype(), Function.prototype.call(), Reflect.apply(Function.prototype, 1, [2])], [[]]);
hot('linear', () => [/a+b/.linear, /a+b/l.linear, /a+b/l.exec('xaab')[0]], [[]]);
for (const lazy of [0, 1, 2]) {
  let n = 0, h; const poke = () => { if (n++ === lazy) %DeoptimizeFunction(h); };
  const it = { [Symbol.iterator]() { let i = 0; return { next() { poke(); return { done: i >= 4, value: i++ }; } }; } };
  h = () => { let s = ''; for (const v of it) s += v; const [a, b] = it; return s + a + b; }; %PrepareFunctionForOptimization(h); n = 99; h(); h(); %OptimizeFunctionOnNextCall(h); h(); n = 0; out('forof', h());
  h = () => { const o = { get [Symbol.iterator]() { poke(); return it[Symbol.iterator]; } }; let s = ''; for (const v of o) s += v; return s; }; %PrepareFunctionForOptimization(h); n = 99; h(); h(); %OptimizeFunctionOnNextCall(h); h(); n = 0; out('getiter', h());
}
for (let i = 0; i < 3; i++) out(Intl.v8BreakIterator.supportedLocalesOf('en'), new Intl.v8BreakIterator('en').resolvedOptions().locale);
for (let i = 0; i < 3; i++) out(typeof Temporal.Now.instant(), typeof Temporal.Now.timeZoneId(), typeof Temporal.Now.plainDateTimeISO(), typeof Temporal.Now.zonedDateTimeISO(), typeof Temporal.Now.plainDateISO(), typeof Temporal.Now.plainTimeISO());
