// Flags: --enable-inspector --allow-natives-syntax --expose-gc --wasm-wasmfx
// Tiers: ignition sparkplug default
// Limit: 200
// The debugger on every kind of stack: it pauses in JavaScript and in WebAssembly below a call that may wait, on one that did wait, in a continuation, and deep, where calls lie on more than one stack of the engine; reads and changes variables of
// every frame, steps in, over and out across the change of stacks, collects while it is paused, and restarts frames.
let id = 0, policy = () => 'resume'; const answers = new Map(), ask = (method, params = {}) => { const n = ++id; send(JSON.stringify({ id: n, method, params })); return answers.get(n) ?? 'no answer'; }, scripts = [];
const seen = []; const say = (...a) => print(a.join(' '));
function receive(text) { const m = JSON.parse(text); if (m.id) { answers.set(m.id, m.error ? { error: m.error.message } : m.result); return; } if (m.method === 'Debugger.scriptParsed') scripts.push(m.params);
  if (m.method === 'Debugger.paused') { const f = m.params.callFrames, what = policy(f, m.params); if (what) ask('Debugger.' + what); } }
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; }, vec = items => [...leb(items.length), ...items.flat()], str = s => vec([...s].map(c => [c.charCodeAt(0)])), section = (i, b) => [i, ...leb(b.length), ...b];
const f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), 0x0b]; return [...leb(b.length), ...b]; }, I = 0x7f, get = i => [0x20, i], set = i => [0x21, i], call = i => [0x10, i], c8 = [0x63, 5];
// Imports 0 js(i32)->i32, 1 wait(i32)->i32. 2 inner(x) = js(x) + 1; 3 waits(x) = inner(wait(inner(x))) ; 4 body(x)->() : g = inner(x); suspend; g = inner(g). 5 begin(x): starts body; 6 again(): resumes it. 7 value(). 8 down(n, x) = n ? down(n - 1, x) + 1 : js(x)
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, vec([[0x60, 1, I, 1, I], [0x60, 0, 0], [0x60, 1, I, 0], [0x60, 0, 1, I], [0x5d, 2], [0x5d, 1], [0x60, 2, I, I, 1, I]])), ...section(2, vec([[...str('m'), ...str('js'), 0, 0], [...str('m'), ...str('wait'), 0, 0]])),
  ...section(3, vec([[0], [0], [2], [2], [1], [3], [6]])), ...section(13, vec([[0, 1]])), ...section(6, vec([[I, 1, 0x41, 0, 0x0b], [...c8, 1, 0xd0, 5, 0x0b]])),
  ...section(7, vec(['inner', 'waits', 'body', 'begin', 'again', 'value', 'down'].map((n, i) => [...str(n), 0, 2 + i]))), ...section(10, vec([
    f([[1, I]], get(0), call(0), set(1), get(1), 0x41, 1, 0x6a), f([[1, I]], get(0), call(2), set(1), get(1), call(1), set(1), get(1), call(2)), f([], get(0), call(2), 0x24, 0, 0xe2, 0, 0x23, 0, call(2), 0x24, 0),
    f([], [0x02, ...c8], get(0), 0xd2, 4, 0xe0, 4, 0xe3, 4, 1, 0, 0, 0, 0x0f, 0x0b, 0x24, 1), f([], [0x02, ...c8], 0x23, 1, 0xe3, 5, 1, 0, 0, 0, 0x0f, 0x0b, 0x24, 1), f([], 0x23, 0), f([], get(0), [0x04, I], get(0), 0x41, 1, 0x6b, get(1), call(8), 0x41, 1, 0x6a, 0x05, get(1), call(0), 0x0b)]))]);
