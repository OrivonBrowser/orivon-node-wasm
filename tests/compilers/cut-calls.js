// Flags: --allow-natives-syntax --expose-gc --wasm-code-max-whole-joins=12 --wasm-code-part-joins=12
// Optimized functions that the engine gets in parts while others call them, know them, and hold copies of them: calls out of a later part, of the function itself, with too few and too many arguments, exceptions, deopts and stack traces through them.
const pad = (from, n) => Array.from({ length: n }, (_, i) => `if (x === ${1000 + from + i}) { t += "${i}"; x = x * 3 | 0; }`).join('\n');
const make = (name, head, tail) => (0, eval)(`(function ${name}(x, y, z) { let t = ""; ${pad(0, 30)}\n ${head}\n ${pad(30, 30)}\n ${tail} })`);
const tiers = { maglev: f => { %OptimizeMaglevOnNextCall(f); }, turbofan: f => { %OptimizeFunctionOnNextCall(f); } };
const warm = (f, tier) => { %PrepareFunctionForOptimization(f); f(1, 2, 3); f(2, 3, 4); tiers[tier](f); f(3, 4, 5); };
const names = e => e.stack.split('\n').slice(1, 4).map(l => l.trim().split(' ')[1]).join();
const show = [];
for (const outer of ['maglev', 'turbofan']) for (const inner of ['maglev', 'turbofan']) {
  // Itself, from its middle, and the values that wait meanwhile, a float among them.
  globalThis.self = make('self', 'const f = x * 1.5, r = x > 0 && x < 500 ? self(x - 1, y + 1, z) : 0;', 'return r + f + (z === undefined ? 1000 : z);'); warm(self, inner);
  show.push(self(300, 1, 2), self(7, 1), self(7, 1, 2, 3, 4), self());
  globalThis.leaf = make('leaf', 'if (x < 0) throw new RangeError(["below", x, y, z].join());', 'return x + (y === undefined ? 0.5 : y);'); warm(leaf, inner);
  globalThis.middle = make('middle', 'const a = leaf(x, y), b = leaf(x);', 'return a + b + leaf(x, y, z, t);'); warm(middle, inner);
  globalThis.top_ = make('top_', 'let a = 0; for (let i = 0; i < 3; i++) { try { a += middle(x - i, y, z); } catch (e) { a += names(e) + e.message; } }', 'return a + ":" + leaf(5, x) + t;'); globalThis.names = names; warm(top_, outer);
  for (let i = 0; i < 300; i++) top_(i, 1, 2);
  show.push(top_(9, 1, 2), top_(1, 1, 2), top_(1000, 1, 2), top_(1031, 2.5, 'z'), top_(-5));
  // The copy that the callers hold is of code that is no more, then of code that is there again.
  %DeoptimizeFunction(leaf); show.push(top_(1, 1, 2)); warm(leaf, outer); show.push(top_(1, 1, 2)); %DeoptimizeFunction(middle); gc(); show.push(top_(1, 1, 2)); warm(middle, outer); warm(top_, outer); show.push(top_(1, 1, 2));
  // The callee takes the code of those that wait for it away, in the middle of each, and moves what they hold.
  globalThis.breaks = make('breaks', 'if (x === 77) { %DeoptimizeFunction(waits); %DeoptimizeFunction(breaks); gc(); }', 'return { v: x * 2 };'); globalThis.waits = make('waits', 'const o = { w: x + 0.25 }, a = breaks(x), b = breaks(x + 1);', 'return [o.w, a.v, b.v, y, z, t].join();');
  warm(breaks, inner); warm(waits, outer); show.push(waits(77, 1.5, 'q'), waits(78, 1.5, 'q')); warm(breaks, outer); warm(waits, inner); show.push(waits(77, 1.5, 'q'), waits(76));
  // Whichever has code first; and one that is only known by what it is called with.
  globalThis.even = make('even', 'const r = x === 0 ? 1 : odd(x - 1);', 'return r;'); globalThis.odd = make('odd', 'const r = x === 0 ? 0 : even(x - 1);', 'return r;'); warm(even, inner); warm(odd, outer); warm(even, outer);
  globalThis.any = make('any', 'const r = typeof y === "function" ? y(x, z) : y;', 'return r;'); warm(any, outer);
  show.push(even(700), odd(701), even(701), any(4, self, 9), any(4, leaf, 9), any(4, Math.max, 9), any(4, function () { return this === undefined ? 'none' : typeof this + arguments.length; }, 9));
  // To the end of the stack and back, twice.
  globalThis.deep = make('deep', 'const r = deep(x + 1, y, z);', 'return r + 1;'); warm(function () { try { deep(1); } catch (e) { return e.name; } }, inner);
  for (let i = 0; i < 2; i++) try { deep(0, 1, 2); } catch (e) { show.push(e.name); }
  show.push(top_(1, 1, 2));
}
print(show.join('\n'));
