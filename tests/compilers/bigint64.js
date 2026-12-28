// Flags: --allow-natives-syntax
// BigInt of 64 bits where the optimizing compiler makes machine words of them: every operator at the edges of 32 and 64 bits, what a call, a deopt, a slot and a full set of registers do to them.
const edges = [0n, 1n, -1n, 2n, 7n, 0xffffffffn, 0x100000000n, -0xffffffffn, -0x100000000n, 0x7fffffffn, 0x80000000n, -0x80000000n, 0x7fffffffffffffffn, 0x8000000000000000n, -0x8000000000000000n, -0x7fffffffffffffffn, -0x8000000000000001n, 0xffffffffffffffffn, 0x10000000000000000n, 0x123456789abcdef0n, -0x123456789abcdef0n, 1n << 100n, -(1n << 100n) - 5n];
const buf = new ArrayBuffer(64), s64 = new BigInt64Array(buf), u64 = new BigUint64Array(buf), dv = new DataView(buf);
const fs = {};
const add = (name, text) => { fs[name] = new Function('s64', 'u64', 'dv', `return function f(a, b) { ${text} }`)(s64, u64, dv); };
for (const [n, op] of Object.entries({ add: '+', sub: '-', mul: '*', and: '&', or: '|', xor: '^' })) for (const w of [64, 63, 33, 32, 1, 0]) for (const k of ['asUintN', 'asIntN']) add(`${n} ${k} ${w}`, `return BigInt.${k}(${w}, a ${op} b);`);
for (const k of [0, 1, 31, 32, 33, 63, 64, 65, -1, -33]) { add(`shl ${k}`, `return BigInt.asUintN(64, a << ${k}n) + b;`); add(`shr ${k}`, `return BigInt.asUintN(64, a) >> ${k}n;`); add(`sar ${k}`, `return BigInt.asIntN(64, a) >> ${k}n;`); }
add('neg', 'return BigInt.asIntN(64, -a);'); add('not', 'return BigInt.asUintN(64, ~a);');
for (const op of ['<', '<=', '>', '===', '==']) { add(`cmp s ${op}`, `return BigInt.asIntN(64, a) ${op} BigInt.asIntN(64, b);`); add(`cmp u ${op}`, `return BigInt.asUintN(64, a) ${op} BigInt.asUintN(64, b) ? 1 : 2;`); }
for (const c of ['3n', '10n', '-7n', '8n', '1n', '-1n']) { add(`div ${c}`, `return BigInt.asIntN(64, a) / ${c} + BigInt.asUintN(64, b) / ${c};`); add(`mod ${c}`, `return BigInt.asIntN(64, a) % ${c} ^ BigInt.asUintN(64, b) % ${c};`); }
add('store s', 's64[1] = a; u64[2] = b; return s64[1] ^ u64[2] + u64[1];'); add('dv', 'dv.setBigInt64(3, a); dv.setBigUint64(16, b, true); return dv.getBigUint64(3) + dv.getBigInt64(16, true) * 3n + dv.getBigInt64(5) + dv.getBigUint64(17);');
add('int', 'let s = 0n; for (let i = -3; i < 4; i++) s = BigInt.asIntN(64, s * 31n + BigInt(i) + a); return s ^ BigInt(4294967295) ^ b;');
add('phi', 'let x = BigInt.asUintN(64, a), y = BigInt.asUintN(64, b); for (let i = 0; i < 9; i++) { const t = x; x = y; y = BigInt.asUintN(64, t + (i & 1 ? y : 5n)); } return [x, y].join();');
add('truth', 'return (BigInt.asUintN(64, a) ? 1 : 0) + (BigInt.asIntN(32, b) ? 2 : 0);');
// More words of 64 bits than there are registers, live over a call, with Numbers between them.
add('many', `let n = 1; ${Array.from({ length: 24 }, (_, i) => `let v${i} = BigInt.asUintN(64, a * ${i + 3}n + b), m${i} = n * ${i} | 0;`).join(' ')} for (let i = 0; i < 6; i++) { ${Array.from({ length: 24 }, (_, i) => `v${i} = BigInt.asUintN(64, v${(i * 7 + 1) % 24} ^ v${i} << ${i}n); m${i} = m${(i * 5 + 2) % 24} + ${i} | 0;`).join(' ')} n = Math.max(n, String(n).length); } return [${Array.from({ length: 24 }, (_, i) => `v${i}, m${i}`).join(', ')}].join();`);
// The frame that a deopt makes holds words of 64 bits: signed, unsigned, in an object that was never allocated, and constants.
let tripped = 0; globalThis.trip = () => tripped;
add('deopt', 'const u = BigInt.asUintN(64, a * 3n), s = BigInt.asIntN(64, b - 5n), o = { u, s, k: 0x8000000000000001n }; const t = trip(); const r = t + 1; return [u, s, o.u, o.s, o.k, r].join();');
const h = (t) => { let x = 0; for (let i = 0; i < t.length; i++) x = x * 31 + t.charCodeAt(i) | 0; return x; };
const show = (v) => typeof v === 'bigint' ? 'n' + v : String(v);
for (const [name, f] of Object.entries(fs)) {
  const all = () => { const l = []; for (const a of edges) for (const b of edges) { let r; try { r = show(f(a, b)); } catch (e) { r = e.name; } l.push(r); } return l.join(' '); };
  const compare = (tier, was, now) => { if (was !== now) { const x = was.split(' '), y = now.split(' '), i = x.findIndex((v, j) => v !== y[j]); print(`DIFFERS ${name} ${tier}: ${edges[i / edges.length | 0]} ${edges[i % edges.length]}: ${x[i]} not ${y[i]}`); } };
  tripped = 0; %PrepareFunctionForOptimization(f); const first = all();
  %OptimizeMaglevOnNextCall(f); compare('maglev', first, all());
  %PrepareFunctionForOptimization(f); f(1n, 2n); f(-5n, 3n); %OptimizeFunctionOnNextCall(f); compare('turbofan', first, all());
  if (name === 'deopt') { for (const v of [1.5, 'x']) { tripped = 0; %PrepareFunctionForOptimization(f); f(1n, 2n); %OptimizeFunctionOnNextCall(f); f(1n, 2n); tripped = v; print(show(f(-0x7000000000000000n, 0x7000000000000000n))); } }
  print(`${name} ${h(first)}`);
}
