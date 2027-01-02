// Flags: --allow-natives-syntax --expose-gc --stress-compaction --flush-bytecode --stress-flush-code
// Limit: 300
// The code of a function goes away or moves while the function is on the stack: collections that compact in the middle of it, code made meanwhile where its own lay, bytecode and code that are flushed,
// deoptimisations of it and of its callers. Afterwards it goes on with its constants, its handlers and its next calls.
const noise = []; let made = 0;
function churn(n) { for (let i = 0; i < n; i++) { const k = made++, f = new Function('a', `const o = {q: ${k}, s: 'n${k}'}; let t = 0; for (let i = 0; i < 2; i++) t += a.length + o.q; return t + o.s;`); %PrepareFunctionForOptimization(f); f('x'); f('yy'); if (i & 1) %OptimizeMaglevOnNextCall(f); else %OptimizeFunctionOnNextCall(f); f('z');
    if (i % 3 === 0) noise.push(f); } if (noise.length > 24) noise.splice(0, 9); }
%NeverOptimizeFunction(churn);
let mode = 0, target = null, other = null;
function disturb(x) { switch (mode) { case 0: break; case 1: gc(); break; case 2: churn(6); gc(); churn(6); break; case 3: gc({ type: 'minor' }); break; case 4: %DeoptimizeFunction(target); break; case 5: %DeoptimizeFunction(target); gc(); churn(8); gc(); break; case 6: %DeoptimizeFunction(other); churn(4); gc(); break;
    case 7: gc(); gc(); gc(); churn(3); break; case 8: gc(); gc(); churn(8); throw { x, big: 'thrown' }; case 9: %DeoptimizeFunction(target); churn(3); gc(); throw 7; } return x; }
%NeverOptimizeFunction(disturb);
const bodies = [
  (k) => `return function(a) { const o = {p: ${k}.5, r: 'r${k}'}; const v = d(a); return [o, v, 'const${k}', ${k}.25 + a, o.r + v]; }`,
  (k) => `return function(a) { let s = ''; for (let i = 0; i < 3; i++) { try { s += d(a + i) + 'in${k}'; } catch (e) { s += typeof e === 'object' ? e.big + e.x : e; } finally { s += 'f'; } } return [s, {k: ${k}}]; }`,
  (k) => `const inner = (b) => { const w = d(b); return w * ${k + 2} + 0.5; }; return function(a) { const u = inner(a), t = [u, inner(a + 1)]; return t.concat('end${k}'); }`,
  (k) => `return function(a) { const big = [a, a + 0.5, 'x${k}', null, undefined, true, {a}]; let x = a * 1.5, y = a | 0; const z = d(y); x += z; switch (z % 4) { case 0: x += d(1); break; case 1: y += d(2); break; default: x -= 1; } return [x, y, big.length, big[2], 'tail${k}']; }`,
  (k) => `return function* (a) { const o = 'g${k}'; let t = yield d(a) + o; try { t = yield [d(a + 1), t, o]; } catch (e) { t = yield 'caught' + o; } return t + o; }`];
const drive = (g) => { if (typeof g?.next !== 'function') return g; const l = []; for (let i = 0; i < 4; i++) { try { l.push(g.next(i)); } catch (e) { l.push(typeof e === 'object' ? e.big : e); } } return l; };
for (let b = 0; b < bodies.length; b++) for (const tier of ['ignition', 'sparkplug', 'maglev', 'turbofan']) { const k = b * 10 + tier.length;
  for (let m = 0; m < 10; m++) { const f = new Function('d', bodies[b](k))(disturb), caller = (a) => { const r = drive(f(a)); return [r, 'caller' + k]; }; target = f; other = caller; mode = 0;
    if (tier === 'sparkplug') { for (const g of [f, caller]) { %CompileBaseline(g); } } else if (tier !== 'ignition') { for (const g of [f, caller]) { %PrepareFunctionForOptimization(g); } caller(1); caller(2); for (const g of [f, caller]) if (tier === 'maglev') %OptimizeMaglevOnNextCall(g); else %OptimizeFunctionOnNextCall(g); caller(3); }
    mode = m; const l = []; for (let i = 0; i < 3; i++) { try { l.push(caller(i + 4)); } catch (e) { l.push(['out', e instanceof Error ? String(e) : e]); } } mode = 0; try { l.push(caller(9)); } catch (e) { l.push(String(e)); }
    print(b, tier, m, JSON.stringify(l)); } }
