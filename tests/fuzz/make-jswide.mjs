// The programs of make-js.mjs with many values alive in every function.
import { program as short } from './make-js.mjs';
export const program = (seed) => short(seed, false, true);
