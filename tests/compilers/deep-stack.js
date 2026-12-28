// Flags: --allow-natives-syntax --expose-gc
// Calls deeper than one stack of the engine's holds: they go on on another (patch 0940), and nothing of a program may see where.
const depth = 6000;
const sum = n => n === 0 ? 0 : n + sum(n - 1);
print('arrow', sum(depth));
function through(n, f) { return n === 0 ? f() : through(n - 1, f) + 1; }
print('the caught error of the bottom', (() => { try { through(depth, () => { throw new Error('low'); }); } catch (e) { return e.message + ' ' + e.stack.split('\n').length; } })());
print('who called', through(depth, () => (new Error('x').stack.match(/through/g) || []).length > 5 ? 1 : 0) - depth);
// An exception that is caught half way up, and finally blocks on the way.
let finals = 0;
function half(n) { if (n === 0) throw 7; if (n === depth / 2) { try { return half(n - 1); } catch (e) { return e; } } try { return half(n - 1); } finally { finals++; } }
print('half', half(depth), finals);
// The garbage collector finds what the frames of every stack hold.
function hold(n) { const o = { n }; if (n === 0) { gc(); return 0; } const r = hold(n - 1); return r + (o.n === n ? 1 : 0); }
print('held', hold(depth));
// Constructors, spread, bound functions, Reflect and callbacks of builtins.
class Node_ { constructor(n) { this.next = n === 0 ? null : new Node_(n - 1); } }
let length = 0; for (let n = new Node_(4000); n; n = n.next) length++;
print('constructed', length);
function many(n, ...rest) { return n === 0 ? rest.length : many(n - 1, ...rest, n % 1000 === 0 ? n : 0).valueOf(); }
print('arguments', through(4000, () => many(20)) - 4000);
const mapped = n => n === 0 ? 0 : [n].map(x => mapped(x - 1) + 1)[0];
print('map', mapped(1200));
const applied = n => n === 0 ? 0 : Reflect.apply(applied, null, [n - 1]) + 1;
print('apply', applied(2500));
// The same function at each tier, called at every depth.
function add(a, b) { return a + b; }
function walk(n) { return n === 0 ? 0 : add(walk(n - 1), 1); }
%PrepareFunctionForOptimization(walk); walk(10);
%OptimizeMaglevOnNextCall(walk); print('maglev', walk(depth));
%PrepareFunctionForOptimization(walk); walk(10);
%OptimizeFunctionOnNextCall(walk); print('turbofan', walk(depth));
// Optimised code that is thrown away while its frames are on several stacks.
let shape = { v: 1 };
function reads(o, n) { if (n === 0) { shape.__proto__ = { w: 2 }; Object.defineProperty(shape, 'v', { get() { return 3; } }); return 0; } const r = reads(o, n - 1); return r + o.v; }
%PrepareFunctionForOptimization(reads); reads({ v: 1 }, 5); shape = { v: 1 }; reads(shape, 5); shape = { v: 1 };
%OptimizeFunctionOnNextCall(reads); print('deopt', reads(shape, 4000));
// A boundary that a loop goes over again and again.
let turns = 0; for (let d = 1400; d < 1700; d += 7) turns += through(d, () => 1); print('boundary', turns);
// It ends as everywhere, and the program goes on.
function endless(n) { return endless(n + 1) + 1; }
for (let i = 0; i < 3; i++) { try { endless(0); } catch (e) { print(e instanceof RangeError, e.message); } }
print('after', sum(depth));
const generator = function* (n) { if (n > 0) yield* generator(n - 1); yield n; };
let last; for (const v of generator(500)) last = v; print('generator', last);
Promise.resolve().then(() => print('later', sum(depth)));
