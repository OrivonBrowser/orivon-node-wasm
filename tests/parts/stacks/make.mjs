// make.mjs: writes compose-<place>.js from compose.body, one for each place that the recursions run in. Then `node24 ../run.mjs --record stacks`.
import fs from 'node:fs'; import path from 'node:path';
const here = import.meta.dirname, body = fs.readFileSync(path.join(here, 'compose.body'), 'utf8');
for (const place of ['main', 'deep', 'generator', 'async', 'timer', 'promising', 'continuation', 'realm', 'worker']) fs.writeFileSync(path.join(here, `compose-${place}.js`), body.replaceAll('PLACE', place));
