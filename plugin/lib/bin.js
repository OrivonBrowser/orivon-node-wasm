// The commands of node_modules/.bin where npm, yarn or pnpm made them on Windows, which has no links to give away: `x` is a
// script of the shell that runs the command, with `x.cmd` and `x.ps1` beside it for Windows' own shells.
import { readFileSync } from 'node:fs'
import { join, posix } from 'node:path'

/** The head all of them write, and the line that runs the command. */
const HEAD = /^#!\/bin\/sh\r?\nbasedir=\$\(dirname "\$\(echo "\$0" \| sed -e 's,\\\\,\/,g'\)"\)/
const RUNS = /^\s*(?:exec\s.*)?"\$basedir\/([^"]+)"\s+"\$@"\s*$/gm

/** What the script at `absolute` runs, from the folder it is in, or `undefined` for any other file. */
export function commandOf (absolute) {
  let text
  try { text = readFileSync(absolute, 'latin1') } catch { return undefined }
  if (!HEAD.test(text)) return undefined
  const last = [...text.matchAll(RUNS)].at(-1)
  return last === undefined ? undefined : posix.normalize(Buffer.from(last[1], 'latin1').toString())
}

/** Whether `name`, one of `names` in the folder `dir`, is there for Windows' own shells beside such a script. */
export function forWindows (dir, name, names) {
  const command = /^(.+)\.(?:cmd|ps1)$/.exec(name)?.[1]
  return command !== undefined && names.has(command) && commandOf(join(dir, command)) !== undefined
}
