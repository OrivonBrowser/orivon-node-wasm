// The WebAssembly builds of the packages whose machine code cannot run here, got from npm at the version the project has: what an
// install on such a computer would have brought. They are kept in the plugin's scratch folder and shipped with the site; the
// project's node_modules stays as it is.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { commandShim } from './files.js'
import { hint, warning } from './findings.js'
import { withLessMemory } from './memory.js'
import { manifestOf } from './packages.js'

/** Packages that publish their WebAssembly build as another package with the same files, which takes their place. */
const STANDS_FOR = { rollup: '@rollup/wasm-node', lightningcss: 'lightningcss-wasm' }
/** Packages that look for their WebAssembly build in a folder of their own, where they would put the one they fetch when they start. */
const STANDS_WITHIN = { next: ['@next/swc-wasm-nodejs', 'wasm/@next/swc-wasm-nodejs'] }
/** From this version on TypeScript is machine code; the one before it is JavaScript, takes the same projects and says the same of them. */
const TYPESCRIPT = { name: 'typescript', from: 7, version: '^6.0.2' }
/** esbuild as one program, which its JavaScript starts as it starts the machine code: `esbuild-wasm` would run it inside Node.js instead, twenty times slower. */
const ESBUILD = '@esbuild/wasi-preview1'
const ESBUILD_HERE = '@esbuild/linux-wasm32'
/** The names a package gives its build for this computer among its optional dependencies, the first that is there taken. */
const BUILDS = [/-wasm32-wasi$/, /-webcontainers-wasm32$/, /^(?!.*-(?:freebsd|dev)-wasm32$).*-wasm32$/]
/** What a package for one computer adds to the name of its family: `@tool/binding` of `@tool/binding-linux-x64-gnu`. */
const COMPUTER = /-(?:linux|linuxmusl|darwin|win32|freebsd|android|openharmony)-.*$/

/**
 * What a package's machine code is replaced by: `{ name, version, whole, within, older, esbuild, guess }`, `whole` where it takes the package's own place,
 * `older` where that is no build of it but its last version in JavaScript, `within` the folder of the package it lies in where that is not beside it,
 * `guess` where the package does not say that there is one.
 */
export function buildFor (manifest) {
  if (Object.hasOwn(STANDS_FOR, manifest.name ?? '')) return { name: STANDS_FOR[manifest.name], version: manifest.version, whole: true }
  if (manifest.name === TYPESCRIPT.name) return Number.parseInt(manifest.version, 10) >= TYPESCRIPT.from ? { name: TYPESCRIPT.name, version: TYPESCRIPT.version, whole: true, older: true } : undefined
  if (manifest.name === 'esbuild') return { name: ESBUILD, version: manifest.version, esbuild: true }
  if (Object.hasOwn(STANDS_WITHIN, manifest.name ?? '')) return { name: STANDS_WITHIN[manifest.name][0], version: manifest.version, whole: false, within: STANDS_WITHIN[manifest.name][1] }
  const optional = Object.entries(manifest.optionalDependencies ?? {})
  const listed = BUILDS.map((pattern) => optional.find(([name]) => pattern.test(name))).find((one) => one !== undefined)
  if (listed !== undefined) return { name: listed[0], version: listed[1], whole: false }
  // Many publish it and do not list it, so npm is asked for the name it would have.
  const other = optional.find(([name]) => COMPUTER.test(name) && name.includes('/'))
  return other === undefined ? undefined : { name: other[0].replace(COMPUTER, '-wasm32-wasi'), version: other[1], whole: false, guess: true }
}

/** Every file below `dir`, from it. */
function filesBelow (dir, from = '') {
  return readdirSync(join(dir, from), { withFileTypes: true }).flatMap((entry) => {
    const path = from === '' ? entry.name : `${from}/${entry.name}`
    return entry.isDirectory() ? filesBelow(dir, path) : entry.isFile() && entry.name !== '.package-lock.json' && from !== '.bin' ? [path] : []
  })
}

/**
 * What npm is asked for comes from the package.json of any package of node_modules. A version there may be a path, an address or a
 * command's option, by which a package would have this build read, fetch or remove what it likes, and for Windows it is a word of a shell's line.
 */
const NAME = /^(?:@[a-z0-9~][\w.~-]*\/)?[a-z0-9~][\w.~-]*$/i
const VERSION = /^[\^~]?\d[\w.+-]*$/

