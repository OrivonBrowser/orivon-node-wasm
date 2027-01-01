// Every instruction of the kind i64 at its edges: operands from memory, parameters, constants, locals; its result stored, dropped, branched on; with 0, 6 and 20 values alive beside it.
import('./lib.mjs').then(({ askOps, simple }) => askOps(simple((n) => /^i64\.(?!trunc|reint|extend)/.test(n))));
