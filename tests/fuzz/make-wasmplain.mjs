// The modules of make-wasm.mjs, mode 'plain'.
import { program as wasm } from './make-wasm.mjs';
export const program = (seed) => wasm(seed, 'plain');
