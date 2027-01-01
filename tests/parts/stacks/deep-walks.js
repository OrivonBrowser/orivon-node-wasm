// Flags: --allow-natives-syntax
// V8's walks over deep input that asked for no stack (1695, 1696, 1698), each from places all over the first stacks of the engine and from the end of the stack: the right answer or a RangeError, and the program goes on.
const rep = (a, b, c, k) => a.repeat(k) + b + c.repeat(k); let n = 0;
const regexp = (a, k) => () => { const r = new RegExp(rep(a, 'b', ')', k) + `(?:${n++})?`); return r.exec('abc')?.index; }, literal = (a, b, c, k) => { const f = new Function('return ' + rep(a, b, c, k)); %EnsureFeedbackVectorForFunction(f); return () => { %ClearFunctionFeedback(f); let d = 0; for (let x = f(); typeof x === 'object' && x; x = Array.isArray(x) ? x[0] : x.a) d++; return d; }; };
const phis = k => () => { const g = new Function('x', `let a=x,b=5;${'a=x&1?a:b;'.repeat(k)}return a+${n++ * 0}`); %PrepareFunctionForOptimization(g); g(1); g(2); %OptimizeMaglevOnNextCall(g); return g(3) + g(4); };
const works = { groups: regexp('(?:', 9000), groupsMore: regexp('(?:', 30000), sequences: regexp('(?:a?(?:', 1), modifiers: regexp('(?i:', 400), arrays: literal('[', '', ']', 2400), objects: literal('{a:', '1', '}', 1200), both: literal('[{a:', '1', '}]', 800), noPrototype: literal('{__proto__:null,a:', '1', '}', 1000), phis: phis(3000) };
works.sequences = () => { const r = new RegExp(rep('(?:a?', 'b', ')', 3000) + `(?:${n++})?`); return r.exec('abc')?.index; };
const show = f => { try { return String(f()); } catch (e) { return e instanceof RangeError || (e instanceof SyntaxError && /stack|large/i.test(e.message)) ? 'RangeError' : 'threw ' + e; } };
const right = { groups: '1', groupsMore: '1', sequences: '0', modifiers: '1', arrays: '2400', objects: '1200', both: '1600', noPrototype: '1000', phis: '8' };
for (const name in works) {
  const wrong = new Set, look = () => { const r = show(works[name]); if (r !== right[name] && r !== 'RangeError') wrong.add(r); }, down = k => k === 0 ? look() : (down(k - 1), 0); look();
  for (const k of [300, 900, 1080, 1110, 1140, 1155, 1170, 1185, 1500, 2300]) down(k);
  let left = 10; const end = () => { try { end(); } catch (e) { if (left-- > 0) { look(); if (left % 5) return; throw e; } } }; while (left > 0) try { end(); } catch { }
  print(name, wrong.size ? [...wrong].join() : 'right');
}
print('end');
