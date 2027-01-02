// Exceptions of WebAssembly: ../parts/wasm/exn.mjs says of what kind. The program holds the module as bytes and how it is run as text.
import { module, run } from '../parts/wasm/exn.mjs'; import fs from 'node:fs'; import path from 'node:path';
const text = fs.readFileSync(path.join(import.meta.dirname, '../parts/wasm/exn.mjs'), 'utf8'), tags = /^const TAGS = .*?;/m.exec(text)[0];
export const program = (seed) => { const { bytes, count } = module(seed); return `{ ${tags}\n${run}\nconst l = []; const it = { bytes: new Uint8Array([${[...bytes]}]), count: ${count} };\ntry { run(it, (t) => print(t), { collect: (v) => typeof gc === 'function' && gc({ type: v & 2 ? 'minor' : 'major' }) }); } catch (e) { print('no module: ' + e.message); } }\n`; };
