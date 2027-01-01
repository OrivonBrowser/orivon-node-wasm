// Flags: --allow-natives-syntax --expose-gc --wasm-wasmfx
// Whatever a program calls just before the end of the stack, or at any place of the engine's stack: it answers as it does with all the stack before it, or throws a RangeError, and the program goes on.
const nested = n => { let a = []; for (let i = 0; i < n; i++) a = [a]; return a; }, chain = n => { let p = { x: 1 }; for (let i = 0; i < n; i++) p = new Proxy(p, {}); return p; }, cons = n => { let s = 'ab'; for (let i = 0; i < n; i++) s = i & 1 ? s + 'cdefghijklmnop' : 'cdefghijklmnop' + s; return s; };
const N = nested(3000), C = chain(3000), J = '['.repeat(3000) + ']'.repeat(3000), S = cons(4000), big = Array.from({ length: 300 }, (_, i) => (i * 7919) % 300), text = 'abc,def;'.repeat(20);
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 9, 2, 0x60, 0, 0, 0x60, 1, 0x7f, 1, 0x7f, 2, 7, 1, 1, 109, 1, 110, 0, 0, 3, 3, 2, 0, 1, 7, 9, 2, 1, 97, 0, 1, 1, 98, 0, 2, 10, 25, 2, 4, 0, 0x10, 0, 0x0b, 18, 0, 0x20, 0, 0x45, 4, 0x7f, 0x41, 0, 5, 0x20, 0, 0x41, 1, 0x6b, 0x10, 2, 0x0b, 0x0b]);
let now = () => { }; const module = new WebAssembly.Module(bytes), wasm = new WebAssembly.Instance(module, { m: { n: () => now() } }).exports, promising = WebAssembly.promising(wasm.b), key = Symbol('k');
class Base { #p = 1; constructor(x) { this.x = x; } get p() { return this.#p; } static { this.s = 5; } } class Derived extends Base { constructor() { super(3); } get q() { return super.p; } }
const works = {
  flat: () => N.flat(Infinity).length, proxies: () => C.x, join: () => String(N).length, parse: () => JSON.parse(J).length, stringify: () => JSON.stringify(N).length, evalNested: () => eval(J).length, regexp: () => new RegExp('('.repeat(700) + 'a' + ')'.repeat(700)).test('a'), cons: () => S.charCodeAt(9) + S.length,
  sort: () => big.slice().sort((a, b) => a - b)[299], sortPlain: () => big.slice().sort()[299], map: () => big.map(x => x + 1).length, replace: () => text.replace(/[a-f]+/g, m => m.toUpperCase()).length, split: () => text.split(/[,;]/).length, matchAll: () => [...text.matchAll(/(a)(b)/g)].length, backtrack: () => /^(a|aa)+$/.test('a'.repeat(20) + 'b'),
  derived: () => new Derived().q + Base.s, bound: () => Function.prototype.bind.call((a, b) => a + b, null, 1)(2), apply: () => Math.max.apply(null, big), spread: () => Math.max(...big), manyArguments: () => ((...a) => a.length)(...big, ...big, ...big), tag: () => String.raw`a${1}b${2}`, generator: () => [...(function* () { yield* [1, 2, 3]; })()].length,
  bigint: () => String(3n ** 500n).length, bigDivide: () => (3n ** 900n / 7n ** 200n) % 1000007n, date: () => new Date(0).toISOString(), number: () => (0.1).toFixed(20) + (1e21).toString(36), template: () => `${{ toString: () => 'x' }}`, sum: () => big.reduce((a, b) => a + b), typed: () => new Float64Array(big).sort()[299], from: () => Uint8Array.from(big, x => x & 7)[299],
  error: () => new Error('e').message, stack: () => new Error('e').stack.length > 5, capture: () => { const o = {}; Error.captureStackTrace(o, works.capture); return typeof o.stack; }, prepare: () => { Error.prepareStackTrace = (e, f) => f.length; try { return typeof new Error('x').stack === 'object'; } finally { Error.prepareStackTrace = undefined; } },
  caught: () => { try { null.x; } catch (e) { return e.message; } }, wasm: () => wasm.b(200), wasmBack: () => { let n = 5; now = () => { if (n--) wasm.a(); }; wasm.a(); return n; }, wasmTrap: () => { try { wasm.b(1e7); } catch (e) { return e.name; } }, instance: () => typeof new WebAssembly.Instance(module, { m: { n: () => 0 } }).exports.a,
  promising: () => { promising(3); return 1; }, module: () => WebAssembly.validate(bytes), clone: () => d8.serializer.deserialize(d8.serializer.serialize({ a: new Map([[1, new Set([2])]]) })).a.get(1).has(2), async: () => { (async () => { await null; })(); return 1; }, newFunction: () => new Function('a', 'return a * ' + 7)(6), regexpNew: () => new RegExp('(x|y)*z' + 1).source,
  json: () => JSON.stringify({ a: [1, { b: 'c' }], d: 1.5 }), reviver: () => JSON.stringify(JSON.parse('{"a":[1,2,{"b":3}]}', (k, v) => typeof v === 'number' ? v + 1 : v)), proxyAll: () => { const p = new Proxy({ a: 1 }, { ownKeys: t => Reflect.ownKeys(t), getOwnPropertyDescriptor: (t, k) => Reflect.getOwnPropertyDescriptor(t, k) }); return Object.keys(p).join(); },
  gc: () => { gc({ type: 'minor' }); return 1; }, weak: () => new WeakMap([[key, 1]]).get(key), localeless: () => 'aBc'.toUpperCase().normalize('NFD'), iterator: () => [1, 2, 3, 4].values().filter(x => x & 1).map(x => x * 2).toArray().join(), using: () => { let n = 0; { using a = { [Symbol.dispose]() { n++; } }; } return n; },
  destructure: () => { const { a: [b, ...c], ...d } = { a: [1, 2, 3], e: 4, f: 5 }; return b + c.length + Object.keys(d).length; }, optional: () => { let n = 0; const o = { valueOf: () => ++n }; return o + o * 2; }, freeze: () => Object.isFrozen(Object.freeze({ a: 1 })), realm: () => Realm.eval(Realm.current(), '1 + 1'),
};
const show = f => { try { return String(f()); } catch (e) { return e instanceof RangeError || e instanceof SyntaxError && /stack|large/i.test(e.message) ? 'RangeError' : 'threw ' + e; } };
Error.stackTraceLimit = 4;
const usual = {}; for (const name in works) usual[name] = show(works[name]);
const wrong = {};
const look = name => { const r = show(works[name]); if (r !== usual[name] && r !== 'RangeError' && usual[name] !== 'RangeError') wrong[name] = `${(wrong[name] ?? '').slice(0, 300)} ${r.slice(0, 200)}`; };
for (const name in works) {
  // From the very end of the stack upwards.
  let left; const end = () => { try { end(); } catch (e) { if (left-- > 0) { look(name); if (left % 8) return; throw e; } } };
  for (left = ['regexp', 'evalNested', 'parse', 'gc', 'instance'].includes(name) ? 60 : 200; left > 0;) { try { end(); } catch { } }
  // From any place of the first two stacks of the engine.
  const down = n => n === 0 ? look(name) : (down(n - 1), 0); const by = ['flat', 'proxies', 'join', 'stringify', 'regexp', 'evalNested', 'parse', 'gc', 'instance'].includes(name) ? 61 : 23;
  for (let n = 0; n < 2600; n += by) down(n);
  print(name, wrong[name] ?? 'right');
}
now = () => { }; print('end', show(() => { const down = n => n === 0 ? 0 : down(n - 1) + 1; return down(5000); }));
