// Flags: --allow-natives-syntax
// A function so large that the engine gets it in parts: what is asked of its frame in a later part is what a small one says.
'use strict'
const COUNT = 2500
function make (tier, each) {
  let body = ''
  for (let i = 0; i < COUNT; i++) body += each(i) + '\n'
  const f = Function('at', 'o', 'g', `'use strict'; let a = 1, b = 2.5, s = 'x', n = 0;\n${body}return [a, b, s, n].join()`)
  const g = y => y;
  %PrepareFunctionForOptimization(f);
  f(-1, { p: 1, q: 2 }, g); f(-1, { p: 1, q: 2 }, g);
  if (tier === 'maglev') %OptimizeMaglevOnNextCall(f);
  if (tier === 'turbofan') %OptimizeFunctionOnNextCall(f);
  if (tier === 'sparkplug') %CompileBaseline(f);
  f(-1, { p: 1, q: 2 }, g)
  return (at, o = { p: 1, q: 2 }, h = g) => f(at, o, h)
}
const where = e => e.stack.split('\n')[1].match(/(\d+):\d+\)?$/)[1]
for (const tier of ['none', 'sparkplug', 'maglev', 'turbofan']) {
  // An exception out of each region, its line, and the values that were there.
  const thrower = make(tier, i => `if (at === ${i}) throw new Error([a, b, s].join()); a = (a * 3 + ${i}) | 0; b += 0.25; if (a & 1) { n++ } else { n += 2 }`)
  for (const at of [0, 1, 777, 1600, COUNT - 1]) try { thrower(at) } catch (e) { print(tier, 'throws', at, e.message, where(e)) }
  print(tier, thrower(-1))
  // Caught in the function, from a call in a later part, with the loop around it going on.
  const catcher = make(tier, i => i % 50 ? `a = (a + ${i}) | 0; if (a & 2) b -= 0.5; if (at === ${i}) a = -a` : `for (let k = 0; k < 3; k++) { try { a ^= g(k); if (at === ${i} && k === 1) null.x; } catch (e) { s += e.constructor.name + k; n += b } }`)
  for (const at of [0, 50, 1500, 2450]) print(tier, 'catches', catcher(at))
  // A deopt in a later part: the kind of a property and of a number change there.
  const deopts = make(tier, i => `if (at === ${i}) { a = (a + o.p) | 0; s += o.q } else { a = (a ^ ${i}) | 0; if (a % 7 === 0) b *= 1.0001 }`)
  for (const at of [3, 1111, 2400]) print(tier, 'deopts', deopts(at, { r: 0, q: 'q' + at, p: 2 ** 33 + 0.5 }), deopts(at))
  // The stack as a callee sees it, and a callee that makes the function's own code go away.
  const seen = make(tier, i => i % 100 ? `a = (a + b) | 0; if (a < 0) a = -a` : `n += g(${i})`)
  let lines = []
  seen(-1, undefined, y => { if (y % 800 === 0) lines.push(new Error().stack.split('\n')[2].match(/(\d+):\d+\)?$/)[1]); return y })
  print(tier, 'callers', lines.join())
}
// A loop entered in the middle of its life, long and full of joins, once the interpreter has run it for a while.
let body = ''
for (let i = 0; i < 1500; i++) body += `if ((x & ${i + 1}) === ${i & 7}) { y = (y + ${i}) | 0 } else { z += 0.5 }\n`
const loop = Function('n', `let y = 0, z = 0; for (let x = 0; x < n; x++) {\n${body}}\nreturn y + ':' + z`)
print('osr', loop(3000), loop(5), loop(2000))
// Recursion through a part: it ends in a RangeError that is caught, and the function works after it.
const deep = make('maglev', i => i === 2000 ? 'if (at >= 0) n += g(at + 1)' : `a = (a + ${i}) | 0; if (a & 1) b += 1`)
let depth = 0
const down = at => { depth = at; deep(at, undefined, down); return 1 }
try { down(0); print('no end') } catch (e) { print('deep', e instanceof RangeError, depth > 100) }
depth = 0; const few = at => { if (at < 60) deep(at, undefined, few); depth++; return 1 }
few(0); print('deep', depth, deep(-1))
