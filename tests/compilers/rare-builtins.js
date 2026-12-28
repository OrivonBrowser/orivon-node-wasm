// Flags: --allow-natives-syntax --expose-gc
// Builtins that V8's own tests do not reach: each is called by the smallest program that gets there, from the interpreter and from optimized code.
const say = (name, ...v) => print(name, ...v.map((x) => typeof x === "bigint" ? x + "n" : Object.is(x, -0) ? "-0" : typeof x === "object" && x !== null ? JSON.stringify(x) : String(x)));
const caught = (f) => { try { return f(); } catch (e) { return e.name + ": " + e.message; } };
// {f} after it is optimized, and after an argument it was not optimized for.
function hot(f, ...args) { %PrepareFunctionForOptimization(f); f(...args); const first = f(...args); %OptimizeFunctionOnNextCall(f); const second = f(...args); return String(first) === String(second) ? first : `${first} but optimized ${second}`; }

console.log("log"); console.dir({ a: 1 }); console.dirxml("x"); console.table([1]); console.group("g"); console.groupCollapsed("h"); console.groupEnd(); console.groupEnd(); console.count("c"); console.count("c"); console.countReset("c"); console.count("c"); console.clear();
say("console", typeof console.context, caught(() => typeof console.context("n").log));

say("Error.isError", Error.isError(new TypeError("x")), Error.isError({ __proto__: Error.prototype }), Error.isError(1));
say("Atomics.pause", caught(() => Atomics.pause()), caught(() => Atomics.pause(3)), caught(() => Atomics.pause("a")));
{ let closed = 0; const it = { __proto__: Iterator.prototype, return() { closed++; return {}; } }; it[Symbol.dispose](); say("Iterator dispose", closed, caught(() => Iterator.prototype[Symbol.dispose].call({ return: 5 }))); }

