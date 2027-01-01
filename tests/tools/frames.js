// Flags: --allow-natives-syntax --enable-inspector
// A pause deep below optimised frames: every local of every frame read, then changed, and the code goes on with the new values.
// Integers past 2^30 are left out: where a Smi has 31 bits (wasm32, unlike the native 64-bit d8) V8 shows such a value of an optimised frame as optimised out.
load('lib.js'); post('Debugger.enable');
define('t.js', `
function leaf(k) { if (k) { debugger; } return k; }
function ints(a, b, stop) { let s = (a + b) | 0, u = (a ^ b) >>> 0, m = Math.imul(a, b), big = a + 0x7fffffff, small = a - b; const r = leaf(stop); return [s, u, m, big, small, a, b, r].join(); }
function doubles(x, y, stop) { let p = x * y, q = x / y, z = -x * 0, n = 0 / 0, i = 1 / x, f = Math.fround(x / 3); leaf(stop); return [p, q, Object.is(z, -0) ? '-0' : z, n, i, f, x, y].map(String).join(); }
function bigints(a, b, stop) { const x = BigInt.asIntN(64, a * b), y = BigInt.asUintN(64, a - b), z = BigInt.asIntN(64, a + b), w = BigInt.asIntN(32, a) ; leaf(stop); return [x, y, z, w, a, b].join(); }
function objects(a, stop) { const o = { p: a, q: a + 0.5, r: 'r' + a }, arr = [a, a * 2, a + 0.25], n = { o, again: o }; let s = 'x'.repeat(3) + a, t = a > 1, v = null, w; leaf(stop); return JSON.stringify([o, arr, n, s, t, v, w, n.o === n.again]); }
function context(a, stop) { let c = a * 3, d = a + 0.5; const get = () => c + d; leaf(stop); return [get(), c, d].join(); }
function args(stop) { const n = arguments.length; leaf(stop); return [n, ...arguments].join(); }
function inner(a, b, stop) { const v = a * 1000003 + b; leaf(stop); return v; }
function outer(a, stop) { const before = a * 2.5; const r = inner(a, a + 1, stop); return [before, r, a].join(); }
function loop(n, stop) { let i32 = 0, f64 = 0.5, big = 0n, sum = 2147483000; for (let i = 0; i < n; i++) { i32 = (i32 + i) | 0; f64 += 1.25; big = BigInt.asIntN(64, big + BigInt(i) * 4294967311n); sum += i; if (i === stop) { leaf(true); } } return [i32, f64, big, sum].join(); }
`);
const cases = [
  ['ints', (s) => [123456789, -98765, s]], ['ints', (s) => [2 ** 29, 7, s]], ['doubles', (s) => [1.5, -7.25, s]], ['doubles', (s) => [-0.1, 0.3, s]],
  ['bigints', (s) => [-(2n ** 62n) + 5n, 2n ** 40n + 3n, s]], ['bigints', (s) => [9223372036854775807n, -9223372036854775808n, s]], ['objects', (s) => [5, s]], ['context', (s) => [7, s]],
  ['args', (s) => [s, 1, 2.5, 'three']], ['outer', (s) => [11, s]],
];
const set = { number: { value: 424242 }, double: { value: 6.5 }, bigint: { unserializableValue: '-77n' }, string: { value: 'changed' } };
function locals(p, change) {
  for (let i = 1; i < p.callFrames.length && p.callFrames[i].functionName; i++) {
    const f = p.callFrames[i];
    for (let n = 0; n < f.scopeChain.length; n++) {
      const s = f.scopeChain[n]; if (s.type !== 'local' && s.type !== 'closure' && s.type !== 'block') continue;
      const props = post('Runtime.getProperties', { objectId: s.object.objectId, ownProperties: true }).result;
      print('  ' + f.functionName + ' ' + s.type + ': ' + props.map((q) => q.name + '=' + (q.value ? shown(q.value) : '?')).join(' '));
      if (change) for (const q of props) { if (!q.value || q.name === 'stop' || q.name === 'i' || q.name === 'n') continue;
        const v = q.value.type === 'number' ? (/\.|NaN|Infinity/.test(String(q.value.description)) ? set.double : set.number) : set[q.value.type]; if (!v) continue;
        const r = post('Debugger.setVariableValue', { scopeNumber: n, variableName: q.name, newValue: v, callFrameId: f.callFrameId }); if (r.error) print('  set ' + q.name + ': ' + r.error); }
    }
  }
}
for (const tier of ['unoptimized', 'maglev', 'turbofan']) for (const change of [false, true]) for (const [name, make] of cases) {
  // Fresh closures each time, so that each case is optimised anew.
  const fs = define('t.js', `[ints, doubles, bigints, objects, context, args, inner, outer, leaf]`);
  const fn = globalThis[name];
  if (tier !== 'unoptimized') {
    const all = name === 'outer' ? [fn, inner] : [fn];
    for (const g of all) %PrepareFunctionForOptimization(g);
    for (let i = 0; i < 3; i++) fn(...make(false));
    for (const g of all) tier === 'maglev' ? %OptimizeMaglevOnNextCall(g) : %OptimizeFunctionOnNextCall(g);
    fn(...make(false));
  }
  _onPause = (p) => { locals(p, change); if (change) locals(p, false); };
  print(tier + ' ' + name + (change ? ' changed' : '') + ' -> ' + fn(...make(true)));
  if (tier !== 'unoptimized') %DeoptimizeFunction(fn);
}
for (const tier of ['unoptimized', 'osr-maglev', 'osr-turbofan']) for (const change of [false, true]) {
  const src = `(function (n, stop) { let i32 = 0, f64 = 0.5, big = 0n, sum = 2147483000; for (let i = 0; i < n; i++) { i32 = (i32 + i) | 0; f64 += 1.25; big = BigInt.asIntN(64, big + BigInt(i) * 4294967311n); sum += i; if (i === 20) { OSR } if (i === stop) { leaf(true); } } return [i32, f64, big, sum].join(); })`;
  const f = define('l.js', src.replace('OSR', tier === 'unoptimized' ? '' : tier === 'osr-maglev' ? '%OptimizeOsr();' : '%OptimizeOsr();'));
  if (tier !== 'unoptimized') %PrepareFunctionForOptimization(f);
  _onPause = (p) => { locals(p, change); if (change) locals(p, false); };
  print(tier + ' loop' + (change ? ' changed' : '') + ' -> ' + f(3000, 2500));
}
