// Flags: --allow-natives-syntax
// The hole of a binding not yet initialized, in each tier: let, const, class, super, generators, construct stubs.
function says(f) { try { return String(f()); } catch (e) { return e.constructor.name + ': ' + e.message; } }
class A { constructor(x) { this.x = x; } }
class B extends A { constructor(n) { if (n > 0) super(n); if (n > 1) super(n); this.y = n; } }
class C extends A { constructor(n) { if (n) super(n); return n ? undefined : 1; } }
class D extends A { constructor(n) { if (n) super(n); } }
function tdz(n) { if (n) { return late; } let late = 5; return late; }
function closure(n) { const f = () => late; if (n) return f(); const late = 6; return f(); }
function cls(n) { if (n) new K(); class K {} return new K() instanceof K; }
function* gen(n) { let i = 0; while (i < n) { const got = yield i++; if (got) return got; } }
function spread(n) { return [...gen(n)].join(); }
const run = { make: n => new B(n).y, make2: n => new C(n).x, make3: n => new D(n).x, tdz, closure, cls, spread, own: n => new (function () { return n ? { a: 1 } : 5; })().a, refl: n => Reflect.construct(B, [n], A).y };
for (const [name, f] of Object.entries(run)) for (const tier of [0, 1, 2]) {
  const g = eval('(' + f.toString().replace(/^make\d?:/, '') + ')');
  %PrepareFunctionForOptimization(g); says(() => g(1)); says(() => g(0)); says(() => g(1));
  if (tier === 1) %OptimizeMaglevOnNextCall(g); if (tier === 2) %OptimizeFunctionOnNextCall(g);
  print(name, [0, 1, 2, 1].map(n => says(() => g(n))).join(' | '));
}
