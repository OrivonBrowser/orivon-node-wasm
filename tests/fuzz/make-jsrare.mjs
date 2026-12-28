// The programs of make-js.mjs with the statements of rare-js.mjs in them.
import { program as short } from './make-js.mjs'; import { rare } from './rare-js.mjs';
export const program = (seed) => short(seed, false, seed % 8 === 0, seed % 3 === 0, rare);
