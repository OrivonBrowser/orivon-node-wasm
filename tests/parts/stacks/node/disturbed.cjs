// node --allow-natives-syntax --expose-gc disturbed.cjs [ms] [what,...]: recursion over many stacks of the engine while another thread disturbs it, and each frame says whether it kept what it had. What: act (functions deoptimised, collections,
// recursions to the end of the stack, microtasks, all at whatever check of the stack comes next), profile (a CPU profile begun and ended again and again, and every sample leads up to a root), pause (the debugger pauses, reads the
// frames far up, steps out, goes on). Prints what went wrong; the counts go to stderr. act and pause together
// stop Node 24 on Linux for ever now and then, or end it (Check failed in ScopeIterator::NeedsContext), as they do ours. Node 24 needs --stack-size=3900.
const { Worker } = require('node:worker_threads'), inspector = require('node:inspector');
const ms = +(process.argv[2] ?? 8000), what = (process.argv[3] ?? 'act,profile').split(',');
let bad = 0, rounds = 0, acts = 0, ends = 0, samples = 0, paused = 0; const why = new Map(), wrong = w => { bad++; why.set(w, (why.get(w) ?? 0) + 1); };
const endless = n => endless(n + 1) + 1, endlessMap = () => [1].map(endlessMap)[0];
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; }, sec = (i, b) => [i, ...leb(b.length), ...b], R = 0x6f;
// waits(f) = wait(f()), run(f, x) = x + f() with x held over the call
const inst = new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [3, 0x60, 1, R, 1, R, 0x60, 2, R, 0x7c, 1, 0x7c, 0x60, 1, R, 1, 0x7c]), ...sec(2, [3, 1, 109, 1, 102, 0, 0, 1, 109, 1, 119, 0, 0, 1, 109, 1, 100, 0, 2]), ...sec(3, [2, 0, 1]),
  ...sec(7, [2, 1, 119, 0, 3, 1, 114, 0, 4]), ...sec(10, [2, 8, 0, 0x20, 0, 0x10, 0, 0x10, 1, 0x0b, 9, 0, 0x20, 1, 0x20, 0, 0x10, 2, 0xa0, 0x0b])])), { m: { f: f => f(), w: new WebAssembly.Suspending(x => x), d: f => f() } });
const waits = WebAssembly.promising(inst.exports.w), run = inst.exports.r;
const fs = {
  plain(n, d) { const o = { n, d }; const r = n === 0 ? 0 : fs.plain(n - 1, d + 0.5) + 1; if (o.n !== n || o.d !== d) wrong('plain'); return r; },
  map(n, d) { const o = { n, d }; const r = n === 0 ? 0 : [n].map(k => fs.map(k - 1, d + 0.5) + 1)[0]; if (o.n !== n || o.d !== d) wrong('map'); return r; },
  getter(n, d) { const r = n === 0 ? 0 : { get x() { return fs.getter(n - 1, d + 0.5) + 1; } }.x; if (d - n * 0 !== d) wrong('getter'); return r; },
  sort(n, d) { let r = 0, s = 's' + (n & 3); if (n) { r = undefined; [2, 1].sort(() => { r ??= fs.sort(n - 1, d + 0.5) + 1; return 0; }); } if (s !== 's' + (n & 3)) wrong('sort'); return r; },
  gen(n, d) { const o = { d }; let r = 0; if (n) for (const v of (function* () { yield fs.gen(n - 1, d + 0.5) + 1; })()) r = v; if (o.d !== d) wrong('gen'); return r; },
  str(n, d) { const o = { d }; const r = n ? +`${{ toString: () => fs.str(n - 1, d + 0.5) + 1 + '' }}` : 0; if (o.d !== d) wrong('str'); return r; },
  tries(n, d) { let r; try { if (n === 0) throw { v: 0, d }; r = fs.tries(n - 1, d + 0.5); } catch (e) { e.v++; if (n % 50) throw e; r = e.v; throw e; } return r; },
  wasm(n, d) { const x = n + 0.25; const r = n ? run(() => fs.wasm(n - 1, d + 0.5) + 1, x) - x : 0; if (x !== n + 0.25) wrong('wasm'); return r; },
};
const depth = { plain: 9000, map: 2000, getter: 2000, sort: 1200, gen: 1200, str: 1200, tries: 5000, wasm: 800 };
globalThis.act = k => { acts++; if (k % 3) for (const f of Object.values(fs)) %DeoptimizeFunction(f); if (k % 5 === 0) gc({ type: 'minor' }); if (k % 11 === 0) gc(); if (k % 4 === 0) { try { (k & 8 ? endless : endlessMap)(0); wrong('no end'); } catch (e) { if (e instanceof RangeError) ends++; else throw e; } } if (k % 7 === 0) %PerformMicrotaskCheckpoint(); return k; };
globalThis.seen = () => { paused++; };
const w = new Worker(`const { Session } = require('node:inspector'), what = ${JSON.stringify(what)}; const s = new Session(); s.connectToMainThread(); let k = 0, waiting = 0;
const post = (m, p) => new Promise(r => s.post(m, p, (e, v) => r(v)));
if (what.includes('act')) { const go = () => { while (waiting < 2) { waiting++; s.post('Runtime.evaluate', { expression: 'act(' + k++ + ')' }, () => { waiting--; }); } setTimeout(go, 1 + k % 9); }; go(); }
if (what.includes('pause')) { setInterval(() => {}, 1e4); let n = 0; s.on('Debugger.paused', async ({ params: { callFrames } }) => { n++;
  const f = callFrames[n * 7919 % callFrames.length]; if (f) { await post('Debugger.evaluateOnCallFrame', { callFrameId: f.callFrameId, expression: n % 3 ? 'typeof d + 1' : 'gc({type:"minor"}); try { (function e(n) { return e(n + 1) + 1; })(0) } catch (e) { e.name }' }); await post('Runtime.evaluate', { expression: 'seen()' }); }
  if (n % 4) { s.post(['Debugger.resume', 'Debugger.stepOut', 'Debugger.stepOver', 'Debugger.stepInto'][n % 4 && n % 9 % 4]); } else { s.post('Debugger.resume'); } });
  post('Debugger.enable').then(() => { setInterval(() => s.post('Debugger.pause'), 37); }); }`, { eval: true });
