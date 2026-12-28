// make-jsrare.mjs without the deep recursion: for the sides that collect all the time.
import { program as short } from './make-js.mjs'; import { rare } from './rare-js.mjs';
export const program = (seed) => short(seed, false, seed % 8 === 0, seed % 3 === 0, (m) => rare(m, true));
