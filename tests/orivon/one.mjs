// One program in the site's tab that lab.test.ts holds open, as a command: one.mjs d8|node [argument]... The arguments that are paths of this computer below /home or /tmp are looked for on the site's own disk (NW_DISK, `lab.sh files`).
import { constants } from 'node:os'; import { moved, start, to } from './client.mjs';
const [program, ...args] = process.argv.slice(2);
const said = await start({ program, args: args.map(moved), cwd: process.cwd().slice(1), limit: 3600 });
to(1, said.out); to(2, said.err); process.exit(typeof said.code === 'number' ? said.code : 128 + (constants.signals[said.code] ?? 0));
