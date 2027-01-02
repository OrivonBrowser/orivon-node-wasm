// Flags: --allow-natives-syntax --enable-inspector --ignore-unhandled-promises
// Restart frame, live edit (V8 says it is gone, here as natively), ignore lists, pauses on exceptions and async stacks, with the code optimised and not.
load('lib.js'); post('Debugger.enable');
const src = `
var runs = 0, log = [];
function leaf(x) { runs++; log.push('leaf' + x); debugger; return x + 1; }
function mid(x) { let y = x * 2; log.push('mid' + y); return leaf(y) + 1; }
function top(x) { log.push('top'); return mid(x + 1) + 1; }
function hot(x) { return x + 100; }
function use(x) { let s = 0; for (let i = 0; i < 5; i++) s += hot(x + i); return s; }
`;
const tiers = ['unoptimized', 'maglev', 'turbofan'];
function prepare(tier, names, args) {
  define('e.js', src);
  if (tier === 'unoptimized') return;
  for (const n of names) %PrepareFunctionForOptimization(globalThis[n]);
  _onPause = () => 'resume'; for (let i = 0; i < 3; i++) globalThis[args[0]](args[1]);
  for (const n of names) tier === 'maglev' ? %OptimizeMaglevOnNextCall(globalThis[n]) : %OptimizeFunctionOnNextCall(globalThis[n]);
  globalThis[args[0]](args[1]);
}
const scriptOf = (name) => Object.keys(_scripts).filter((i) => _scripts[i] === name).pop();
for (const tier of tiers) for (const depth of [0, 1, 2]) {
  prepare(tier, ['leaf', 'mid', 'top'], ['top', 1]); log = []; runs = 0; let n = 0;
  _onPause = (p) => {
    if (++n === 1) { const r = post('Debugger.restartFrame', { callFrameId: p.callFrames[depth].callFrameId, mode: 'StepInto' }); if (r.error) { print('  restart: ' + r.error); return 'resume'; } return 'none'; }
    print('  pause ' + n + ' ' + p.reason + ' ' + where(p, 3));
    return n === 2 && p.reason !== 'other' ? 'resume' : n < 4 ? 'stepOver' : 'resume';
  };
  print(tier + ' restart ' + depth + ' -> ' + top(1) + ' after ' + n + ' pauses, ' + log.join(' '));
}
for (const tier of tiers) {
  prepare(tier, ['hot', 'use'], ['use', 1]); _onPause = null;
  const before = use(1), id = scriptOf('e.js');
  const r = post('Debugger.setScriptSource', { scriptId: id, scriptSource: src.replace('x + 100', 'x + 1000') + '\n//# sourceURL=e.js' });
  print(tier + ' edit ' + before + ' -> ' + (r.error ?? r.status) + ' ' + use(1) + ' ' + hot(1));
}
// Ignored files: stepping into goes past them, and an exception thrown there and caught there does not stop.
const lib = `function helper(f, x) { const y = f(x); return y + 1; }\nfunction inner(x) { try { throw new Error('inside'); } catch (e) { return x; } }\nfunction raise(x) { throw new Error('raise' + x); }`;
const app = `function cb(x) { return x * 2; }\nfunction main() { debugger; const a = helper(cb, 1); const b = inner(a); let c; try { raise(b); } catch (e) { c = e.message; } return [a, b, c].join(); }\nfunction uncaughtInPromise() { return Promise.resolve().then(() => { raise(9); }); }\nasync function caughtAsync() { try { await uncaughtInPromise(); } catch (e) { return e.message; } }\nasync function unhandled() { await 0; raise(7); }`;
for (const tier of tiers) for (const state of ['none', 'caught', 'uncaught', 'all']) for (const ignore of [false, true]) {
  define('ignored.js', lib); define('app.js', app);
  if (tier !== 'unoptimized') { const fs = [helper, inner, raise, cb, main]; for (const f of fs) %PrepareFunctionForOptimization(f); _onPause = () => 'resume'; for (let i = 0; i < 3; i++) main();
    for (const f of fs) tier === 'maglev' ? %OptimizeMaglevOnNextCall(f) : %OptimizeFunctionOnNextCall(f); main(); }
  post('Debugger.setBlackboxPatterns', { patterns: ignore ? ['ignored\\.js'] : [] });
  post('Debugger.setPauseOnExceptions', { state });
  let n = 0; const seen = [];
  _onPause = (p) => { seen.push(p.reason + (p.data?.uncaught !== undefined ? ' uncaught=' + p.data.uncaught : '') + ' ' + where(p, 3)); return ++n < 8 ? 'stepInto' : 'resume'; };
  const r = main(); let q; caughtAsync().then((v) => q = v); %PerformMicrotaskCheckpoint(); unhandled(); %PerformMicrotaskCheckpoint();
  _onPause = null; post('Debugger.setPauseOnExceptions', { state: 'none' });
  print(tier + ' exceptions ' + state + (ignore ? ' ignored' : '') + ' -> ' + r + ' ' + q); for (const s of seen) print('  ' + s);
}
post('Debugger.setAsyncCallStackDepth', { maxDepth: 16 });
const deep = `async function a(x) { await null; debugger; return x; }\nasync function b(x) { await 0; return await a(x + 1); }\nasync function c(x) { return await b(x + 1); }\nfunction d(x) { return new Promise((r) => r(x)).then(function then1(v) { return c(v); }).finally(function fin() {}); }\nasync function* g() { yield await c(1); }\nasync function e() { for await (const v of g()) return v; }\nasync function f() { return Promise.all([a(1), Promise.race([b(2)]), Promise.any([c(3)])]); }`;
const chain = (t) => { const out = []; for (; t; t = t.parent) out.push((t.description || '') + '[' + t.callFrames.map((f) => f.functionName + ':' + f.lineNumber + ':' + f.columnNumber).filter((s) => !/^:/.test(s)).join(' ') + ']'); return out.join(' <- '); };
for (const tier of tiers) for (const start of ['c', 'd', 'e', 'f']) {
  define('as.js', deep); const fn = globalThis[start];
  if (tier !== 'unoptimized') { const fs = [a, b, c, d]; for (const f of fs) %PrepareFunctionForOptimization(f); _onPause = () => 'resume'; for (let i = 0; i < 3; i++) { fn(1); %PerformMicrotaskCheckpoint(); }
    for (const f of fs) tier === 'maglev' ? %OptimizeMaglevOnNextCall(f) : %OptimizeFunctionOnNextCall(f); fn(1); %PerformMicrotaskCheckpoint(); }
  const seen = [];
  _onPause = (p) => { seen.push(where(p, 2) + ' ' + chain(p.asyncStackTrace)); return 'resume'; };
  fn(1); %PerformMicrotaskCheckpoint();
  print(tier + ' async ' + start); for (const s of seen) print('  ' + s);
}
