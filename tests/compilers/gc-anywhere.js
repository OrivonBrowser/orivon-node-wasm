// Flags: --allow-natives-syntax --expose-gc --stress-compaction --sparkplug
// A collection at the 1st, 2nd, 3rd... allocation of a piece of work, for each tier and while code is made. %SetAllocationTimeout does nothing in a build without V8's test features
// (configure with -Dv8_enable_test_features=1): the answers are the same, the collections are not there.
const tiers = { interpreter: () => {}, sparkplug: (f) => %CompileBaseline(f), maglev: (f) => { %OptimizeMaglevOnNextCall(f); }, turbofan: (f) => { %OptimizeFunctionOnNextCall(f); } };
const work = {
  objects: (n) => { const all = []; for (let i = 0; i < n; i++) all.push({ i, half: i / 2, text: 'x' + i }); return all.map((o) => o.text + o.half).join(); },
  closures: (n) => { let f = (x) => x; for (let i = 0; i < n; i++) { const g = f; f = (x) => g(x + i) + 0.5; } return f(1); },
  strings: (n) => { let s = ''; for (let i = 0; i < n; i++) s = `${s}${+String(i)}-${s.length}`.slice(-40); return s + s.replace(/(\d)-/g, '<$1>'); },
  bigints: (n) => { let b = 1n; for (let i = 1n; i < n; i++) b = b * (i + (1n << 40n)); return String(b % 1000000007n); },
  collections: (n) => { const m = new Map(), s = new Set(); for (let i = 0; i < n; i++) { m.set('k' + i, [i, { i }]); s.add(i * 1.5); } let t = 0; for (const [k, [a, { i }]] of m) t += a + i + k.length; for (const v of s) t += v; return t; },
  spread: (n) => { const a = Array.from({ length: n }, (_, i) => i + 0.25), f = (...r) => r.reduce((x, y) => x + y, 0); return f(...a, ...[...a].reverse(), { valueOf: () => 3 }); },
  throws: (n) => { let t = ''; for (let i = 0; i < n; i++) try { if (i & 1) throw new Error('e' + i); t += i; } catch (e) { t += e.message; } finally { t += '.'; } return t; },
  destructured: (n) => { let t = 0; for (let i = 0; i < n; i++) { const { a, ...rest } = { a: i, b: i + 0.5, c: [i] }; const [x = 7] = rest.c; t += a + rest.b + x; } return t; },
  generators: (n) => { function* g() { for (let i = 0; i < n; i++) yield { i, d: i * 1.1 }; } let t = 0; for (const { i, d } of g()) t += i + d; return t.toFixed(3); },
};
for (const [name, f] of Object.entries(work)) {
  const right = f(12);
  let wrong = 0;
  for (const [tier, compile] of Object.entries(tiers)) {
    const g = new Function('return ' + f)();
    %PrepareFunctionForOptimization(g); g(12); g(12); compile(g); g(12);
    for (let at = 1; at < 130; at++) {
      %SetAllocationTimeout(-1, at, false);
      const said = g(12);
      %SetAllocationTimeout(-1, -1, true);
      if (said !== right && !wrong++) print(name, tier, 'collection at', at, String(said).slice(0, 60));
    }
  }
  print(name, wrong ? 'WRONG' : 'right', right);
}
// Code that dies leaves its place to code that is being made, and a collection comes in between.
for (let at = 1; at < 60; at++) {
  for (let i = 0; i < 3; i++) { const dead = new Function('a', 'return a + ' + i); %PrepareFunctionForOptimization(dead); dead(1); %OptimizeFunctionOnNextCall(dead); dead(1); }
  gc();
  const f = new Function('a', 'return a * 2 + ' + at); %PrepareFunctionForOptimization(f); f(1); %OptimizeFunctionOnNextCall(f);
  %SetAllocationTimeout(-1, at, false);
  const said = f(3);
  %SetAllocationTimeout(-1, -1, true);
  if (said !== 6 + at) print('code', at, said);
}
print('code right');
