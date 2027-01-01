// Flags: --allow-natives-syntax --enable-inspector --expose-gc
// Stepping: the same walk in every tier, over async functions, generators, builtins that call back, getters, constructors, bound functions, eval, exceptions and WebAssembly.
load('lib.js'); post('Debugger.enable');
const src = `
function cb(x) { return x + 1; }
function map() { const a = [1, 2, 3].map(cb); a.forEach((v) => v); const b = a.reduce((s, v) => s + v, 0); return [a, b].join(); }
function sortit() { return [3, 1, 2].sort((a, b) => a - b).join(); }
class C { constructor() { this.v = 1; } get g() { return this.v + 1; } set s(x) { this.v = x; } }
function klass() { const c = new C(); const g = c.g; c.s = 5; return g + c.v; }
function bound() { const f = cb.bind(null, 4); const r = f(); const p = new Proxy(cb, { apply(t, s, a) { return t(a[0] * 2); } }); return r + p(3) + Reflect.apply(cb, null, [1]) + cb.call(null, 2); }
function thrower(n) { if (n) throw new Error('t' + n); return n; }
function catches() { let r = ''; try { thrower(1); } catch (e) { r += e.message; } finally { r += '.'; } try { [1].forEach(thrower); } catch (e) { r += e.message; } return r; }
function* gen(a) { const x = yield a; const y = yield x + a; try { yield y; } finally { a++; } return a; }
function generators() { const g = gen(1); const out = [g.next().value, g.next(2).value, g.next(3).value, g.next().value]; for (const v of gen(9)) out.push(v); return out.join(); }
async function twice(x) { await 0; const y = x * 2; await null; return y; }
async function asyncs() { const a = await twice(1); const b = await twice(a); const all = await Promise.all([twice(b), twice(3)]); return [a, b, all].join(); }
async function* agen() { yield await twice(1); yield 2; }
async function asyncgen() { let s = 0; for await (const v of agen()) s += v; return s; }
function thenable() { return Promise.resolve(1).then(cb).then((v) => cb(v)); }
function evals() { const x = eval('cb(1)\\n+ cb(2)'); const f = new Function('a', 'return cb(a)'); return x + f(3); }
function deep(n) { return n ? deep(n - 1) + 1 : 0; }
function recurse() { return deep(3); }
function loops() { let s = 0; for (let i = 0; i < 2; i++) { s += i; } while (s < 3) s++; return s ? s : cb(s); }
function wasm() { return inst.exports.run(3) + inst.exports.run(0); }
`;
define('s.js', src);
// (func $inc (param i32) (result i32) local.get 0 i32.const 1 i32.add)  (func $run (param i32) (result i32) (local i32) local.get 0 call $inc local.tee 1 call $imp local.get 1 i32.add)
var inst = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 6, 1, 96, 1, 127, 1, 127, 2, 7, 1, 1, 109, 1, 105, 0, 0, 3, 3, 2, 0, 0, 7, 7, 1, 3, 114, 117, 110, 0, 2, 10, 25, 2, 7, 0, 32, 0, 65, 1, 106, 11, 15, 1, 1, 127, 32, 0, 16, 1, 34, 1, 16, 0, 32, 1, 106, 11])), { m: { i: cb } });
const names = ['map', 'sortit', 'klass', 'bound', 'catches', 'generators', 'asyncs', 'asyncgen', 'thenable', 'evals', 'recurse', 'loops', 'wasm'];
const tiers = ['unoptimized', 'optimized'];
const only = globalThis.arguments;
let trace = [];
function walk(name, tier, how) {
  define('s.js', src);
  const f = globalThis[name];
  if (tier === 'optimized') for (const g of [cb, f, thrower, deep, twice, gen]) { %PrepareFunctionForOptimization(g); }
  if (tier === 'optimized') { try { for (let i = 0; i < 3; i++) f(); %OptimizeFunctionOnNextCall(cb); %OptimizeFunctionOnNextCall(f); f(); } catch (e) { print(e.message); } }
  %PerformMicrotaskCheckpoint();
  let count = 0, first = true; trace = [];
  _onPause = (p) => {
    // into walks everything; over stays; out leaves from the deepest place of the first walk.
    trace.push(where(p, 3) + (p.data && p.reason !== 'other' ? ' !' + p.reason : ''));
    if (++count > 120) return 'resume';
    if (how === 'out') { if (first) { first = false; return 'stepInto'; } return count % 4 === 0 ? 'stepOut' : 'stepInto'; }
    return how === 'over' ? 'stepOver' : 'stepInto';
  };
  const id = post('Debugger.setBreakpointByUrl', { url: 's.js', lineNumber: src.split('\n').findIndex((l) => new RegExp('function\\*? ' + name + '\\(').test(l)) });
  let result;
  try { result = f(); } catch (e) { result = 'threw ' + e.message; }
  if (result && result.then) result.then((v) => { result = v; });
  %PerformMicrotaskCheckpoint();
  post('Debugger.removeBreakpoint', { breakpointId: id.breakpointId });
  _onPause = null;
  print('== ' + tier + ' ' + how + ' ' + name + ' -> ' + result + ' (' + count + ' pauses)');
  for (const t of trace) print(' ' + t);
}
for (const tier of tiers) for (const how of ['into', 'over', 'out']) for (const name of names) walk(name, tier, how);
