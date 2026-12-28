// The programs of make-js.mjs without the functions whose last bit is the C library's to choose, to compare with another build: Math.pow and Math.tanh in V8 15.6 call it.
// NW_OLD=1 is for an older V8 (node-side.sh), whose sin, exp and so on were other code.
import { program as short } from './make-js.mjs';
const names = process.env.NW_OLD ? /Math\.(sin|cos|tan|exp|log|atan|log2|log1p|expm1|tanh|asinh|cbrt)\(/g : /Math\.(tanh)\(/g;
export const program = (seed) => { const t = short(seed).replaceAll(' ** ', ' + ').replace(names, 'Math.sqrt('); return process.env.NW_OLD ? t.replaceAll('Math.atan2(', 'Math.max(') : t; };