ask('Debugger.enable'); ask('Debugger.setAsyncCallStackDepth', { maxDepth: 4 });
let js = x => x; const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: { js: x => js(x), wait: new WebAssembly.Suspending(x => Promise.resolve(x + 100)) } }).exports, promising = WebAssembly.promising(wasm.waits);
const source = scripts.find(s => s.scriptLanguage === 'WebAssembly');
const place = c => `${c.functionName}:${source && c.location.scriptId === source.scriptId ? /begin|again/.test(c.functionName) ? 'resume' : 'w' + c.location.columnNumber.toString(16) : c.location.lineNumber - LINE}`, LINE = +new Error().stack.match(/:(\d+):\d+\)?$/m)[1];
const value = r => r.result ? r.result.value ?? r.result.description?.split('\n')[0] : r.error;
const evaluate = (c, expression) => value(ask('Debugger.evaluateOnCallFrame', { callFrameId: c.callFrameId, expression }));
const local = c => evaluate(c, '`${$var0.value}`');
const target = function target(x) { let a = x * 2, o = { a }; debugger; a += o.a; return a; };
const caller = function caller(x) { const kept = x + 0.5; const r = target(x); return kept - x === 0.5 ? r : -1; };
js = caller; %NeverOptimizeFunction(caller);   // V8 ends natively too where an optimized frame is restarted.
const ways = {
  plain: async () => wasm.inner(3), promising: () => promising(3), begin: async () => { wasm.begin(3); const v = wasm.value(); wasm.again(); return [v, wasm.value()]; }, down: async () => wasm.down(60, 3),
  deep: async () => { const down = n => n ? down(n - 1) + 1 : wasm.inner(3); return down(1500); }, deepPromising: () => new Promise(done => { const down = n => { if (n) down(n - 1); else promising(3).then(done); return n + 1; }; down(1500); }), map: async () => { const down = n => n ? [n].map(k => down(k - 1))[0] + 1 : wasm.down(20, 3); return down(300); },
};
// V8 has no breakpoints in functions that suspend or resume a continuation (Liftoff compilation failed: wasmfx unsupported), and says of a resume the place before it, natively.
const plainOnes = q => q.columnNumber < 0xb8 || q.columnNumber > 0xf4;
const steps = { over: () => 'stepOver', out: () => 'stepOut', into: () => 'stepInto', mixed: n => ['stepOut', 'stepInto', 'stepOver', 'stepOver', 'stepOut'][n % 5] };
const main = async () => {
  for (const [name, way] of Object.entries(ways)) {
    // Read every frame near the top, and one far up; change what the frame returns; collect.
    let n = 0; policy = (c, p) => { n++; const top = c.slice(0, 9); say(name, 'paused', c.length > 40 ? 'deep' : c.length, top.map(place).join(' ')); say(' ', evaluate(c[0], 'a + o.a'), evaluate(c[1], 'kept'), evaluate(c[0], 'gc(); a = 50; new Error("x").stack.split("\\n").length > 3'), evaluate(c[0], '(() => { try { (function e() { e(); })(); } catch (e) { return e.name; } })()'), evaluate(c[0], 'wasm.inner === undefined'), value(ask('Debugger.setVariableValue', { scopeNumber: 0, variableName: 'x', newValue: { value: 9 }, callFrameId: c[1].callFrameId })));
      const w = c.find(q => q.location.scriptId === source.scriptId); if (w) { say('  wasm', local(w), w.scopeChain.map(s => s.type).join()); } return 'resume'; };
    say(name, 'gives', await way(), 'after', n);
    for (const [how, next] of Object.entries(steps)) { const trail = []; let k = 0; policy = c => { trail.push(place(c[0])); return k > 9 ? 'resume' : next(k++); }; const r = await way(); say(name, how, r, trail.join(' ')); }
    // Restart the frame of `caller` once.
    let again = 0; policy = c => { if (!again++) { const r = ask('Debugger.restartFrame', { callFrameId: c[1].callFrameId, mode: 'StepInto' }); return r.error ? (say(name, 'restart', r.error), 'resume') : ''; } return 'resume'; }; say(name, 'restarted gives', await way(), again); }
  // Breakpoints in WebAssembly, met on each stack; some set while the function waits.
  js = x => x + 1; for (const at of [0, 1, 2]) { const start = ask('Debugger.getPossibleBreakpoints', { start: { scriptId: source.scriptId, lineNumber: 0, columnNumber: 0 } }).locations.filter(plainOnes); const l = start.filter((_, i) => i % 3 === at); const set_ = l.map(q => ask('Debugger.setBreakpoint', { location: q })); say('breakpoints', set_.length, set_.filter(b => b.breakpointId).length);
    for (const [name, way] of Object.entries(ways)) { if (name === 'down' || name === 'begin') continue; const trail = []; let k = 0; policy = c => { if (trail.length < 30) trail.push(place(c[0]) + '=' + local(c[0])); return k++ % 4 === 3 ? 'stepOver' : 'resume'; }; const r = await way(); say(name, 'at', at, r, k, trail.join(' ')); }
    for (const b of set_) ask('Debugger.removeBreakpoint', { breakpointId: b.breakpointId }); }
  { const trail = []; policy = c => { trail.push(place(c[0])); return 'resume'; }; const p = promising(3); if (!wasm.value) return; wasm.begin(4); const l = ask('Debugger.getPossibleBreakpoints', { start: { scriptId: source.scriptId, lineNumber: 0, columnNumber: 0 } }).locations.filter(plainOnes); const set_ = l.map(q => ask('Debugger.setBreakpoint', { location: q })); gc(); wasm.again(); say('set while they wait', await p, wasm.value(), trail.join(' ')); for (const b of set_) ask('Debugger.removeBreakpoint', { breakpointId: b.breakpointId }); }
  ask('Debugger.disable'); policy = () => { say('paused though disabled'); return 'resume'; }; for (const [name, way] of Object.entries(ways)) say(name, 'afterwards', await way());
};
main().then(() => print('end'), e => print('FAILED', e.stack));