// Array functions whose callback throws the optimized code away between two elements.
for (const [name, call] of Object.entries({
  find: (a, f) => a.find(f), findIndex: (a, f) => a.findIndex(f), findLast: (a, f) => a.findLast?.(f), some: (a, f) => a.some(f), every: (a, f) => a.every(f), map: (a, f) => a.map(f), filter: (a, f) => a.filter(f), forEach: (a, f) => a.forEach(f), reduce: (a, f) => a.reduce((s, v, i) => s + f(v, i), 0), reduceRight: (a, f) => a.reduceRight((s, v, i) => s + f(v, i), 0) })) {
  const run = new Function("a", "f", `return (${call})(a, f);`), make = new Function("deopt", `let n = 0; const g = function (a) { return CALL; }; return g;`.replace("CALL", `(${call})(a, (v) => { if (deopt.at === v) { %DeoptimizeFunction(g); deopt.said.push(v); } return v === 4; })`));
  const deopt = { at: -1, said: [] }, g = make(deopt), a = [1, 2, 3, 4, 5];
  %PrepareFunctionForOptimization(g); g(a); g(a); %OptimizeFunctionOnNextCall(g); g(a); deopt.at = 2; const lazily = g(a); say("lazy deopt in " + name, lazily, deopt.said, run(a, (v) => v === 4)); }
{ // The array that map makes comes from a constructor that throws the code away before the first element.
  let g, at = false; class Own extends Array { static get [Symbol.species]() { if (at) %DeoptimizeFunction(g); return Array; } }
  g = (a) => a.map((v) => v + 1); const a = Own.from([1, 2, 3]); %PrepareFunctionForOptimization(g); g(a); g(a); %OptimizeFunctionOnNextCall(g); g(a); at = true; say("species of map", g(a));
}
{ const big = [5n, -7n, 2n ** 70n, -(2n ** 65n), 0n]; const ops = { shl: (a, b) => a << b, shr: (a, b) => a >> b, ge: (a, b) => a >= b, gt: (a, b) => a > b, lt: (a, b) => a < b, le: (a, b) => a <= b, eq: (a, b) => a == b, and: (a, b) => a & b, or: (a, b) => a | b, xor: (a, b) => a ^ b, mul: (a, b) => a * b, div: (a, b) => a / b, mod: (a, b) => a % b, sub: (a, b) => a - b, add: (a, b) => a + b, neg: (a) => -a, not: (a) => ~a, low: (a, b) => BigInt.asUintN(64, a * b), signed: (a, b) => BigInt.asIntN(64, a << b), asr: (a, b) => BigInt.asIntN(64, BigInt.asIntN(64, a) >> b) };
  for (const [name, f] of Object.entries(ops)) say("BigInt " + name, ...big.map((a) => caught(() => hot(f, a, 3n))), caught(() => f(1n, 2n ** 31n)), caught(() => f(1n, 1))); }
{ // Stores into the arguments of a sloppy function, with every way an array may take one.
  const store = (o, k, v) => { o[k] = v; return o[k]; }; function args(a, b) { return arguments; } function mapped(a, b, k, v) { arguments[k] = v; return [a, b, arguments[k], arguments.length].join(); }
  // Without feedback no store has a handler. Each kind has a function of its own, so that it sees that kind alone.
  const alone = (f) => { const g = (0, eval)("(" + f + ")"); %EnsureFeedbackVectorForFunction(g); return g; }; %EnsureFeedbackVectorForFunction(store); %EnsureFeedbackVectorForFunction(mapped);
  for (const [name, make] of Object.entries({ mapped: () => args(1, 2), literal: () => [1, 2, 3], doubles: () => [1.5, 2.5], objects: () => ["a", "b"], bytes: () => new Uint8Array(4), floats: () => new Float32Array(4), grows: () => new Uint8Array(new ArrayBuffer(4, { maxByteLength: 64 })), string: () => new String("ab"), slow: () => { const o = [1, 2]; o[1e6] = 1; return o; } }))
    for (const [how, keys] of Object.entries({ inside: [0, 1, 0, 1], end: [2, 2, 2, 2], outside: [9, 9, 30, 9], mixed: [0, 2, 0, 9, -1, "x"], far: [1e5, 1e5, 1e5] })) for (const v of [7, 1.25, "s"]) { const f = alone(store); say(`store ${name} ${how} ${v}`, keys.map((k) => { const o = make(); return [String(f(o, k, v)), o.length].join("/"); }).join(" ")); }
  for (const k of [0, 0, 1, 1, 2, 5, 5, -1, 1e6]) say("arguments " + k, store(args(1, 2), k, 9), mapped(1, 2, k, 8));
  const grow = (o, k, v) => { o[k] = v; return o.length; }; const cow = () => [1, 2, 3]; for (const k of [0, 1, 3, 4, 4, 40, "x"]) say("grow " + k, grow(args(1, 2), k, 3), grow(cow(), k, 1.5), grow(cow(), k, "s"), grow(new Uint8Array(4), k, 7), JSON.stringify(cow())); }
{ // How an array begins, by what its site has seen.
  const none = () => new Array(), one = (n) => new Array(n), many = (...v) => new Array(...v), three = (a, b, c) => new Array(a, b, c);
  for (const kind of [1, 1.5, "s"]) for (const f of [() => { const a = none(); a.push(kind); return a; }, () => { const a = one(3); a[0] = kind; return a; }, () => many(kind, kind), () => three(kind, 1, 2), () => Reflect.construct(Array, [kind, kind]), () => Array(3).fill(kind), () => { class A extends Array {} const a = new A(); a[1] = kind; return a; }, () => { class B extends Array {} const a = new B(2); a[0] = kind; return a; }, () => { class C extends Array {} return new C(kind, kind, 1); }]) { f(); f(); say("array of " + kind, f()); }
  say("array length", caught(() => one(-1)), caught(() => one(1.5)), one(2 ** 20).length); }
{ const f = () => { with ({}) { return typeof missing + typeof present; } }, g = (0, eval)(`(function (c) { eval(c); return () => typeof missing + typeof present + typeof Array; })`)(""); globalThis.present = 1; say("typeof global", hot(f), hot(g));
  const m = (0, eval)(`(function (c) { eval(c); const inner = () => typeof missing + typeof present; return [inner, () => inner() + 1]; })`)(""); for (const h of m) { %PrepareFunctionForOptimization(m[0]); %PrepareFunctionForOptimization(h); h(); h(); %OptimizeMaglevOnNextCall(h); say("typeof global, Maglev", h()); } }
{ // A field that has held one value is a constant until another is stored.
  const init = (v) => ({ d: v, s: 1 }), set = (o, v) => { o.d = v; return o.d; }, one = init(1.5); init(2.5); %PrepareFunctionForOptimization(set); set(one, 1.5); set(one, 1.5); %OptimizeFunctionOnNextCall(set); say("constant field", set(one, 1.5), set(one, NaN), set(one, -0), set(one, 3)); }
{ const own = { v: 1 }; Object.defineProperty(globalThis, "slowly", { get() { return own.v; }, set(v) { own.v = v * 2; }, configurable: true }); const put = (0, eval)("(v) => { slowly = v; return slowly; }"); %EnsureFeedbackVectorForFunction(put); say("global with a setter", put(1), put(2), put(3)); let shape = (0, eval)("(v) => { made = v; return made; }"); globalThis.made = 0; %EnsureFeedbackVectorForFunction(shape); say("global", shape(1), shape(2.5), shape("s"), shape({})); }
for (const tier of ["Maglev", "TurboFan"]) { // The conversion of the argument throws the code away that waits for it.
  const f = (0, eval)("(a) => Math.clz32(a)"), odd = { valueOf() { %DeoptimizeFunction(f); return 5; } }; %PrepareFunctionForOptimization(f); f(1.5); f("3"); f(odd); if (tier === "Maglev") %OptimizeMaglevOnNextCall(f); else %OptimizeFunctionOnNextCall(f); f(1.5); say("clz32, left by " + tier, f(odd), f(8)); }
{ const f = (a) => Math.clz32(a), odd = { valueOf() { return 5; } }; %PrepareFunctionForOptimization(f); f(1); f(3); %OptimizeMaglevOnNextCall(f); f(1); say("clz32", f(7), f(odd), f("9"), f(-1), f(0.5)); }
{ const re = /abc/, sticky = /b/y, g = /a/g; const f = (s) => re.exec(s)?.index; say("atoms", hot(f, "zzabc"), hot(f, "zz"), hot(() => { sticky.lastIndex = 1; return sticky.test("abc") + "," + sticky.lastIndex; }), hot(() => [...("banana".matchAll(g))].map((m) => m.index)), "xabc".search(re)); }
{ class S extends Set {} const own = new Set([1, 2]); own[Symbol.iterator] = function* () { yield 7; }; say("spread", [...own], [...new S([3])], ((...v) => v)(...own), [..."a\u{1F600}b"].length, new Map([...new Map([[1, 2]])]).size, Math.max(...own), caught(() => [...{ [Symbol.iterator]: 5 }])); }
{ const site = (() => { const old = Error.prepareStackTrace; Error.prepareStackTrace = (e, s) => s; const s = new Error().stack; Error.prepareStackTrace = old; return s; })()[0]; say("call site", typeof site.getScriptHash(), site.getScriptHash().length, site.getScriptNameOrSourceURL().split("/").pop(), site.getLineNumber() > 1, site.isAsync(), site.getPosition() > 0, site.getEnclosingLineNumber() > 0); }
{ const d = new Intl.DurationFormat("en", { style: "short" }), o = d.resolvedOptions(); say("Intl", o.style, o.locale, Intl.DurationFormat.supportedLocalesOf(["en", "xx"]), d.format({ hours: 1, minutes: 2 })); if (Intl.v8BreakIterator) { const b = new Intl.v8BreakIterator("en"); b.adoptText("two words"); say("break", b.first(), b.next(), b.current(), b.breakType()); } }

