// What a package needs to run on this Node.js where its own code expects an older one, or a computer it has machine code for. It is
// asked for by variables of the start alone: no file of the project or of a package is changed.
import { readFileSync } from 'node:fs'
import { hint } from './findings.js'

const FOLDER = '/usr/lib/node/compat'
/** What reads `buffer.SlowBuffer` as it loads: the one package behind jsonwebtoken that did, until its author mended both lines of it, and one that holds a copy. */
const SLOW_BUFFER = { jwa: /^(?:0|1\.[0-3]|1\.4\.[01]|2\.0\.0)(?:\.|$)/, ueberdb2: /^[0-5]\./ }

/**
 * `{ env, files, findings }` for the packages of node_modules, `packages` being their manifests by folder, and `lines` the
 * command lines of the start. `version` is Node.js's own.
 */
export function compat (packages, lines, version) {
  const out = { env: {}, files: [], findings: [] }
  const major = Number.parseInt(version, 10)
  const before = (name) => {
    const path = `${FOLDER}/${name}.js`
    out.files.push({ path, bytes: readFileSync(new URL(`../runtime/${name}.cjs`, import.meta.url)) })
    out.env.NODE_OPTIONS = [out.env.NODE_OPTIONS, `--require=${path}`].filter(Boolean).join(' ')
  }
  const [slow, { name, version: own } = {}] = [...packages].find(([, one]) => Object.hasOwn(SLOW_BUFFER, one.name ?? '') && SLOW_BUFFER[one.name].test(one.version)) ?? []
  if (slow !== undefined && major >= 25) {
    before('slow-buffer')
    out.findings.push(hint(slow, `${name} ${own} reads buffer.SlowBuffer, which Node.js ${version} has no more: the program gets it back`))
  }
  const next = [...packages.values()].find((manifest) => manifest.name === 'next')
  if (next === undefined) return out
  if (major >= 27) {
    before('plain-headers')
    out.findings.push(hint('node_modules/next', `next ${next.version} calls request.headers.hasOwnProperty, which Node.js ${version} has no more: a server's requests get it back`))
  }
  // Turbopack is machine code alone. This is the one way to ask next for webpack that is no argument of the command, and it refuses
  // to start where a flag asks for the other one.
  const both = lines.join('\n')
  if (/\bnext\s+(?:dev|build)\b/.test(both) && !/--(?:turbo(?:pack)?|webpack)\b|\bTURBOPACK=/.test(both)) {
    out.env.IS_WEBPACK_TEST = '1'
    out.findings.push(hint('node_modules/next', 'next bundles with webpack in the site: Turbopack has no WebAssembly build'))
  }
  return out
}
