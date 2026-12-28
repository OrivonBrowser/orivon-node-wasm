// Flags: --allow-natives-syntax
// A value that ToNumber takes from a string is made by a call, and what the registers held before it is there after it: values the function still needs, and the string itself.
class Refused { constructor(name, port, zero) { this.port = port; } }
const port = (value, name = 'Port', zero = true) => {
  if ((typeof value !== 'number' && typeof value !== 'string') ||
      (typeof value === 'string' && value.length === 0) ||
      +value !== (+value >>> 0) || value > 0xFFFF || (+value === 0 && !zero)) throw new Refused(name, value, zero);
  return value | 0;
};
const sum = (a, b, c, d) => { const x = +a, y = +b, z = +c, w = +d; return a + b + c + d + '=' + (x + y + z + w); };
%PrepareFunctionForOptimization(port); %PrepareFunctionForOptimization(sum);
for (let i = 1; i < 30; i++) { port(i); port(`${i}`); sum(i, `${i}`, `${i}`, i); }
%OptimizeMaglevOnNextCall(port); %OptimizeMaglevOnNextCall(sum);
for (const v of [3, '77', '0x888', '0b101', ' 12 ']) print(port(v));
print(sum('1', '2', '3', '4'), sum('0x10', 'x', '3', 4), sum(1, '2', 3, '4'));
