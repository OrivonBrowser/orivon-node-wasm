// The engine `orivon` of ../run.py: a program started in a tab of the browser that lab.test.ts holds open. The protocol is that of ../tab-engine/serve.mjs:
// `serve <folder> <disk> <program> <path>` reads one JSON line {args, env, cwd} for each start, writes what the program prints on 1 and 2 and its status on 3. The tests lie on the site's own disk, at the paths they
// have on this computer below the site's folder, so every path that is an argument has that folder put in front.
import { writeSync } from 'node:fs'; import { constants } from 'node:os'; import { createInterface } from 'node:readline'; import { moved, start, to } from './client.mjs';
const [what, , , , inside] = process.argv.slice(2);
if (what !== 'serve') process.exit(0);
writeSync(3, 'ready\n');
for await (const line of createInterface({ input: process.stdin })) {
  const { args, env, cwd } = JSON.parse(line);
  const said = await start({ program: inside.split('/').at(-1), args: args.map(moved), cwd: cwd.slice(1), env: Object.fromEntries(env.map((each) => [each.slice(0, each.indexOf('=')), each.slice(each.indexOf('=') + 1)])), limit: 3600 }).catch((error) => ({ code: 'gone', out: '', err: `\nthe page is gone: ${error.message}\n` }));
  to(1, said.out); to(2, said.err);
  writeSync(3, `${typeof said.code === 'string' && constants.signals[said.code] ? 128 + constants.signals[said.code] : typeof said.code === 'number' ? said.code : said.code === 'gone' ? 'gone' : 126}\n`);
}
