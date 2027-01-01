#!/usr/bin/env node
// check-pack.mjs [plugin folder]: what `npm pack` would give out of the plugin. Exit 1 and one line for each of: a part of the
// AGPL program among the files that say MIT; the program without its terms, notices and source offer; and anything that names
// the machine or the people that built it. Needs npm; without program/node.wasm only the MIT files are looked at.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const REPOSITORY = 'git+https://github.com/OrivonBrowser/orivon-node-wasm.git'
const PAPERS = ['THIRD-PARTY-NOTICES', 'SOURCE.txt', 'COPYING.AGPL-3.0']
/** /home/runner is the builder of the compiler's Rust libraries, the same for everybody. */
const PRIVATE = [/\/home\/(?!runner\/)[A-Za-z0-9_.-]+\//, /\/Users\/[A-Za-z0-9_.-]+\//, /[A-Za-z]:\\Users\\/, /\/tmp\/claude/]
const ADDRESS = /[A-Za-z0-9._%+-]+@(?!example\.)[A-Za-z0-9.-]+\.[a-z]{2,}\b/

/** The lines the port adds to V8, long enough that one found elsewhere was copied. */
export function portLines (patches) {
  const lines = new Set()
  for (const name of existsSync(patches) ? readdirSync(patches).filter((one) => one.endsWith('.patch')) : []) {
    for (const line of readFileSync(join(patches, name), 'utf8').split('\n')) {
      const text = line.slice(1).trim()
      if (line.startsWith('+') && !line.startsWith('+++') && text.length >= 60) lines.add(text)
    }
  }
  return lines
}

export function findings (folder, files, ported) {
  const out = []
  const program = files.includes('program/node.wasm')
  const read = (file) => readFileSync(join(folder, file))
  for (const file of files) {
    const own = !file.startsWith('program/')
    if (file.startsWith('program/npm/')) continue // npm as Node ships it
    if (own && file.endsWith('.wasm')) out.push(`${file}: a compiled program outside program/, among the files that say MIT`)
    const text = read(file).toString('latin1')
    for (const pattern of PRIVATE) {
      const found = text.match(pattern)
      if (found !== null) out.push(`${file}: names "${found[0]}", of the machine or the people that built it`)
    }
    if (own && !/\.md$|^package\.json$/.test(file)) {
      if (/Affero General Public|SPDX-License-Identifier:\s*AGPL/.test(text)) out.push(`${file}: a file under MIT that speaks as one under the AGPL`)
      const copied = text.split('\n').find((line) => ported.has(line.trim()))
      if (copied !== undefined) out.push(`${file}: holds a line of patches/v8, which is under the AGPL: ${copied.trim().slice(0, 80)}`)
    }
    if (own) {
      const address = text.match(ADDRESS)
      if (address !== null) out.push(`${file}: names the address ${address[0]}`)
    }
  }
  const { license: licence, repository } = JSON.parse(read('package.json'))
  // npm holds it to the repository that the release's signature names, letter for letter.
  if (repository?.url !== REPOSITORY) out.push(`package.json: repository is "${repository?.url}", and npm refuses a signed release of any but ${REPOSITORY}`)
  if (!files.includes('LICENSE.md')) out.push('LICENSE.md: not packed, so nothing says which file is under what')
  if (licence !== 'MIT AND AGPL-3.0-or-later') out.push(`package.json: license is "${licence}" for a package that brings a program under the AGPL-3.0-or-later beside its MIT files`)
  if (program) {
    for (const name of PAPERS) if (!files.includes(`program/${name}`)) out.push(`program/${name}: not packed, and node.wasm may not be given out without it`)
    const sum = createHash('sha256').update(read('program/node.wasm')).digest('hex')
    if (files.includes('program/SOURCE.txt') && !read('program/SOURCE.txt').includes(sum)) out.push('program/SOURCE.txt: offers the source of another node.wasm')
  }
  return out
}

export const packed = (folder) => JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: folder, encoding: 'utf8', maxBuffer: 2 ** 28 }))[0].files.map((file) => file.path)

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const folder = resolve(process.argv[2] ?? join(REPO, 'plugin'))
  const files = packed(folder)
  const out = findings(folder, files, portLines(join(REPO, 'patches/v8')))
  for (const line of out) console.error(line)
  if (out.length > 0) process.exitCode = 1
  else console.log(`${files.length} packed files${files.includes('program/node.wasm') ? ', program/ with its papers' : ' (no program/ here)'}: nothing to say`)
}
