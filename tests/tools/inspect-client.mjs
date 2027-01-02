// node24 inspect-client.mjs <port>: a person's session over the socket, from outside: what it prints is the same for any node that serves it.
const port = process.argv[2], until = Date.now() + 60000; let list;
while (!list) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { if (Date.now() > until) throw new Error('no inspector'); await new Promise((r) => setTimeout(r, 300)); } }
const ws = new WebSocket(list[0].webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const replies = new Map(), events = [], waiting = []; const scripts = {};
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) replies.get(m.id)(m.error ? { error: m.error.message } : m.result); else if (m.method === 'Debugger.paused') waiting.length ? waiting.shift()(m.params) : events.push(m.params); else if (m.method === 'Debugger.scriptParsed') scripts[m.params.scriptId] = m.params.url; };
const post = (method, params = {}) => new Promise((r) => { replies.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const pause = () => events.length ? Promise.resolve(events.shift()) : new Promise((r, j) => { const t = setTimeout(() => j(new Error('no pause')), 20000); waiting.push((p) => { clearTimeout(t); r(p); }); });
const where = (p, n = 2) => p.reason + ' ' + p.callFrames.slice(0, n).map((f) => f.functionName + ':' + f.location.lineNumber + ':' + f.location.columnNumber).join(' < ');
const val = async (f, expression) => { const r = await post('Debugger.evaluateOnCallFrame', { callFrameId: f.callFrameId, expression }); return r.error ?? r.result.unserializableValue ?? r.result.value ?? r.result.description; };
const say = (...a) => console.log(...a);
await post('Runtime.enable'); await post('Debugger.enable'); await post('Debugger.setAsyncCallStackDepth', { maxDepth: 8 }); await post('Runtime.runIfWaitingForDebugger');
let p = await pause(); say('1 start', p.callFrames[0].location.lineNumber); const script = p.callFrames[0].location.scriptId;
await post('Debugger.resume'); await new Promise((r) => setTimeout(r, 1500));
const bp = await post('Debugger.setBreakpoint', { location: { scriptId: script, lineNumber: 1, columnNumber: 22 }, condition: 'x === 500' }); p = await pause(); say('2 conditional in hot code', where(p), await val(p.callFrames[0], 'x'), await val(p.callFrames[1], 'i'));
say('3 set', await val(p.callFrames[0], 'x = 1000000')); await post('Debugger.removeBreakpoint', { breakpointId: bp.breakpointId });
await post('Debugger.stepOut'); p = await pause(); say('4 out', where(p), await val(p.callFrames[0], 's > 1000000'));
await post('Debugger.stepOver'); p = await pause(); say('5 over', where(p));
await post('Debugger.stepInto'); p = await pause(); say('6 into', where(p));
await post('Debugger.resume');
await post('Runtime.evaluate', { expression: 'globalThis.go = 1' }); p = await pause(); say('7 debugger', where(p, 3), await val(p.callFrames[0], 'k'), await val(p.callFrames[1], 'kept'));
const r = await post('Debugger.restartFrame', { callFrameId: p.callFrames[1].callFrameId, mode: 'StepInto' }); say('8 restart', r.error ?? 'ok'); if (!r.error) { p = await pause(); say('  restarted', where(p)); await post('Debugger.resume'); p = await pause(); say('  again', where(p, 3)); }
await post('Debugger.stepOver'); p = await pause(); say('9 over return', where(p)); await post('Debugger.stepOut'); p = await pause(); say('10 out', where(p, 1)); await post('Debugger.resume');
await post('Runtime.evaluate', { expression: 'globalThis.go = 2' }); p = await pause(); say('11 async', where(p, 1), await val(p.callFrames[0], 'local'), p.asyncStackTrace?.description, p.asyncStackTrace?.callFrames[0]?.lineNumber);
await post('Debugger.stepOver'); p = await pause(); say('12 over', where(p, 1)); await post('Debugger.resume');
await post('Debugger.pause'); p = await pause(); say('13 pause while running', p.reason === 'other' || p.reason); await post('Debugger.resume');
await post('Profiler.enable'); await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true }); await post('Profiler.start'); await new Promise((r) => setTimeout(r, 1000));
const cov = await post('Profiler.takePreciseCoverage'); const mine = cov.result.find((s) => s.url.includes('inspect-target')); say('14 coverage', mine.functions.filter((f) => f.ranges[0].count > 0).map((f) => f.functionName).sort().join(','));
const prof = (await post('Profiler.stop')).profile; say('15 profile has work or hot', prof.nodes.some((n) => /^(work|hot)$/.test(n.callFrame.functionName)));
await post('HeapProfiler.enable'); await post('HeapProfiler.startSampling', { samplingInterval: 1024 }); await new Promise((r) => setTimeout(r, 500)); say('16 sampling', !!(await post('HeapProfiler.stopSampling')).profile.head);
let snap = ''; ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.method === 'HeapProfiler.addHeapSnapshotChunk') snap += m.params.chunk; }); await post('HeapProfiler.takeHeapSnapshot'); const s = JSON.parse(snap); say('17 snapshot', s.nodes.length === s.snapshot.node_count * s.snapshot.meta.node_fields.length, s.strings.includes('work'));
say('18 query', (await post('Runtime.queryObjects', { prototypeObjectId: (await post('Runtime.evaluate', { expression: 'Function.prototype' })).result.objectId })).objects.className);
await post('Runtime.evaluate', { expression: 'globalThis.done = 1' }); await new Promise((r) => setTimeout(r, 1000)); ws.close(); process.exit(0);
