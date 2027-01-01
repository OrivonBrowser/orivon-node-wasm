// Limit: 240
// Every instruction of vectors that computes with or converts floating point numbers; as simd-int.js.
import('./lib.mjs').then(({ askOps, OPS, op, laneOf, LET }) => askOps(OPS.filter(([n, c, sig, g]) => g === 'simd_mvp_0_operand' && /^f|f32x4|f64x2/.test(n) && !/f16x8/.test(n)).map(([n, c, sig]) => [n, op(c), [...sig.slice(2)].map((x) => LET[x]), LET[sig[0]], laneOf(n)]), { simd: true, short: true }));