/** The folder that holds `name` with what it needs in its `node_modules`, from npm where it is not kept yet; `none` where npm has no such package, or why it did not answer. */
function fetched (scratch, { name, version }, env) {
  if (!NAME.test(name) || !VERSION.test(version)) return { why: 'its package asks for no version of it that npm publishes' }
  const kept = join(scratch, 'wasm', `${name.replace('/', '+')}@${version}`)
  if (existsSync(join(kept, 'node_modules', name, 'package.json'))) return { dir: kept }
  if (existsSync(`${kept}.none`)) return { none: true }
  const making = `${kept}.${process.pid}`
  try {
    rmSync(making, { recursive: true, force: true })
    mkdirSync(making, { recursive: true })
    writeFileSync(join(making, 'package.json'), '{"private":true}\n')
    const done = spawnSync('npm', ['install', '--cpu=wasm32', '--force', '--ignore-scripts', '--no-audit', '--prefer-offline', '--fetch-retries=1', '--no-fund', '--no-package-lock', '--loglevel=error', `${name}@${version}`], { cwd: making, env, encoding: 'utf8', timeout: 180000, shell: process.platform === 'win32' })
    if (/\bE404\b|\bETARGET\b/.test(done.stderr)) { writeFileSync(`${kept}.none`, ''); return { none: true } }
    if (done.status !== 0) return { why: (done.stderr || done.error?.message || 'npm failed').trim().split('\n')[0] }
    if (!existsSync(join(making, 'node_modules', name, 'package.json'))) return { why: 'npm installed nothing' }
    rmSync(kept, { recursive: true, force: true })
    renameSync(making, kept)
    return { dir: kept }
  } finally {
    rmSync(making, { recursive: true, force: true })
  }
}

/**
 * esbuild with its program for this computer: the package `ESBUILD_HERE` as npm would lay it, its name in the table by which esbuild's
 * two scripts find it, and `bin/esbuild`, which an install may have made machine code, a script that starts it. The program is
 * told its folder by PWD, the one place a WASI program of Go's looks.
 */
