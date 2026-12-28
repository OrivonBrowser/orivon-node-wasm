// The modules of make-wasm.mjs, mode 'i64'.
import { program as wasm } from './make-wasm.mjs';
export const program = (seed) => wasm(seed, 'i64');
