// The programs of make-js.mjs with the rare parts of the language in them.
import { program as short } from './make-js.mjs';
export const program = (seed) => short(seed, false, seed % 4 === 0, true);