w.on('error', e => { console.log('worker ' + e); process.exit(2); });
const main = async () => {
  const p = new inspector.Session(); p.connect(); const now = (m, a) => { let v; p.post(m, a, (e, r) => { if (e) wrong(m + ' ' + e.message); v = r; }); return v; };
  const profiling = what.includes('profile'); if (profiling) { now('Profiler.enable'); now('Profiler.setSamplingInterval', { interval: 500 }); }
  const kinds = Object.keys(fs), from = Date.now(); let i = 0;
  while (Date.now() - from < ms) { const kind = kinds[i % kinds.length], n = depth[kind] >> (i >> 3) % 3; if (profiling) now('Profiler.start');
    const one = () => { const d = i + 0.25; if (kind === 'tries') { try { fs.tries(n, d); wrong('not thrown'); } catch (e) { if (e.v !== n + 1 || e.d !== d + n * 0.5) wrong('thrown'); } return n; } return fs[kind](n, d); };
    let r; if (i % 3 === 0) { let rest; const waiting = new Promise(done => { rest = done; }); const p1 = waits(() => { const v = one(); return waiting.then(() => v); }); Promise.resolve().then(() => rest()); await null; r = await p1; } else if (i % 3 === 1) r = one(); else r = await (async () => { await null; return one(); })();
    if (r !== n) wrong(`${kind} gives ${r} for ${n}`);
    if (profiling) { const { profile } = now('Profiler.stop'); const ids = new Map(profile.nodes.map(x => [x.id, x])), parent = new Map(); for (const x of profile.nodes) for (const c of x.children ?? []) parent.set(c, x.id); samples += profile.samples.length;
      for (const one of new Set(profile.samples)) { let at = one, steps = 0; while (parent.has(at) && steps++ < 1e5) at = parent.get(at); if (ids.get(at)?.callFrame.functionName !== '(root)') wrong('a sample without a root'); } if (profile.timeDeltas.length !== profile.samples.length) wrong('deltas'); }
    i++; rounds++; if (i % 16 === 0) await new Promise(r => setImmediate(r)); }
  console.error(`${rounds} rounds, ${acts} acts, ${ends} ends of the stack, ${samples} samples, ${paused} pauses`); console.log(bad ? `WRONG ${bad}: ${[...why].join(' ')}` : 'right'); process.exit(bad ? 1 : 0); };
w.on('online', () => setTimeout(main, 200));
