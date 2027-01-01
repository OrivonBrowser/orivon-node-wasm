#!/usr/bin/env node
// notices.mjs: what node.wasm is made of, read from the build, checked against packaging/licences.json, and written out.
//
//   node scripts/notices.mjs --check                       the build against the list; exit 1 and one line for each difference
//   node scripts/notices.mjs --out <program folder> --repository <public https URL> [--commit <sha>] [--program <node.wasm>]
//                                                          writes THIRD-PARTY-NOTICES, SOURCE.txt and COPYING.AGPL-3.0
//
// --src (the tree, $SRC), --release (out/Release), --kit ($KIT) and --built-at (the tree's path as the build files name it)
// --host-version names the orivon-shim that rewrote the program, where that is not the one deps.json has.
// default to the environment of scripts/env.sh. Nothing is written while one difference stands, so a new version of a library
// cannot go out under the old one's notice.
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

export const REPO = dirname(dirname(fileURLToPath(import.meta.url)))
const LIST = 'packaging/licences.json'
/** A folder of this name holds another's code, so the entry that covers a file below it must name it. */
const FOREIGN = new Set(['third_party', 'third-party', 'bundled'])

export const readList = () => JSON.parse(readFileSync(join(REPO, LIST), 'utf8'))

// ---- What the build holds -------------------------------------------------

