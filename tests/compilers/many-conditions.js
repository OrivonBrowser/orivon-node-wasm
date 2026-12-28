// Flags: --allow-natives-syntax
// Native: --no-maglev
// 9,000 conditions in one function. Maglev copied all it knew at each of them, gigabytes for one like this, and the process ended. (That of Node 24 still does: its answer is recorded without.)
const COUNT = 9000
let body = 'let b = x + 1, c = x * 2, d = 0.5;'
for (let i = 0; i < COUNT; i++) body += `if ((x & ${1 << i % 7}) === ${i % 3}) { b = (b + ${i}) | 0 } else { c ^= b; d += 0.5 }`
const f = Function('x', body + 'return [b, c, d].join()');
%PrepareFunctionForOptimization(f)
const before = []
for (let i = 0; i < 32; i++) before.push(f(i));
%OptimizeMaglevOnNextCall(f)
let same = 0
for (let i = 0; i < 3000; i++) if (f(i % 32) === before[i % 32]) same++
print(same, before[0], before[31], f('5'), f(2.5), f({ valueOf: () => 3 }))
