// The modules of make-wasm.mjs, mode 'jspi'.
import { program as wasm } from './make-wasm.mjs';
export const program = (seed) => wasm(seed, 'jspi');
