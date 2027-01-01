// Writes lazy-<n>.js: the operations of lazy.template, shared out so that each file ends in seconds.
import fs from 'node:fs'; import path from 'node:path';
const here = import.meta.dirname, parts = 10, text = fs.readFileSync(path.join(here, 'lazy.template'), 'utf8');
for (let i = 0; i < parts; i++) fs.writeFileSync(path.join(here, `lazy-${i}.js`), text.replace('const turbo=', `// Made by gen-lazy.mjs.\nconst PART=${i},PARTS=${parts};const turbo=`));