/** `path` as the build files name it, from the tree; undefined for what is made by the build or lies outside the tree. */
export function sourcePath (path, builtAt) {
  let p = posix.normalize(path)
  if (p.startsWith('../../')) p = p.slice(6)
  else if (p.startsWith(`${builtAt}/`)) p = p.slice(builtAt.length + 1)
  else if (p.startsWith('/')) return undefined
  if (/^(out|obj|gen|pch)\//.test(p) || p.startsWith('..')) return undefined
  return p
}

/** The crates of swc that amaro's WebAssembly names in its panic messages. */
export function cratesInAmaro (text) {
  const base64 = (text.match(/[A-Za-z0-9+/=]{10000,}/g) ?? []).sort((a, b) => b.length - a.length)[0] ?? ''
  const wasm = Buffer.from(base64, 'base64').toString('latin1')
  const found = new Set()
  for (const match of wasm.matchAll(/(?:index\.crates\.io-[0-9a-f]+|\/rust\/deps)\/([A-Za-z0-9_-]+-\d+\.\d+\.\d+[^/\\\0]*)\//g)) found.add(match[1])
  return [...found].sort()
}

function npmModules (npm) {
  const modules = []
  const walk = (dir) => {
    for (const entry of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
      if (!entry.isDirectory() || entry.name === '.bin') continue
      const path = join(dir, entry.name)
      if (entry.name.startsWith('@')) { walk(path); continue }
      if (!existsSync(join(path, 'package.json'))) continue
      const manifest = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))
      const licence = typeof manifest.license === 'string' ? manifest.license : manifest.license?.type ?? manifest.licenses?.map((one) => one.type).join(' OR ')
      const author = typeof manifest.author === 'string' ? manifest.author : manifest.author?.name
      const texts = readdirSync(path).filter((name) => /^(licen[sc]e|copying|notice)/i.test(name)).sort().map((name) => join(path, name))
      modules.push({ name: manifest.name, version: manifest.version, licence: licence?.replace(/^\((.*)\)$/, '$1'), author, texts })
      walk(join(path, 'node_modules'))
    }
  }
  walk(join(npm, 'node_modules'))
  return modules.sort((a, b) => (`${a.name}@${a.version}` < `${b.name}@${b.version}` ? -1 : 1))
}

function vendorCrates (src) {
  const out = new Map()
  const vendor = join(src, 'deps/crates/vendor')
  for (const name of existsSync(vendor) ? readdirSync(vendor).sort() : []) {
    const toml = readFileSync(join(vendor, name, 'Cargo.toml'), 'utf8')
    const field = (key) => toml.match(new RegExp(`^${key}\\s*=\\s*"([^"]+)"`, 'm'))?.[1]
    const key = field('name').replaceAll('-', '_')
    const texts = readdirSync(join(vendor, name)).filter((file) => /^(licen[sc]e|copying|notice)/i.test(file)).sort().map((file) => `src:deps/crates/vendor/${name}/${file}`)
    out.set(key, [...out.get(key) ?? [], { name: field('name'), version: field('version'), licence: field('license'), texts }])
  }
  return out
}

/** Everything node is made of, from the build in `release`. */
export async function inventory ({ src, release, kit, builtAt, ninja }) {
  const run = (...args) => execFileSync(ninja, ['-C', release, '-t', ...args], { encoding: 'utf8', maxBuffer: 2 ** 30 })
  const inputs = new Set(run('inputs', 'node').split('\n'))
  if (![...inputs].some((one) => one.endsWith('.o'))) throw new Error(`${release} holds no build of node`)
  const commands = run('commands', 'node').split('\n')
  const compiled = new Set()
  const add = (path) => { const p = sourcePath(path, builtAt); if (p !== undefined) compiled.add(p) }

  const js = new Set()
  let link
  for (const line of commands) {
    const source = line.match(/ -c (\S+\.(?:c|cc|cpp|S|s|asm)) -o (\S+)/)
    if (source !== null) add(source[1])
    if (line.includes(' -o node ')) link = line
    if (/node_js2c \S*node_javascript\.cc /.test(line)) for (const word of line.split(' ')) if (/^deps\/.*\.m?js$/.test(word)) js.add(word)
  }
  if (link === undefined) throw new Error('the build has no command that links node')
  const libs = new Set()
  for (const word of link.split(' ')) {
    if (word.startsWith('-l')) libs.add(word.slice(2))
    else if (word.endsWith('.a') && !word.startsWith('obj/')) libs.add(posix.basename(word))
  }

  // The headers, which only the build's own record of what each object read can tell.
  const child = spawn(ninja, ['-C', release, '-t', 'deps'], { stdio: ['ignore', 'pipe', 'inherit'] })
  let mine = false
  let recorded = 0
  for await (const line of createInterface({ input: child.stdout })) {
    if (line.startsWith(' ')) { if (mine) add(line.trim()) } else {
      mine = inputs.has(line.slice(0, line.indexOf(':')))
      if (mine) recorded++
    }
  }
  if (recorded === 0) throw new Error(`${release} has no record of the headers its objects read (.ninja_deps)`)

  const ar = join(kit, 'toolchain/llvm/bin/llvm-ar')
  const archive = join(release, 'gen/wasm32-wasmer-wasi/release/libnode_crates.a')
  if (libs.has('libnode_crates.a') && !existsSync(archive)) throw new Error(`node is linked with libnode_crates.a, and ${archive} is not there to say which crates it holds`)
  const members = libs.has('libnode_crates.a') ? execFileSync(ar, ['t', archive], { encoding: 'utf8', maxBuffer: 2 ** 26 }).split('\n').filter(Boolean) : []
  const crates = [...new Set(members.map((one) => one.replace(/-[0-9a-f]{16}.*$/, '')))]
  const rustc = join(kit, 'toolchain/rust/bin/rustc')
  return {
    compiled: [...compiled].sort(),
    js: [...js].sort(),
    libs: [...libs].sort(),
    crates: crates.sort(),
    vendor: vendorCrates(src),
    amaro: cratesInAmaro(readFileSync(join(src, 'deps/amaro/dist/internal.js'), 'utf8')),
    npm: npmModules(join(src, 'deps/npm')),
    kitVersion: readFileSync(join(kit, 'VERSION'), 'utf8').split('\n')[0],
    rustc: existsSync(rustc) ? execFileSync(rustc, ['--version'], { encoding: 'utf8' }).trim().split(' ')[1] : undefined
  }
}

// ---- The check ------------------------------------------------------------

/** The entry of the list that covers `path`: the longest prefix, which must reach into every folder of another's code. */
export function componentOf (path, components) {
  let best
  let length = 0
  for (const component of components) {
    for (const prefix of component.files) {
      if (path.startsWith(prefix) && prefix.length > length) { best = component; length = prefix.length }
    }
  }
  if (best === undefined) return undefined
  const parts = path.split('/').slice(0, -1)
  const deepest = parts.findLastIndex((part) => FOREIGN.has(part))
  return deepest === -1 || length >= parts.slice(0, deepest + 1).join('/').length + 1 ? best : undefined
}

export function versionIn (text, patterns) {
  const found = patterns.map((pattern) => text.match(new RegExp(pattern))?.[1])
  return found.includes(undefined) ? undefined : found.join('.')
}

/** `src:`, `kit:` and `repo:` names of the list as paths. */
export const pathOf = (name, { src, kit }) => {
  const [where, rest] = [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)]
  return join({ src, kit: join(kit, 'licenses'), repo: REPO }[where], rest)
}