{ const f = (x) => BigInt(x); say("BigInt()", hot(f, 5), hot(f, 2 ** 60), hot(f, "12"), hot(f, true), caught(() => f(1.5)), caught(() => f(undefined)), hot((x) => BigInt(x + 0.5 | 0) * 3n, 7)); }
{ // A function made by the program around V8, called with receivers of any kind.
  const own = [{}, [], 1, "s", new Map(), function () { }, Object.create(null), new Proxy({}, {}), globalThis, null]; for (const [name, api] of [["version", globalThis.version], ["performance.now", performance.now], ["Realm.current", Realm.current]]) { const call = (0, eval)("(f, r) => f.call(r)"), one = (0, eval)("(f) => (r) => f.call(r)")(api), as = (0, eval)("(o) => o.api()"), kind = (f) => { try { return typeof f(); } catch (e) { return e.name; } };
    for (const f of [one, (r) => call(api, r)]) { %PrepareFunctionForOptimization(call); %PrepareFunctionForOptimization(f); own.forEach((r) => kind(() => f(r))); own.forEach((r) => kind(() => f(r))); const before = own.map((r) => kind(() => f(r))); for (const tier of [0, 1]) { if (tier) %OptimizeFunctionOnNextCall(f); else %OptimizeMaglevOnNextCall(f); const after = own.map((r) => kind(() => f(r))); say(name, tier, before.join() === after.join(), after); } }
    const holders = own.slice(0, 1).concat({ a: 1 }, { b: 2, c: 1 }, [1], new Map(), new Set(), new Date(0)).map((o) => (o.api = api, o)); %PrepareFunctionForOptimization(as); for (let i = 0; i < 3; i++) holders.forEach((o) => kind(() => as(o))); %OptimizeFunctionOnNextCall(as); say(name + " as a method", holders.map((o) => kind(() => as(o)))); } }
{ // An import that takes a vector, which JavaScript has not: the call throws, from each tier.
  const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 8, 2, 0x60, 1, 0x7b, 0, 0x60, 0, 0, 2, 7, 1, 1, 101, 1, 102, 0, 0, 3, 2, 1, 1, 7, 5, 1, 1, 103, 0, 1, 10, 24, 1, 22, 0, 0xfd, 12, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0x10, 0, 0x0b]);
  const { g } = new WebAssembly.Instance(new WebAssembly.Module(bytes), { e: { f() { return 1; } } }).exports; for (let i = 0; i < 3; i++) say("a vector to JavaScript", caught(g)); }
