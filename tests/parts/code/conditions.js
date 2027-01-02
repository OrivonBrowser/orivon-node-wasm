// Flags: --allow-natives-syntax
// Tiers: sparkplug, maglev, turbofan, turbolev, default
// Every comparison as a branch, as its opposite, as a value, as the end of a loop and as one of two conditions, on words with a sign, words without one, small integers, doubles and BigInts of 64 bits, at
// their edges; and what adds, subtracts and multiplies up to an overflow and then branches on it.
const I = [0, 1, -1, 2, 1073741823, 1073741824, -1073741824, -1073741825, 2147483647, -2147483648, 2147483646, -2147483647, 65535, 65536, 255], D = [0, -0, 0.5, -0.5, NaN, Infinity, -Infinity, 2147483648, 4294967295, -2147483649, 5e-324, 9007199254740992, 1, -1];
const B = [0n, 1n, -1n, 9223372036854775807n, -9223372036854775808n, 4294967296n, 4294967295n, -4294967296n, 2147483648n];
const OPS = ['<', '<=', '>', '>=', '===', '!==', '==', '!='];
const KINDS = { int: [I, (v) => `(${v} | 0)`], uint: [I, (v) => `(${v} >>> 0)`], smi: [[0, 1, -1, 7, 1073741823, -1073741824, 1000], (v) => v], double: [D, (v) => v], mixed: [[...I.slice(0, 9), ...D.slice(0, 6)], (v) => v], big: [B, (v) => `BigInt.asIntN(64, ${v})`], ubig: [B, (v) => `BigInt.asUintN(64, ${v})`], half: [I, (v) => `((${v}) << 16 >> 16)`], byte: [I, (v) => `(${v} & 255)`] };
const SHAPES = { branch: (c) => `if (${c}) return 'y'; return 'n';`, not: (c) => `if (!(${c})) return 'n'; return 'y';`, value: (c) => `return ${c} ? 'y' : 'n';`, loop: (c) => `let k = 0; while (${c}) { if (++k > 1) break; } return k > 1 ? 'y' : 'n';`, until: (c) => `let k = 0; do { if (++k > 1) break; } while (${c}); return k > 1 ? 'y' : 'n';`,
  both: (c) => `if (k0 === 1 && ${c}) return 'y'; return 'n';`, either: (c) => `if (k0 === 2 || ${c}) return 'y'; return 'n';`, select: (c) => `const r = ${c}; let t = 3; if (r) t = 5; return t === 5 ? 'y' : 'n';` };
const run = (f, list) => { %PrepareFunctionForOptimization(f); for (const a of list) for (const b of list) f(a, b, 1); %OptimizeMaglevOnNextCall(f); let s = ''; for (const a of list) for (const b of list) s += f(a, b, 1); %OptimizeFunctionOnNextCall(f); let u = ''; for (const a of list) for (const b of list) u += f(a, b, 1); return s === u ? s : s + ' then ' + u; };
const packed = (s) => { let h = 0, y = 0; for (let i = 0; i < s.length; i++) { h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; y += s[i] === 'y'; } return `${s.length} ${y} ${h}`; };
for (const [kind, [list, as]] of Object.entries(KINDS)) for (const op of OPS) { const first = new Set();
  for (const [shape, text] of Object.entries(SHAPES)) { first.add(packed(run(new Function('a', 'b', 'k0', text(`${as('a')} ${op} ${as('b')}`)), list))); }
  // With a constant on the right, which has instructions of its own.
  const consts = list.slice(0, 6).map((c) => packed(run(new Function('a', 'b', 'k0', `if (${as('a')} ${op} ${as(typeof c === 'bigint' ? c + 'n' : Object.is(c, -0) ? '(-0)' : `(${c})`)}) return 'y'; return 'n';`), list)));
  print(kind, op, [...first].join(' DIFFERENT '), consts.join(',')); }
// Overflow: the sum or product that no longer fits, seen by a branch.
const SUM = { add: 'a + b', sub: 'a - b', mul: 'a * b', neg: '-a + b * 0', inc: 'a + 1', dec: 'a - 1', shl: 'a << (b & 31)', shr: 'a >> (b & 31)', shru: 'a >>> (b & 31)', imul: 'Math.imul(a, b)', and: 'a & b', or: 'a | b', xor: 'a ^ b', div: 'a / b', mod: 'a % b' };
for (const [name, text] of Object.entries(SUM)) for (const warm of [[1, 2, 3], I]) { const f = new Function('a', 'b', `const r = ${text}; if (r > 1073741823) return 'big' + r; if (r < 0) return 'neg' + r; if (!r) return 'zero' + (1 / r) + r; return r;`); %PrepareFunctionForOptimization(f); for (const a of warm) for (const b of warm) f(a, b); %OptimizeMaglevOnNextCall(f); f(warm[0], warm[1]);
  const all = () => { let s = ''; for (const a of I) for (const b of I) s += f(a, b) + ','; return s; }; const s = all(); %PrepareFunctionForOptimization(f); all(); %OptimizeFunctionOnNextCall(f); const u = all(); print(name, warm.length, packed(s), s === u); }