/** Each difference between the build and the list, as one line. `read(path)` answers a file's text, undefined for none. */
export function check (found, list, read) {
  const problems = []
  const used = new Set()
  const uncovered = []
  for (const path of [...found.compiled, ...found.js]) {
    const component = componentOf(path, list.components)
    if (component === undefined) uncovered.push(path)
    else used.add(component)
  }
  if (uncovered.length > 0) problems.push(`${uncovered.length} file(s) are compiled in and no entry of ${LIST} covers them: ${uncovered.slice(0, 8).join(', ')}`)
  for (const component of list.components) {
    if (!used.has(component)) problems.push(`${component.name} is in the list and the build holds no file of it`)
    const { version } = component
    if (version === undefined) continue
    const text = read(`src:${version.from.file}`)
    const is = text === undefined ? undefined : versionIn(text, version.from.patterns)
    if (is === undefined) problems.push(`${component.name}: no version is found in ${version.from.file}`)
    else if (is !== version.is) problems.push(`${component.name} is ${is} in the sources and the list says ${version.is}: read its licence again, then set the version`)
  }

  if (found.kitVersion !== list.kit.version) problems.push(`the kit is "${found.kitVersion}" and the list says "${list.kit.version}": read its licences/README again`)
  const known = new Set(list.kit.libraries.flatMap((one) => one.libs))
  for (const lib of found.libs) {
    if (lib !== 'libnode_crates.a' && !known.has(lib)) problems.push(`node is linked with ${lib}, which no library of the kit in the list names`)
  }

  const std = new Set(list.rust.std.crates)
  for (const crate of found.crates) {
    if (crate !== 'node_crates' && !std.has(crate) && !found.vendor.has(crate)) problems.push(`the Rust crate ${crate} is in libnode_crates.a, is not in deps/crates/vendor and is no crate of the standard library the list names`)
  }
  if (found.rustc !== undefined && found.rustc !== list.rust.std.rustc) problems.push(`rustc is ${found.rustc} and the list says ${list.rust.std.rustc}`)

  for (const crate of found.amaro) if (list.amaro[crate] === undefined) problems.push(`amaro's WebAssembly holds the crate ${crate}, which the list lacks`)
  for (const crate of Object.keys(list.amaro)) if (!found.amaro.includes(crate)) problems.push(`the list has ${crate} under amaro, and its WebAssembly no longer names it`)

  for (const module of found.npm) {
    const licence = list.npm.override[module.name]?.licence ?? module.licence
    const parts = (licence ?? '').split(/ (?:AND|OR) /)
    if (!parts.every((one) => list.npm.allowed.includes(one))) problems.push(`npm's ${module.name}@${module.version} says "${licence}", a licence the list has not allowed`)
  }

  const texts = [...list.components, ...list.kit.libraries, list.rust.std, ...Object.values(list.amaro)].flatMap((one) => one.texts ?? [])
  for (const name of [...new Set(texts)]) if (read(name) === undefined) problems.push(`the licence text ${name} is not there`)

  // What cannot stand in one program with the AGPL: a file under the GPL that names no way out.
  for (const path of found.compiled) {
    const head = read(`src:${path}`)?.slice(0, 4000) ?? ''
    const id = head.match(/SPDX-License-Identifier:\s*([^\n*]+)/)?.[1]
    if (id !== undefined ? /\bL?GPL/.test(id) && !/ OR |syscall-note/.test(id) : /GNU (?:Lesser |Library )?General Public Licen[sc]e/.test(head)) {
      problems.push(`${path} is compiled in and speaks of the GPL: see whether it may stand beside the AGPL-3.0`)
    }
  }
  return problems
}

export const reader = (folders) => (name) => {
  try { return readFileSync(pathOf(name, folders), 'utf8') } catch { return undefined }
}

// ---- What is written ------------------------------------------------------

