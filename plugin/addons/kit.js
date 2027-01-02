// The compiler kit, orivon-wasix, that is on PATH, and the one whose libraries fit this Node.js.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'

/** The versions whose add-ons run here: the one this Node.js was built with, and the one of `orivon-sdk` 0.11.0. C++'s own library of another may ask for functions of the C library that this program, which has it for both, lacks. */
export const KITS = ['0.1.1', '0.4.3']

/** What the kit says of itself in its file VERSION, '' where it says nothing; undefined where none is on `path`. */
export function kitOn (path = '') {
  const bin = path.split(delimiter).find((folder) => existsSync(join(folder, 'orivon-cc')))
  if (bin === undefined) return undefined
  try { return readFileSync(join(dirname(realpathSync(join(bin, 'orivon-cc'))), '../VERSION'), 'utf8') } catch { return '' }
}

/** What to say where the kit on `path` is another one. */
export function otherKit (path) {
  const version = /^orivon-wasix (\S+)/.exec(kitOn(path) ?? '')?.[1]
  return version === undefined || KITS.includes(version) ? undefined
    : `warning: the orivon-wasix kit on PATH is ${version}, and this Node.js takes add-ons of ${KITS.join(' and ')}: one in C++ of another may end the program as it is loaded. Put one of these first on PATH`
}
