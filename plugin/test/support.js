// What the tests of a built site share: a fixture copied aside with the SDK and the plugin linked into it, the stand-in
// compiled, and the SDK's build run. Where a tool is missing the tests that need it are skipped, and say which.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PAPERS } from '../lib/program.js'

export const PLUGIN = fileURLToPath(new URL('..', import.meta.url))
/** A checkout of orivon-sdk (`ORIVON_SDK`) and of orivon-shim (`ORIVON_SHIM_ROOT`). */
export const SDK = process.env.ORIVON_SDK
export const SHIM = process.env.ORIVON_SHIM_ROOT
const scratch = mkdtempSync(join(tmpdir(), 'orivon-node-plugin-'))

/** The folder that holds the stand-in as `node.wasm`, built with the kit's compiler, or undefined without one. */
export function standIn () {
  const out = join(scratch, 'program')
  if (existsSync(join(out, 'node.wasm'))) return out
  mkdirSync(out, { recursive: true })
  const built = spawnSync('orivon-cc', ['-O2', join(PLUGIN, 'test/standin.c'), '-o', join(out, 'node.wasm')], { encoding: 'utf8' })
  if (built.status !== 0) return undefined
  const sum = createHash('sha256').update(readFileSync(join(out, 'node.wasm'))).digest('hex')
  for (const name of PAPERS) writeFileSync(join(out, name), name === 'SOURCE.txt' ? `The stand-in of the tests, SHA-256 ${sum}.\n` : `${name} of the stand-in of the tests.\n`)
  return out
}

export function missing () {
  if (SDK === undefined || SHIM === undefined) return 'set ORIVON_SDK and ORIVON_SHIM_ROOT to checkouts of orivon-sdk and orivon-shim'
  if (standIn() === undefined) return 'orivon-cc is not on the PATH'
  return false
}

export function project (fixture) {
  const dir = join(scratch, fixture)
  cpSync(join(PLUGIN, 'test/fixtures', fixture), dir, { recursive: true })
  return dir
}

/** The fixture's dependencies from npm; false where npm could not. The build tools it lists are linked afterwards, not installed. */
export function install (dir) {
  const file = join(dir, 'package.json')
  const written = readFileSync(file, 'utf8')
  const { devDependencies, ...rest } = JSON.parse(written)
  writeFileSync(file, JSON.stringify(rest))
  const done = spawnSync('npm', ['install', '--no-package-lock', '--no-audit', '--no-fund', '--ignore-scripts'], { cwd: dir, encoding: 'utf8', timeout: 120000 })
  writeFileSync(file, written)
  return done.status === 0
}

export function linkTools (dir) {
  mkdirSync(join(dir, 'node_modules'), { recursive: true })
  symlinkSync(join(SDK, 'packages/orivon-sdk'), join(dir, 'node_modules/orivon-sdk'))
  symlinkSync(PLUGIN, join(dir, 'node_modules/orivon-node-wasm'))
}

/** `orivon-sdk build` in `dir`; what it printed. */
export function build (dir, env = {}) {
  return execFileSync(process.execPath, [join(SDK, 'packages/sdk/bin/orivon-sdk.js'), 'build'], {
    cwd: dir, encoding: 'utf8', timeout: 300000,
    env: { ...process.env, ORIVON_NODE_PROGRAM: standIn(), ORIVON_SHIM_ROOT: SHIM, ...env }
  })
}

