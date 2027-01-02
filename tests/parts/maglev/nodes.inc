// What nodes.js and nodes-more.js share.
var max = 2 ** 30 - 1, min = -(2 ** 30), ints = [0, 1, -1, 5, max, min, max + 1, min - 1, 2 ** 31 - 1, -(2 ** 31), 2 ** 31, 2 ** 32 - 1, 2 ** 32, 255, 256, 127, 128, -128, 65535], doubles = [-0, 0.5, -0.5, 1.5, 2.5, 254.5, 255.5, NaN, Infinity, -Infinity, 1e300, 5e-324, 2 ** 53, -(2 ** 53), 4294967295.5], odd = [undefined, null, true, false, '', '7', 'x', ' 12 ', 10n, -3n, 2n ** 70n], nums = [...ints, ...doubles], all = [...nums, ...odd];
var show = v => typeof v === 'bigint' ? v + 'n' : typeof v === 'string' ? JSON.stringify(v) : typeof v === 'symbol' ? 'symbol' : typeof v === 'function' ? 'fn' : ArrayBuffer.isView(v) ? v.constructor.name + (v.byteLength !== undefined && !(v instanceof DataView) ? Array.from(v, show) : '') : Array.isArray(v) ? '[' + Array.from({ length: Math.min(v.length, 40) }, (_, i) => i in v ? show(v[i]) : '-') + ']' : v instanceof String ? 'S' + v : v && typeof v === 'object' ? v instanceof Error ? v.name + ': ' + v.message : '{' + Object.keys(v).map(k => k + ':' + show(v[k])) + '}' : Object.is(v, -0) ? '-0' : '' + v;
var once = l => l.map(v => [v]), pairs = (a, b) => a.flatMap(x => b.map(y => [x, y]));
var hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h; };
var cases = 0;
var optimize = f => { if (%IsMaglevEnabled()) %OptimizeMaglevOnNextCall(f); else if (%IsTurbofanEnabled()) %OptimizeFunctionOnNextCall(f); };
var ask = (name, make, warm, edges, turbo) => {
  const call = (f, a) => { let r; try { r = show(f(...a.map(x => typeof x === 'function' && x.fresh ? x() : x), 0.75, 'kept')); } catch (e) { r = show(e); } return r; };
  // Each edge on code that has seen nothing but what it was warmed with, then all of them on one that goes on.
  const said = []; const fresh = () => { const f = make(); %PrepareFunctionForOptimization(f); for (let i = 0; i < 3; i++) for (const w of warm) call(f, w); optimize(f); call(f, warm[0]); return f; };
  for (const e of edges) said.push(call(fresh(), e)); const f = fresh(); for (let n = 0; n < 2; n++) { for (const e of edges) said.push(call(f, e)); %PrepareFunctionForOptimization(f); for (const w of warm) call(f, w); if (%IsTurbofanEnabled()) %OptimizeFunctionOnNextCall(f); else optimize(f); }
  cases += said.length; const n = edges.length; print(name, hash(said.join()), said.slice(0, n).join(' ').slice(0, 260)); };
// The last two arguments, d and s, live across what is asked.
var one = (name, body, warm, edges, before = '') => ask(name, () => (0, eval)(`(() => { ${before}; return function (a, d, s) { ${body} }; })()`), once(warm), once(edges));
var two = (name, body, warm, edges, before = '') => ask(name, () => (0, eval)(`(() => { ${before}; return function (a, b, d, s) { ${body} }; })()`), warm, edges);
var fresh = f => { f.fresh = true; return f; };