function esbuildFiles (folder, { version }, from, files) {
  const own = `${folder}/node_modules/${ESBUILD_HERE}`
  const table = (text) => text.replace(/knownUnixlikePackages = \{/, `$&\n  "linux wasm32 LE": ${JSON.stringify(ESBUILD_HERE)},`)
  const start = (program) => Buffer.from(`#!/bin/sh\nPWD="$(pwd)"\nexport PWD\nexec "$(dirname "$0")/${program}" "$@"\n`)
  // A package linked from a store lies elsewhere than where it ships.
  const main = files.find((file) => file.path === `${folder}/lib/main.js`).absolute
  return [
    ...files.filter((file) => ![`${folder}/bin/esbuild`, `${folder}/lib/main.js`].includes(file.path)),
    { path: `${folder}/lib/main.js`, bytes: Buffer.from(table(readFileSync(main, 'utf8'))) },
    { path: `${folder}/bin/esbuild`, bytes: start(`../node_modules/${ESBUILD_HERE}/bin/esbuild.wasm`), mode: 0o755 },
    { path: `${own}/package.json`, bytes: Buffer.from(JSON.stringify({ name: ESBUILD_HERE, version })) },
    { path: `${own}/bin/esbuild`, bytes: start('esbuild.wasm'), mode: 0o755 },
    { path: `${own}/bin/esbuild.wasm`, absolute: join(from, 'node_modules', ESBUILD, 'esbuild.wasm'), mode: 0o755 }
  ]
}

/** The folder of the package a file of node_modules belongs to, '' for one of the project's own. */
function packageFolder (path) {
  const segments = path.split('/')
  const at = segments.lastIndexOf('node_modules')
  return at === -1 ? '' : segments.slice(0, at + 2 + (segments[at + 1]?.startsWith('@') ? 1 : 0)).join('/')
}

/**
 * What the project's machine code comes to. `collected` is what files.js read. Answers the files to ship, with the WebAssembly
 * builds among them and what they replace left out, whether a build was taken, and a finding for each package.
 */
export function withWasm (dir, collected, { scratch, env }) {
  const { packages, machine, addons, compiled } = collected
  let { files } = collected
  const findings = []
  const shipped = new Set(files.map((file) => file.path))
  const said = new Set()
  const replaced = new Set()
  const brought = new Set()
  let taken = false
  const replace = (folder, manifest) => {
    const wanted = buildFor(manifest)
    if (wanted === undefined) return undefined
    const name = manifest.name ?? folder
    const beside = folder.slice(0, folder.lastIndexOf('node_modules/') + 'node_modules/'.length)
    if (!wanted.whole && wanted.within === undefined && [beside, 'node_modules/'].some((at) => shipped.has(`${at}${wanted.name}/package.json`))) return wanted.name
    const { dir: from, none, why } = fetched(scratch, wanted, env)
    if (none) return undefined
    if (from === undefined) {
      findings.push(warning(folder, `${name}: its WebAssembly build ${wanted.name}@${wanted.version} could not be got from npm (${why}), so it does not run in the site: build again where npm answers`))
      return undefined
    }
    if (wanted.esbuild) { files = esbuildFiles(folder, manifest, from, files); return wanted.name }
    const to = wanted.whole ? folder : wanted.within === undefined ? `${beside}${wanted.name}` : `${folder}/${wanted.within}`
    const own = `${wanted.name}/`
    if (wanted.whole) { files = files.filter((file) => !file.path.startsWith(`${folder}/`)); replaced.add(folder) }
    const below = filesBelow(join(from, 'node_modules'))
    // What it needs lies in the same node_modules, where that has no version of it: at the top of another package's project npm would take it for something
    // left over, and end every `npm install` on failing to remove it.
    const names = [...new Set(below.map((path) => /^(?:@[^/]+\/)?[^/]+/.exec(path)[0]))]
    const taken = new Set(names.filter((name) => shipped.has(`${beside}${name}/package.json`)))
    // The very version it needs is not shipped twice.
    const there = new Set([...taken].filter((name) => name !== wanted.name && packages.get(`${beside}${name}`)?.version !== undefined && packages.get(`${beside}${name}`).version === manifestOf(join(from, 'node_modules', name)).version))
    for (const path of below) {
      const inOwn = path.startsWith(own)
      const name = /^(?:@[^/]+\/)?[^/]+/.exec(path)[0]
      if (there.has(name)) continue
      const at = inOwn ? `${to}/${path.slice(own.length)}` : taken.has(name) ? `${to}/node_modules/${path}` : `${beside}${path}`
      if (shipped.has(at) && !wanted.whole) continue
      if (at.endsWith('.node')) continue
      const absolute = join(from, 'node_modules', path)
      // One in another's place is asked for by that one's name, in its own package.json too.
      files.push(wanted.whole && at === `${to}/package.json` ? { path: at, bytes: Buffer.from(JSON.stringify({ ...manifestOf(join(from, 'node_modules', wanted.name)), name: manifest.name })) } : { path: at, absolute })
      shipped.add(at)
      brought.add(at)
    }
    return wanted.name
  }
  for (const [folder, manifest] of packages) {
    if (compiled.has(folder)) continue
    const lost = Object.keys(manifest.optionalDependencies ?? {}).filter((name) => machine.has(name))
    const wanted = buildFor(manifest)
    if (lost.length === 0 && (wanted === undefined || wanted.guess)) continue
    const name = manifest.name ?? folder
    const problems = findings.length
    const got = replace(folder, manifest)
    if (got !== undefined) {
      taken = true
      said.add(folder)
      findings.push(wanted.older === true
        ? warning(folder, `${name} ${manifest.version} runs machine code alone, which cannot run here: the version ${wanted.version.replace('^', '')} or later in JavaScript ships in its place, for what the project runs in the site`)
        : hint(folder, `${name} runs machine code, which cannot run here: ${got}, its WebAssembly build, ships and is taken`))
    } else if (findings.length === problems && !said.has(name)) {
      said.add(name)
      findings.push(warning(folder, `${name} runs machine code (${lost[0] ?? wanted.name}), which cannot run here, and npm has no WebAssembly build of it: what needs it fails with the message ${name} has for a computer it has no build for`))
    }
  }
  const owners = new Map()
  for (const path of addons) owners.set(packageFolder(path), [...(owners.get(packageFolder(path)) ?? []), path])
  for (const [folder, own] of owners) {
    if (said.has(folder)) continue
    const name = packages.get(folder)?.name ?? (folder === '' ? 'the project' : folder)
    findings.push(warning(own[0], `${name}: native add-on (${own.length} file(s), such as ${own[0]}), machine code that cannot run here; left out of the site. Loading it fails as for a missing file (MODULE_NOT_FOUND)${existsSync(join(dir, folder, 'binding.gyp')) ? `. It brings its source: \`npx orivon-node-wasm rebuild ${name}\` compiles it for the site` : '.'}`))
  }
  files = withLessMemory(files, (path) => brought.has(path))
  // A command whose script is another now is started as that one is.
  const texts = new Map(files.filter((file) => file.bytes !== undefined).map((file) => [file.path, file.bytes]))
  files = files.map((file) => (file.target !== undefined && texts.has(file.target) ? { ...file, bytes: commandShim(file.path, file.target, String(texts.get(file.target))) } : file))
  files.sort((a, b) => (a.path < b.path ? -1 : 1))
  return { files, taken, findings, replaced }
}