export function renderNotices (found, list, read, { programSha256 }) {
  const rows = []
  const texts = new Map()
  const add = (label, names) => {
    for (const name of names) {
      const text = read(name).replace(/\r\n/g, '\n').trimEnd()
      texts.set(text, (texts.get(text) ?? new Set()).add(label))
    }
  }
  const row = (name, version, licence, names, note) => {
    rows.push(`- ${name}${version === undefined ? '' : ` ${version}`}: ${licence}.${note === undefined ? '' : ` ${note}`}`)
    add(name, names)
  }
  const section = (title) => rows.push('', title, '')

  section('Compiled into node.wasm')
  for (const one of list.components) row(one.name, one.version?.is, one.licence, one.texts, one.note)
  section(`Libraries of the compiler (${list.kit.version})`)
  for (const one of list.kit.libraries) row(one.name, undefined, one.licence, one.texts, one.note)
  section(`Rust in node.wasm: the standard library of rustc ${list.rust.std.rustc}`)
  row(`Rust standard library (${found.crates.filter((one) => list.rust.std.crates.includes(one)).join(', ')})`, undefined, list.rust.std.licence, list.rust.std.texts)
  section('Rust in node.wasm: crates of deps/crates')
  for (const key of found.crates) for (const one of found.vendor.get(key) ?? []) row(one.name, one.version, one.licence, one.texts)
  section('Rust in node.wasm: inside amaro (swc)')
  for (const [key, one] of Object.entries(list.amaro)) {
    row(key, undefined, `${one.licence}${one.elected === undefined ? '' : `, taken under ${one.elected}`}`, one.texts)
  }

  section("Beside node.wasm, not part of it: npm and its packages (folder npm/; each keeps its licence file there)")
  const npmVersion = found.npmVersion === undefined ? '' : ` ${found.npmVersion}`
  rows.push(`- npm${npmVersion}: ${list.npm.licence}.`)
  if (found.npmLicence !== undefined) add('npm', ['src:deps/npm/LICENSE'])
  for (const module of found.npm) {
    const licence = list.npm.override[module.name]?.licence ?? module.licence
    rows.push(`- ${module.name} ${module.version}: ${licence}.${module.author === undefined ? '' : ` ${module.author}.`}`)
    for (const path of module.texts) {
      const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trimEnd()
      texts.set(text, (texts.get(text) ?? new Set()).add(module.name))
    }
  }

  const head = [
    'Third-party notices',
    '',
    `For node.wasm, SHA-256 ${programSha256 ?? '(not given)'}, the language data icudt.dat and the npm that lies beside them.`,
    'node.wasm as a whole is given out under the GNU Affero General Public License, version 3 or later (COPYING.AGPL-3.0),',
    'because the WebAssembly target of V8 in it is under that licence. Its parts keep their own licences, below.',
    'SOURCE.txt says where its complete source is. There is no warranty.'
  ]
  const bodies = [...texts].map(([text, names]) => `${'-'.repeat(78)}\nFor: ${[...names].sort().join(', ')}\n${'-'.repeat(78)}\n\n${text}\n`)
  return `${[...head, ...rows].join('\n')}\n\n\n${bodies.join('\n')}`
}

/** The offer of the source: everything a visitor needs to get it, and nothing of the machine that built. */
export function renderSource ({ programSha256, repository, commit, deps, kit, list, hostVersion }) {
  const base = repository.replace(/\/+$/, '')
  return [
    'Source of node.wasm',
    '',
    `The file node.wasm (SHA-256 ${programSha256}) is Node.js compiled to WebAssembly. It is free software: you may run,`,
    'study, change and share it under the GNU Affero General Public License, version 3 or later (COPYING.AGPL-3.0),',
    'with no warranty. You can get its complete corresponding source, at no charge, from these places:',
    '',
    'What it is made of, and the licence of each part, is in THIRD-PARTY-NOTICES, beside this file.',
    '',
    '1. This build: the changes to Node.js and V8 (patches/), the scripts that build it (scripts/) and the list of',
    '   what is in it (packaging/licences.json).',
    `   ${base}/tree/${commit}`,
    `   ${base}/archive/${commit}.tar.gz`,
    `2. Node.js, unchanged, with deps/ (SHA-256 ${deps.sources.node.sha256}):`,
    `   ${deps.sources.node.url}`,
    '3. The C and C++ libraries of the compiler kit, linked in:',
    `   ${kit.source}/archive/${kit.sourceCommit}.tar.gz`,
    `   on wasix-libc ${kit.wasixLibc}: https://github.com/wasix-org/wasix-libc/archive/${kit.wasixLibcCommit}.tar.gz`,
    `4. The Rust standard library of the kit's WASIX Rust compiler, rustc ${list.rust.std.rustc}:`,
    `   ${list.rust.std.source.repo}/archive/${list.rust.std.source.commit}.tar.gz (tag ${list.rust.std.source.tag})`,
    "5. The crates compiled to WebAssembly inside Node's amaro (the rest of amaro is in 2):",
    ...Object.values(list.amaro).map((one) => `   ${one.source}`),
    "6. The host's code that rewrites a finished program before it is shipped, of orivon-shim, src/shim/wasix/kernel/programs/prepare.ts",
    '   and what it imports:',
    `   ${hostVersion === undefined ? deps.sources.host.url : deps.sources.host.url.replace(/[0-9][^/]*(?=[.]tgz$)/, hostVersion)}`,
    '',
    'Build it with scripts/sources.sh, scripts/configure.sh, scripts/build.sh node, and scripts/ship.mjs, which makes node.wasm of what was linked;',
    'the README of 1 says more.',
    ''
  ].join('\n')
}

