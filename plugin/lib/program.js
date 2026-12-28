// Node.js itself: `node.wasm`, its language data, the npm it comes with and its notices, from the package's `program/` folder or
// the folder ORIVON_NODE_PROGRAM names (for who builds the program).
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { constants, gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { problem, warning } from './findings.js'

export const PROGRAM_ENV = 'ORIVON_NODE_PROGRAM'
/** The most bytes a file of an installed site may hold. */
export const MOST_ASSET_BYTES = 64 * 1024 * 1024
const OWN = fileURLToPath(new URL('../program/', import.meta.url))
/** What scripts/notices.mjs writes beside the program, and every site ships with it. */
export const PAPERS = ['THIRD-PARTY-NOTICES', 'SOURCE.txt', 'COPYING.AGPL-3.0']

/** What npm needs to run: not its manual, its web pages or its tests. */
const NPM_LEFT_OUT = new Set(['docs', 'man', 'test', 'tap-snapshots'])
/** npm's own settings, under the person's: a site asks the registry for nothing nobody asked for, and keeps no cache among the project's files. */
const NPM_RC = 'update-notifier=false\naudit=false\nfund=false\ncache=/tmp/.npm\n'
const command = (name) => ({ path: `/usr/bin/${name}`, bytes: Buffer.from(`#!/usr/bin/node\nprocess.argv[1] = '/usr/lib/node_modules/npm/bin/${name}-cli.js'\nrequire('node:module').runMain()\n`) })

/** Packages read this file for the C library of a computer, and start several programs to find out where there is none. */
export const LDD = { path: '/usr/bin/ldd', bytes: Buffer.from('#!/bin/sh\necho "musl libc (wasm32)" >&2\nexit 1\n') }

/** npm where Linux has it, with `npm` and `npx` as files, since a link cannot be shipped. */
function npmFiles (dir) {
  const files = [command('npm'), command('npx'), LDD, { path: '/usr/lib/node_modules/npm/npmrc', bytes: Buffer.from(NPM_RC) }]
  const walk = (from) => {
    for (const entry of readdirSync(join(dir, from), { withFileTypes: true })) {
      const path = from === '' ? entry.name : `${from}/${entry.name}`
      if (from === '' && (NPM_LEFT_OUT.has(entry.name) || entry.name === 'npmrc')) continue
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) files.push({ path: `/usr/lib/node_modules/npm/${path}`, absolute: join(dir, path) })
    }
  }
  walk('')
  return files
}

export function findProgram (env) {
  const folder = env[PROGRAM_ENV] ? resolve(env[PROGRAM_ENV]) : OWN
  const at = (name) => join(folder, name)
  if (!existsSync(at('node.wasm'))) return { findings: [problem(at('node.wasm'), `there is no Node.js program here: install a package that brings program/node.wasm, or name its folder in ${PROGRAM_ENV}`)] }
  const bytes = readFileSync(at('node.wasm'))
  const findings = []
  if (bytes.subarray(0, 4).toString('latin1') !== '\0asm') findings.push(problem(at('node.wasm'), 'is not a WebAssembly module'))
  // The program ships as its gzip copy alone, which the host unpacks as it arrives: a third of the bytes on any server, and a tab
  // that has them already starts no later. A copy that is over the limit, or saves little, is not used; the program is then cut where it must be.
  const ready = at('node.wasm.gz')
  const gzip = existsSync(ready) ? readFileSync(ready) : gzipSync(bytes, { level: constants.Z_BEST_COMPRESSION })
  let about = {}
  try { about = JSON.parse(readFileSync(at('program.json'), 'utf8')) } catch {}
  const extra = (name) => (existsSync(at(name)) && statSync(at(name)).isFile() ? readFileSync(at(name)) : undefined)
  // node.wasm is under the AGPL-3.0: a site that served it without these would give it out without its terms and its source.
  const papers = {}
  for (const name of PAPERS) {
    const bytes = extra(name)
    if (bytes === undefined) findings.push(problem(name, `the program in ${folder} comes without it, and a site may not give out node.wasm without it`))
    else papers[name] = bytes
  }
  const sum = createHash('sha256').update(bytes).digest('hex')
  if (papers['SOURCE.txt'] !== undefined && !papers['SOURCE.txt'].includes(sum)) findings.push(problem('SOURCE.txt', `names the source of another node.wasm than the one in ${folder}, whose SHA-256 is ${sum}`))
  const npm = existsSync(at('npm/bin/npm-cli.js')) ? npmFiles(at('npm')) : undefined
  if (npm === undefined) findings.push(warning('npm', `the program in ${folder} comes without npm: a script of package.json and npx cannot run`))
  return { program: { bytes, gzip: gzip.length > MOST_ASSET_BYTES || gzip.length > bytes.length * 0.95 ? undefined : gzip, npm, icu: extra('icudt.dat'), icuName: about.icuFile ?? 'icudt.dat', papers, version: about.version ?? '27.0.0-alpha.0.5.0' }, findings }
}
