// A site may hold 512 MiB. What packages carry that no program reads as it runs goes out where the project is over that, the most useless first and no more than it takes.
import { statSync } from 'node:fs'
import { hint, warning } from './findings.js'

/** The most bytes an installed site may have, Node.js and the page in it. */
export const MOST_SITE_BYTES = 512 * 1024 * 1024
const KINDS = [
  ['source maps', /\.map$/],
  ['C and C++ sources', /\.(?:c|cc|cpp|cxx|h|hh|hpp|hxx|gyp|gypi|a|o|tar\.gz)$/],
  ['documents', /\.(?:md|markdown)$/i],
  ['type declarations', /\.d\.[cm]?ts$/]
]
/** What stays whatever its kind: a package goes out with its licence and its notices, and TypeScript compiles nothing without the declarations of its own library. */
const KEPT = /(?:licen[cs]e|copying|copyright|notice)[^/]*$|(?:^|\/)licen[cs]es\/|(?:^|\/)typescript\/lib\//i
const MIB = 2 ** 20

const sizeOf = ({ absolute, bytes }) => bytes?.length ?? statSync(absolute).size

/** `files` within `room` bytes, `{ files, findings }`. What orivon.ignore says is done already. */
export function slim (files, room) {
  let size = 0
  const sizes = new Map(files.map((file) => { const own = sizeOf(file); size += own; return [file, own] }))
  if (size <= room) return { files, findings: [] }
  const before = size
  const out = []
  let left = files
  for (const [name, pattern] of KINDS) {
    if (size <= room) break
    const gone = new Set(left.filter(({ path }) => path.includes('node_modules/') && pattern.test(path) && !KEPT.test(path)))
    if (gone.size === 0) continue
    for (const file of gone) size -= sizes.get(file)
    left = left.filter((file) => !gone.has(file))
    out.push(name)
  }
  const findings = []
  if (out.length > 0) findings.push(hint('node_modules', `with Node.js the project's ${Math.round(before / MIB)} MiB are more than a site may hold (${MOST_SITE_BYTES / MIB} MiB), so its packages ship without ${out.join(', ')}: ${Math.round(size / MIB)} MiB`))
  if (out.includes('type declarations') && left.some(({ path }) => path.endsWith('node_modules/typescript/package.json'))) findings.push(warning('node_modules/typescript', 'the packages ship without their type declarations, which a start that compiles TypeScript reads (`tsc`, `nest start`): start what the build wrote instead, such as `node dist/main.js`, or leave out what the program does not need'))
  if (size > room) {
    const packages = new Map()
    for (const file of left) {
      const name = /^node_modules\/(?:@[^/]+\/)?[^/]+/.exec(file.path)?.[0] ?? file.path.split('/')[0]
      packages.set(name, (packages.get(name) ?? 0) + sizes.get(file))
    }
    const largest = [...packages].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, bytes]) => `${name} ${Math.round(bytes / MIB)} MiB`)
    findings.push(warning(largest[0].split(' ')[0], `the project has ${Math.round(size / MIB)} MiB where ${Math.round(room / MIB)} fit: name what the program does not need in orivon.ignore, or install without the packages of development (npm prune --omit=dev). The largest: ${largest.join(', ')}`))
  }
  return { files: left, findings }
}