// Those that answer later.
const later = async (name, f) => { let r; try { r = await f(); } catch (e) { r = "rejected " + (e?.name ?? e) + " " + (e?.message ?? ""); } return [name, r]; };
Promise.all([
  later("Promise.try", async () => [await Promise.try((a) => a + 1, 2), await Promise.try(() => { throw 5; }).catch((e) => "c" + e)]),
  later("fromAsync", () => Array.fromAsync([1, Promise.resolve(2)], (v) => v * 2)), later("fromAsync, rejected element", () => Array.fromAsync({ length: 2, 0: 1, 1: Promise.reject(new Error("e1")) })),
  later("fromAsync, rejected iterable", () => Array.fromAsync({ async *[Symbol.asyncIterator]() { yield 1; throw new Error("e2"); } })), later("fromAsync, rejected map", () => Array.fromAsync([1, 2], async (v) => { throw new Error("e3"); })), later("fromAsync, next rejects", () => Array.fromAsync({ [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error("e4")) }) })),
  later("return of an ended generator", async () => { const g = (async function* () { yield 1; })(); await g.next(); await g.next(); return [await g.return(3), await g.return(Promise.reject(new Error("e5"))).catch((e) => e.message)]; }),
  later("return of a generator not begun", async () => { const g = (async function* () { yield 1; })(); return g.return(Promise.reject(new Error("e6"))).catch((e) => e.message); }),
  later("AsyncDisposableStack", async () => { const s = new AsyncDisposableStack(), seen = []; s.defer(() => { seen.push(1); }); s.defer(() => Promise.reject(new Error("e7"))); s.defer(async () => { seen.push(2); }); s.adopt(4, async (v) => { seen.push(v); }); try { await s.disposeAsync(); } catch (e) { seen.push(e.message); } return [seen, s.disposed]; }),
]).then((all) => { for (const [n, r] of all) say(n, r); });
