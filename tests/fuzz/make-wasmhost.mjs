// The modules of make-wasm.mjs, mode 'host'.
import { program as wasm } from './make-wasm.mjs';
export const program = (seed) => wasm(seed, 'host');
