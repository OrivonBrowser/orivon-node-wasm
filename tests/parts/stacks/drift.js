// Flags: --allow-natives-syntax --expose-gc --wasm-wasmfx
// Tiers: ignition sparkplug maglev turbofan
// The count of the stack after thousands of caught exceptions of each kind of recursion: builtins that cannot go on on another stack must go exactly as deep as before.
const hasWasm = typeof WebAssembly === 'object';
const nested = [[]]; for (let i = 1; i < 3000; i++) nested.push([nested[i - 1]]);
const proxies = [{ x: 1 }]; for (let i = 1; i < 3000; i++) proxies.push(new Proxy(proxies[i - 1], {}));
const deepest = works => { let low = 0, high = 2999; while (low < high) { const mid = (low + high + 1) >> 1; let ok; try { works(mid); ok = true; } catch (e) { if (!(e instanceof RangeError)) throw e; ok = false; } if (ok) low = mid; else high = mid - 1; } return low; };
const probe = () => { const l = Error.stackTraceLimit; Error.stackTraceLimit = 0; const r = [deepest(n => nested[n].flat(Infinity)), deepest(n => proxies[n].x), deepest(n => String(nested[n]))]; Error.stackTraceLimit = l; return r; };
// From the first array with a constructor of its own on, `flat` asks each array for one and takes more of the stack: one of the kinds below makes such an array, so there is one before the first measure.
{ const a = [1]; a.constructor = { get [Symbol.species]() { return Array; } }; a.slice(); }
for (let i = 0; i < 3; i++) probe();
const first = probe();
const kinds = {
  plain: f => f(), construct: f => new (class { constructor() { this.v = f(); } })().v, map: f => [1].map(() => f())[0], sort: f => [2, 1].sort(() => f()), getter: f => ({ get x() { return f(); } }).x, proxyGet: f => new Proxy({}, { get() { return f(); } }).x,
  proxyApply: f => new Proxy(() => 0, { apply() { return f(); } })(), toString: f => '' + { toString() { return f(); } }, valueOf: f => 1 * { valueOf() { return f(); } }, replace: f => 'a'.replace('a', () => f()), replaceRegExp: f => 'aa'.replace(/a/g, () => f()),
  json: f => JSON.stringify({ toJSON() { return f(); } }), reviver: f => JSON.parse('[1]', () => f()), iterator: f => [...{ [Symbol.iterator]() { return f(); } }], generator: f => [...(function* () { yield f(); })()], evals: f => eval('f()'), apply: f => Reflect.apply(f, null, []),
  bound: f => f.bind(null)(), reduce: f => [1, 2].reduce(() => f()), typedSort: f => new Int8Array([2, 1]).sort(() => f()), spread: f => Math.max(...[f()]), finals: f => { try { return f(); } finally { finals++; } }, rethrow: f => { try { return f(); } catch (e) { throw e; } },
  instance: f => 1 instanceof { [Symbol.hasInstance]() { return f(); } }, define: f => Object.defineProperty({}, 'a', { get value() { return f(); } }), keys: f => Object.keys(new Proxy({}, { ownKeys() { f(); return []; } })), flatMap: f => [1].flatMap(() => f()), clone: f => d8.serializer.serialize({ get x() { return f(); } }),
  join: f => [{ toString() { return f(); } }, 1].join(), from: f => Array.from([1], () => f()), concat: f => ''.concat({ toString() { return f(); } }), split: f => 'a'.split({ [Symbol.split]() { return f(); } }), match: f => /a/[Symbol.match].call({ get flags() { return f(); }, exec() { } }, 'a'), derive: f => new (class extends (class { constructor() { f(); } }) { })(),
  accessor: f => { const o = {}; Object.defineProperty(o, 'v', { set() { f(); } }); o.v = 1; }, date: f => new Date({ [Symbol.toPrimitive]() { return f(); } }), bigint: f => BigInt({ valueOf() { return f(); } }), mapEach: f => new Map([[1, 1]]).forEach(() => f()), species: f => { const a = [1]; a.constructor = { get [Symbol.species]() { return f(); } }; return a.slice(); },
  weakref: f => Object.groupBy([1], () => f()), iter: f => [1].values().map(() => f()).toArray(), template: f => String.raw({ raw: { get length() { return f(); } } }), regexpNew: f => new RegExp({ [Symbol.match]: 1, get source() { return f(); } }),
};
if (hasWasm) {
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 2, 7, 1, 1, 109, 1, 110, 0, 0, 3, 3, 2, 0, 0, 7, 9, 2, 1, 97, 0, 1, 1, 98, 0, 2, 10, 11, 2, 4, 0, 0x10, 0, 0x0b, 4, 0, 0x10, 2, 0x0b])), { m: { n: () => now() } }).exports;
  let now; kinds.wasm = f => { now = f; wasm.a(); }; kinds.wasmAlone = () => wasm.b(); let turns = 0; kinds.promising = f => { if (++turns % 12 === 0) (function over() { over(); })(); WebAssembly.promising(wasm.a)().catch(() => 0); f(); };
}
let finals = 0; const about = (a, b) => Math.abs(a - b) <= Math.max(3, b / 50);
for (const kind in kinds) {
  const step = kinds[kind], endless = () => step(endless); let wrong = 0;
  for (let i = 0; i < (kind === 'promising' ? 3 : 12); i++) { try { endless(); if (kind !== 'promising') wrong++; } catch (e) { if (!(e instanceof RangeError)) { wrong++; if (wrong === 1) print(kind, e); } } }
  const now = probe(); print(kind, wrong, now.every((v, i) => about(v, first[i])) ? 'as deep as before' : `was ${first}, is ${now}`);
}
// Exceptions that are no RangeError, from each depth of the first stacks.
const down = (n, f) => n === 0 ? f() : down(n - 1, f) + 1;
for (let n = 0; n < 4000; n += 9) { try { down(n, () => { throw n; }); } catch (e) { if (e !== n) print('another', e); } }
print('thrown', probe().every((v, i) => about(v, first[i])) ? 'as deep as before' : `was ${first}, is ${probe()}`);
