// Limit: 240
// Lanes: each extract_lane and replace_lane with each lane, constants of a vector, shuffles of every pattern that V8 knows by name and of random ones, one operand twice or none.
import('./lib.mjs').then(({ askOps, OPS, op, LET, EDGE }) => {
  const list = []; for (const [n, c, sig, g] of OPS) if (/^simd_1_operand/.test(g) && !/f16x8/.test(n)) for (let l = 0; l < +n.split(/x|\./)[1]; l++) { const of = n.startsWith('i8') || n.startsWith('i16') ? 'i32' : n.split('x')[0]; list.push([`${n} ${l}`, [...op(c), l], /replace/.test(n) ? ['v128', of] : ['v128'], /replace/.test(n) ? 'v128' : of]); }
  EDGE.v128.forEach((b, i) => list.push([`v128.const ${i}`, [0xfd, 12, ...Array.from({ length: 16 }, (_, k) => Number(b >> BigInt(8 * k) & 255n))], [], 'v128']));
  const some = EDGE.v128.slice(2, 8), R = Array.from({ length: 16 }, (_, i) => i), P = new Map(), put = (n, f) => P.set(n, R.map(f));
  for (const w of [1, 2, 4, 8]) { const lane = (i) => Math.floor(i / w), k = 16 / w, at = (l, i) => l * w + i % w; for (let l = 0; l < 2 * k; l++) { put(`splat${w} ${l}`, (i) => at(l, i)); for (const r of [0, k - 1]) put(`replace${w} ${l} ${r}`, (i) => at(lane(i) === r ? l : lane(i), i)); }
    put(`ziplow${w}`, (i) => at((lane(i) >> 1) + (lane(i) & 1 ? k : 0), i)); put(`ziphigh${w}`, (i) => at((lane(i) >> 1) + k / 2 + (lane(i) & 1 ? k : 0), i)); put(`even${w}`, (i) => at(2 * lane(i), i)); put(`odd${w}`, (i) => at(2 * lane(i) + 1, i)); put(`trneven${w}`, (i) => at((lane(i) & ~1) + (lane(i) & 1 ? k : 0), i)); put(`trnodd${w}`, (i) => at((lane(i) | 1) + (lane(i) & 1 ? k - 0 : 0), i)); put(`blend${w}`, (i) => at(lane(i) + (lane(i) % 3 ? 0 : k), i));
    if (w < 8) for (const g of [2, 4, 8].filter((g) => g * w <= 16 && g * w <= 8)) put(`reverse${w} in ${g * w}`, (i) => at(lane(i) ^ (g - 1), i)); }
  for (let k = 1; k < 32; k += 2) put(`concat ${k}`, (i) => (i + k) % 32); put('reverse', (i) => 15 - i); let x = 12345; const rnd = () => (x = Math.imul(x, 1103515245) + 12345 >>> 0) >>> 16;
  for (let n = 0; n < 60; n++) { put(`random ${n}`, () => rnd() % 32); put(`random4 ${n}`, ((l) => (i) => l[i >> 2] * 4 + i % 4)([rnd() % 8, rnd() % 8, rnd() % 8, rnd() % 8])); put(`random2 ${n}`, ((l) => (i) => l[i >> 1] * 2 + i % 2)(R.map(() => rnd() % 16))); }
  for (const [n, p] of P) list.push([`shuffle ${n}`, [0xfd, 13, ...p], ['v128', 'v128'], 'v128', 0, [some, some]]);
  askOps(list, { simd: true, short: true }); });
