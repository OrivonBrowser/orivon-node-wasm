// Flags: --always-sparkplug --no-maglev --no-turbofan
// A function whose baseline code the engine cannot optimize: 2,500 statements, 146 KB of bytecode.
let body = 'let s = 0;';
for (let i = 0; i < 2500; i++) body += `if (a[${i % 7}] > ${i % 13}) { s += a[${i % 5}] * ${i}; } else { s ^= o.x${i % 9}; }`;
const f = new Function('a', 'o', body + 'return s;');
const o = { x0: 1, x1: 2, x2: 3, x3: 4, x4: 5, x5: 6, x6: 7, x7: 8, x8: 9 };
let r = 0;
const end = Date.now() + 20000;
for (let k = 0; k < 64; k++) r += f([k & 15, 3, 9, 1, 12, 5, 7], o);
while (Date.now() < end) f([3, 3, 9, 1, 12, 5, 7], o);
print(r);
