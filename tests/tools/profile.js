// Flags: --allow-natives-syntax --enable-inspector --expose-gc
// Coverage (precise, block), sampling heap profile, CPU profile, heap snapshot and queryObjects while code is made, thrown away and made again.
load('lib.js'); post('Profiler.enable'); post('HeapProfiler.enable'); post('Debugger.enable');
const src = `function leaf(i) { if (i % 7 === 0) { return i * 2; } else if (i < 0) { return -1; } return i & 1 ? i : i + 1; }
function mid(n) { let s = 0; for (let i = 0; i < n; i++) { try { s += leaf(i); if (i % 997 === 5) throw i; } catch (e) { s -= e > 3 ? 1 : 0; } } return s; }
function alloc(n) { const keep = []; for (let i = 0; i < n; i++) keep.push({ i, d: i + 0.5, s: 's' + (i % 9), a: [i, i] }); return keep; }
function never() { return 1; }
var Marker = class Marker { constructor(i) { this.i = i; } };`;
const tiers = ['ignition', 'sparkplug', 'maglev', 'turbofan', 'osr'];
for (const detailed of [false, true]) for (const tier of tiers) {
  post('Profiler.startPreciseCoverage', { callCount: true, detailed });
  define('cov.js', src);
  const names = [leaf, mid, alloc];
  if (tier !== 'ignition') for (const f of names) %PrepareFunctionForOptimization(f);
  mid(50); alloc(5);
  if (tier === 'sparkplug') for (const f of names) %CompileBaseline(f);
  if (tier === 'maglev') for (const f of names) %OptimizeMaglevOnNextCall(f);
  if (tier === 'turbofan') for (const f of names) %OptimizeFunctionOnNextCall(f);
  mid(3000); alloc(3000); gc(); mid(3000); if (tier === 'osr') mid(400000);
  const cov = post('Profiler.takePreciseCoverage').result.filter((s) => _scripts[s.scriptId] === 'cov.js').pop();
  print(`coverage ${tier}${detailed ? ' blocks' : ''}: ` + cov.functions.map((f) => f.functionName + '=' + f.ranges.map((r) => r.startOffset + '-' + r.endOffset + 'x' + r.count).join('/')).join(' '));
  const again = post('Profiler.takePreciseCoverage').result.filter((s) => _scripts[s.scriptId] === 'cov.js').pop();
  print('  again ' + (again ? again.functions.map((f) => f.functionName + 'x' + f.ranges[0].count).join(' ') : 'none'));
  post('Profiler.stopPreciseCoverage');
}
(async () => { for (const tier of tiers) {
  define('cov.js', src);
  post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  if (tier !== 'ignition') %PrepareFunctionForOptimization(alloc);
  alloc(50);
  if (tier === 'maglev') %OptimizeMaglevOnNextCall(alloc);
  if (tier === 'turbofan') %OptimizeFunctionOnNextCall(alloc);
  const kept = alloc(20000);
  const profile = post('HeapProfiler.stopSampling').profile;
  const names = new Set(); let total = 0; (function walk(n) { if (n.selfSize > 0 && _scripts[n.callFrame.scriptId] === 'cov.js') { names.add(n.callFrame.functionName + ':' + n.callFrame.lineNumber); total += n.selfSize; } n.children.forEach(walk); })(profile.head);
  print(`sampling ${tier}: ${[...names].sort()} ${total > 500000}`);
  post('Profiler.setSamplingInterval', { interval: 100 }); post('Profiler.start');
  let s = 0; const t = Date.now(); while (Date.now() - t < 1500) { define('churn.js', 'function churn(i) { return i + 1; }'); for (let i = 0; i < 3000; i++) s += churn(i); mid(2000); gc(); }
  const cpu = post('Profiler.stop').profile;
  const hot = new Set(cpu.nodes.filter((n) => n.hitCount > 0 && /cov\.js|churn\.js/.test(_scripts[n.callFrame.scriptId] || n.callFrame.url)).map((n) => n.callFrame.functionName + ':' + n.callFrame.lineNumber));
  print(`cpu ${tier}: mid seen ${hot.has('mid:1')}, samples match ids ${cpu.samples.every((id) => cpu.nodes.some((n) => n.id === id))}, deltas ${cpu.timeDeltas.length === cpu.samples.length}`);
  let snap = ''; const old = receive; receive = (m) => { if (m.startsWith('{"method":"HeapProfiler.addHeapSnapshotChunk"')) snap += JSON.parse(m).params.chunk; else old(m); };
  globalThis.markers = []; for (let i = 0; i < 37; i++) markers.push(new Marker(i));
  post('HeapProfiler.takeHeapSnapshot'); for (let i = 0; i < 100 && !snap.endsWith(']}'); i++) await new Promise((r) => setTimeout(r, 10)); receive = old;
  const h = JSON.parse(snap), fields = h.snapshot.meta.node_fields, F = fields.length, types = h.snapshot.meta.node_types[0], E = h.snapshot.meta.edge_fields.length;
  let marked = 0, edges = 0; for (let i = 0; i < h.nodes.length; i += F) { edges += h.nodes[i + fields.indexOf('edge_count')]; if (types[h.nodes[i]] === 'object' && h.strings[h.nodes[i + 1]] === 'Marker') marked++; }
  const bad = h.edges.filter((v, k) => k % E === 2 && (v % F || v >= h.nodes.length)).length;
  print(`snapshot ${tier}: nodes ${h.nodes.length === F * h.snapshot.node_count} edges ${h.edges.length === E * edges} dangling ${bad} markers ${marked} kept ${kept.length}`);
  const proto = post('Runtime.evaluate', { expression: 'Marker.prototype' }).result;
  const q = post('Runtime.queryObjects', { prototypeObjectId: proto.objectId });
  print(`  query ${q.error ?? q.objects.description}`);
  post('Runtime.releaseObject', { objectId: q.objects.objectId }); markers = null;
} })();