/** What the kit says it was made from. */
export function kitSources (version) {
  const line = (key) => version.match(new RegExp(`^${key} (.*)$`, 'm'))?.[1] ?? ''
  const [source, sourceCommit] = line('source').split(' ')
  const [wasixLibc, wasixLibcCommit] = line('wasix-libc').split(' ')
  if (!source || !sourceCommit || !wasixLibcCommit) throw new Error('the kit\'s VERSION does not name its sources')
  return { source, sourceCommit, wasixLibc, wasixLibcCommit }
}

async function main (argv) {
  const options = {}
  for (let at = 0; at < argv.length; at++) {
    const name = argv[at].replace(/^--/, '')
    if (name === 'check') options.check = true
    else if (['src', 'release', 'kit', 'built-at', 'ninja', 'out', 'repository', 'commit', 'program', 'host-version'].includes(name)) options[name] = argv[++at]
    else throw new Error(`unknown argument ${argv[at]}`)
  }
  const src = resolve(options.src ?? process.env.SRC ?? '')
  const release = resolve(options.release ?? join(src, 'out/Release'))
  const kit = resolve(options.kit ?? process.env.KIT ?? '')
  const ninja = options.ninja ?? (process.env.NW_ROOT ? join(process.env.NW_ROOT, 'bin/ninja') : 'ninja')
  const list = readList()
  const read = reader({ src, kit })
  if (!options.check && (options.out === undefined || !/^https:\/\//.test(options.repository ?? ''))) {
    throw new Error('say --check, or --out <folder> with --repository <the public https address of this repository at which the source is>')
  }
  const found = await inventory({ src: realpathSync(src), release, kit, builtAt: options['built-at'] ?? realpathSync(src), ninja })
  found.npmVersion = JSON.parse(read('src:deps/npm/package.json') ?? '{}').version
  found.npmLicence = read('src:deps/npm/LICENSE')
  const problems = check(found, list, read)
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem)
    process.exitCode = 1
    return
  }
  if (options.check) {
    console.log(`the build and ${LIST} agree: ${found.compiled.length} source files, ${found.crates.length} crates, ${found.amaro.length} crates of amaro, ${found.npm.length} npm packages`)
    return
  }
  let commit = options.commit
  if (commit === undefined) {
    const git = (...args) => execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8' }).trim()
    if (git('status', '--porcelain') !== '') throw new Error('this checkout has changes that no commit holds: the offer of the source would name the wrong one')
    commit = git('rev-parse', 'HEAD')
  }
  const out = resolve(options.out)
  const program = resolve(options.program ?? join(out, 'node.wasm'))
  const programSha256 = createHash('sha256').update(readFileSync(program)).digest('hex')
  const deps = JSON.parse(readFileSync(join(REPO, 'deps.json'), 'utf8'))
  writeFileSync(join(out, 'THIRD-PARTY-NOTICES'), renderNotices(found, list, read, { programSha256 }))
  writeFileSync(join(out, 'SOURCE.txt'), renderSource({ programSha256, repository: options.repository, commit, deps, kit: kitSources(readFileSync(join(kit, 'VERSION'), 'utf8')), list, hostVersion: options['host-version'] }))
  writeFileSync(join(out, 'COPYING.AGPL-3.0'), readFileSync(join(REPO, 'LICENSE.AGPL-3.0')))
  console.log(`THIRD-PARTY-NOTICES, SOURCE.txt and COPYING.AGPL-3.0 are in ${out}`)
}

if (process.argv[1] !== undefined && import.meta.url === `file://${realpathSync(process.argv[1])}`) {
  main(process.argv.slice(2)).catch((error) => { console.error(`notices.mjs: ${error.message}`); process.exit(1) })
}
