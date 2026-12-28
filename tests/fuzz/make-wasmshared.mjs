// The modules of make-wasm.mjs, mode 'shared'.
import { program as wasm } from './make-wasm.mjs';
export const program = (seed) => wasm(seed, 'shared');
