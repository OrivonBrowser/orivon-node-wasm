// The host a build takes. The page starts Node.js through `orivon-node-shim/programs`, which orivon-sdk answers with its own
// orivon-shim: one before 0.15.0 has no such module, and the program is
// proven with LEAST_HOST.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { problem } from './findings.js'

export const LEAST_HOST = '0.16.3'

/** The version of the orivon-shim that the project's orivon-sdk loads; undefined where neither is installed with the project. */
export function hostVersion (dir) {
  for (let at = resolve(dir); ; at = dirname(at)) {
    for (const where of ['node_modules/orivon-sdk/node_modules/orivon-shim', 'node_modules/orivon-shim']) {
      const file = join(at, where, 'package.json')
      if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).version
    }
    if (dirname(at) === at) return undefined
  }
}

const older = (a, b) => {
  const [x, y] = [a, b].map((version) => version.split(/[.+-]/).slice(0, 3).map(Number))
  const at = x.findIndex((part, i) => part !== y[i])
  return at !== -1 && x[at] < y[at]
}

export function hostFindings (dir) {
  const version = hostVersion(dir)
  if (version === undefined || !older(version, LEAST_HOST)) return []
  return [problem('package.json', `your orivon-sdk brings orivon-shim ${version}, and Node.js in a tab needs ${LEAST_HOST} or later: update orivon-sdk, or write "overrides": { "orivon-shim": "${LEAST_HOST}" } in package.json and run npm install`)]
}
