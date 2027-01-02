// Flags: --allow-natives-syntax --stack-size=930
// Tiers: ignition, sparkplug, maglev, turbofan, default
// Limit: 200
// Calls that give fewer arguments than a function has parameters, as many, and more, up to 20,000: through every way of calling, into every tier, from every tier. A caller has to find its own values
// again after each, and a function made anew in place of the one a caller knows has to be the one that runs.
const hash = (s) => { s = String(s); let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; };
const names = (n) => Array.from({ length: n }, (_, i) => 'p' + i).join();
const BODIES = [(n) => `return [${n ? 'p0' : 0}, ${n ? `p${n - 1}` : 1}, ${n > 2 ? `p${n >> 1}` : 2}].join('/');`, () => `return arguments.length + ':' + arguments[0] + ':' + arguments[arguments.length - 1];`, (n) => `let s = 0; ${n ? `s += typeof p${n - 1} === 'number' ? p${n - 1} : 0.5;` : ''} for (let i = 0; i < arguments.length; i += 97) s += arguments[i]; return s;`,
  () => `return (this === undefined ? 'u' : typeof this) + arguments.length;`, () => `'use strict'; return (this === undefined ? 'u' : typeof this) + arguments.length;`];
const tier = (f, how, ...a) => { if (how === 0) return f; %PrepareFunctionForOptimization(f); f(...a); f(...a); if (how === 1) %OptimizeMaglevOnNextCall(f); else %OptimizeFunctionOnNextCall(f); f(...a); return f; };
for (const n of [0, 1, 2, 5, 11, 12, 13, 40, 300]) for (const [b, body] of BODIES.entries()) for (const callee of [0, 1, 2]) {
  const f = tier(new Function(names(n), body(n)), callee, 1, 2, 3), out = [];
  for (const m of [0, 1, 2, 3, n, n + 1, 14, 200]) { const list = Array.from({ length: m }, (_, i) => i * 3 + 1);
    const g = new Function('f', 'list', 'x', `let a = x + 1, c = x * 0.5, s = 'k' + x; const r = f(${list.join()}); const q = f(...list); const w = f.apply(x, list); const o = Reflect.apply(f, 'str', list); const v = f.call(${['null', ...list].join()}); const z = [7, 8].map(f); return [r, q, w, o, v, z.length, a, c, s].join(';');`);
    for (const how of [1, 2]) { tier(g, how, f, list, 2); out.push(hash(g(f, list, 5)), hash(g(f, list, 6.5))); } }
  print(n, b, callee, hash(out)); }
for (const m of [1000, 20000]) for (const callee of [0, 1, 2]) for (const b of [0, 1, 2]) { const list = Array.from({ length: m }, (_, i) => i), f = tier(new Function(names(5), BODIES[b](5)), callee, 1, 2, 3); const g = tier((f, list, k) => { const r = f(...list), q = f.apply(null, list), t = new f(...list); return [r, q, typeof t, k, k * 2].join(); }, 2, f, [1, 2], 4); print(m, callee, b, hash(g(f, list, 9)), hash(g(f, list, 1.5))); }
// The function a caller knows by its place is another one from now on.
{ let slot = tier((a, b) => a + b, 2, 1, 2); const call = tier((x) => slot(x, 1) + slot(x) + slot(x, 2, 3), 2, 5); const l = [call(1)]; slot = tier((a) => a * 2, 2, 1, 2); l.push(call(1)); slot = tier(function (a, b, c, d) { return [a, b, c, d]; }, 1, 1, 2); l.push(call(1)); slot = Math.max; l.push(call(1)); slot = slot.bind(null, 50); l.push(call(1)); slot = new Proxy((a) => a + 0.25, {}); l.push(call(1)); print(l.join(' | ')); }
