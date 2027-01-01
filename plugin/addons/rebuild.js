// `npx orivon-node-wasm rebuild [package...]`: compiles the native add-ons of node_modules, from the source each package brings, for the Node.js of a site. The packages stay as they are, for
// this computer's Node.js: what is built lies in node_modules/.orivon-addons, from where the build of the site ships it in the place where the package looks for it.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, delimiter, dirname, join, sep } from 'node:path'
import { manifestOf } from '../lib/packages.js'
import { buildForBare, isForBare } from './bare.js'
import { Reader } from './hide.js'
import { otherKit } from './kit.js'
import { mended, optionsFor, variablesFor } from './known.js'
import { buildRust } from './rust/cargo.js'
import { toolsFor } from './tools.js'
import { telling, whyNot } from './why.js'

export const BUILT = 'node_modules/.orivon-addons'
const INDEX = 'index.json'
/** What a build leaves that `dlopen` takes: the last name is the one for napi-rs (rust/cargo.js). */
const LIBRARY = /\.(node|so|wasm32-wasi\.wasm)$/
/** What a build writes for the package's JavaScript to find that by: cmake-ts lists its builds, napi-rs has a loader. */
const NOTES = /(^|\/)manifest\.json$|\.wasi\.cjs$/
const WASM = '\0asm'
/** How deep below a package its build file may lie: ssh2 has it in lib/protocol/crypto. */
const DEPTH = 4

export const isWasm = (path) => { try { return readFileSync(path).toString('latin1', 0, 4) === WASM } catch { return false } }

/** `{ [folder of a package]: { version, files } }`, `files` below that folder. */
export function builtAddons (dir) {
  try { return JSON.parse(readFileSync(join(dir, BUILT, INDEX), 'utf8')) } catch { return {} }
}

const isFolder = (path) => { try { return statSync(path).isDirectory() } catch { return false } }
const entriesOf = (path) => { try { return readdirSync(path) } catch { return [] } }

/** Whether a file named as `names` lies in the package at `path`, not in another below it. */
const holds = (path, names, depth) => {
  const entries = entriesOf(path)
  return entries.some((entry) => names.includes(entry)) || (depth > 0 && entries.some((entry) => entry !== 'node_modules' && entry !== 'prebuilds' && !entry.startsWith('.') && isFolder(join(path, entry)) && holds(join(path, entry), names, depth - 1)))
}

/** What npm would run when it installs the package, but for what comes after the build. */
const scriptsOf = ({ scripts = {} }) => {
  const own = ['preinstall', 'install'].filter((name) => typeof scripts[name] === 'string')
  return own.includes('install') || typeof scripts.postinstall !== 'string' ? own : [...own, 'postinstall']
}

/** The first folder at or below `path` that has a binding.gyp, from it. */
function gypBelow (path, depth = DEPTH, from = '.') {
  const entries = entriesOf(join(path, from))
  if (entries.includes('binding.gyp')) return from
  if (depth === 0) return undefined
  return entries.filter((entry) => entry !== 'node_modules' && !entry.startsWith('.') && isFolder(join(path, from, entry))).map((entry) => gypBelow(path, depth - 1, join(from, entry))).find((found) => found !== undefined)
}

/** Whether the package at `path` brings the source of an add-on: a build file, and further down one that its install script knows of. */
function bringsSource (path) {
  if (existsSync(join(path, 'binding.gyp'))) return true
  const manifest = manifestOf(path)
  return isForBare(path, manifest) || (scriptsOf(manifest).length > 0 && holds(path, ['binding.gyp', 'CMakeLists.txt'], DEPTH))
}

/** The folders of the packages of `dir` that bring a native add-on's source, from it. A link leads to a package as npm and pnpm lay it. */
export function withSource (dir, from = 'node_modules') {
  return entriesOf(join(dir, from)).filter((name) => !name.startsWith('.') && isFolder(join(dir, from, name))).flatMap((name) => {
    const path = `${from}/${name}`
    if (name.startsWith('@')) return withSource(dir, path)
    return [...(bringsSource(join(dir, path)) ? [path] : []), ...withSource(dir, `${path}/node_modules`)]
  })
}

/** Where pnpm links every package of its store, those included that only another package needs. */
const HOISTED = 'node_modules/.pnpm/node_modules'

/** `withSource`, and what only the store of pnpm has, each package once. */
function everySource (dir) {
  const seen = new Set()
  return [...withSource(dir), ...withSource(dir, HOISTED)].filter((folder) => { const real = realpathSync(join(dir, folder)); return !seen.has(real) && seen.add(real) })
}

/** Every file below `dir` that is no object of a build, from it. */
function filesOf (dir, from = '') {
  return readdirSync(join(dir, from), { withFileTypes: true }).flatMap((entry) => {
    const path = from === '' ? entry.name : `${from}/${entry.name}`
    if (entry.isDirectory()) return ['obj.target', 'obj.host', '.deps', 'node_modules', 'CMakeFiles', 'staging'].includes(entry.name) ? [] : filesOf(dir, path)
    return [path]
  })
}

const notesOf = (to) => new Map(filesOf(to).filter((path) => NOTES.test(path)).map((path) => [path, readFileSync(join(to, path), 'latin1')]))

/** What a build made that the package's JavaScript reads: libraries, and what it wrote down about them. `before` is what `notesOf` said of the source. */
function results (to, before) {
  const files = filesOf(to)
  const made = files.filter((path) => LIBRARY.test(path) && isWasm(join(to, path)))
  return made.length === 0 ? [] : [...made, ...files.filter((path) => NOTES.test(path) && before.get(path) !== readFileSync(join(to, path), 'latin1'))]
}

/** Copies the source without what was built before, with the changes that known sources need. */
function copySource (source, to, name) {
  rmSync(to, { recursive: true, force: true })
  mkdirSync(dirname(to), { recursive: true })
  const real = realpathSync(source)
  // An older build may hold machine code; a folder `build` that came with the package may be a part of its source.
  const left = [join(real, 'prebuilds'), join(real, 'build', 'Release'), join(real, 'build', 'Debug'), join(real, '.git')]
  if (existsSync(join(real, 'build', 'Makefile'))) left.push(join(real, 'build'))
  // A checkout has the packages that its developers use, which are found where they are.
  if (existsSync(join(real, '.git'))) left.push(join(real, 'node_modules'))
  cpSync(real, to, { recursive: true, dereference: true, filter: (path) => !left.some((one) => path === one || path.startsWith(one + sep)) && !(path.endsWith('.node') && !isWasm(path) && !isFolder(path)) })
  for (const path of filesOf(to)) {
    const text = mended(name, path, () => readFileSync(join(to, path), 'utf8'))
    if (text !== undefined) writeFileSync(join(to, path), text)
  }
}

/** Builds one package, from `rust`, a crate's folder, or `from`, a checkout of its source, where that is given; answers the files it made, or throws with what its build said. */
function build (dir, folder, { env, gyp, program, verbose, rust, from, cargo, runnable }) {
  const source = from ?? join(dir, folder)
  const manifest = manifestOf(source)
  // Where a package of its own would stand, so that it finds the headers of others (node-addon-api) as it does in its place.
  const to = join(dir, BUILT, folder)
  if (rust === undefined) copySource(source, to, manifest.name)
  else { rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true }) }
  const real = realpathSync(source)
  const before = notesOf(to)
  const tools = toolsFor(join(dir, BUILT, '.tools'), { env, program, gyp })
  // The commands of the packages beside it, as npm gives them to a script. Linked, those lie beside where the link leads.
  const [tool, ...path] = tools.env.PATH.split(delimiter)
  const place = from === undefined ? real : realpathSync(join(dir, folder))
  const commands = [join(to, 'node_modules/.bin'), join(real, 'node_modules/.bin'), join(dirname(place), '.bin'), join(dir, 'node_modules/.bin')]
  const beside = basename(dirname(place)).startsWith('@') ? dirname(dirname(place)) : dirname(place)
  const surroundings = {
    ...tools.env,
    ...variablesFor(manifest.name),
    PATH: [tool, ...commands.filter(existsSync), ...path].join(delimiter),
    NODE_PATH: [join(real, 'node_modules'), join(place, 'node_modules'), beside].join(delimiter),
    ORIVON_ADDON_PACKAGE: to,
    ORIVON_ADDON_OPTIONS: JSON.stringify(optionsFor(manifest.name)),
    INIT_CWD: dir,
    npm_package_name: manifest.name,
    npm_package_version: manifest.version,
    npm_config_loglevel: verbose ? 'info' : 'error'
  }
  let said = ''
  const run = (command, args, extra = {}, cwd = to) => {
    const done = spawnSync(command, args, { cwd, env: { ...surroundings, ...extra }, encoding: 'utf8', maxBuffer: 1 << 28, stdio: verbose ? 'inherit' : ['ignore', 'pipe', 'pipe'] })
    said += `${done.stdout ?? ''}${done.stderr ?? ''}${done.error?.message ?? ''}`
    return done.status === 0
  }
  // As npm installs it: the script may write files that the build reads, or build in a way of its own.
  const scripts = rust === undefined ? scriptsOf(manifest) : []
  if (rust !== undefined) buildRust(rust, to, { ...manifest, ...manifestOf(rust), name: manifest.name }, { installed: source, env: surroundings, scratch: join(dir, BUILT, '.tools/rust'), extra: cargo, run: (command, args, whole, cwd) => run(command, args, whole, cwd) })
  let went = scripts.every((name) => run('sh', ['-c', manifest.scripts[name]], { npm_lifecycle_event: name, npm_lifecycle_script: manifest.scripts[name] }))
  if (isForBare(to, manifest)) buildForBare(to, manifest, (command, args, own) => run(command, args, own ? { NODE_OPTIONS: env.NODE_OPTIONS ?? '', PATH: env.PATH } : {}))
  let made = results(to, before)
  // A script that found something else to do, and npm's own rule where there is none. What node-gyp could not build once it cannot build again.
  const gypAt = from === undefined ? (existsSync(join(to, 'binding.gyp')) ? '.' : undefined) : gypBelow(to)
  if (made.length === 0 && !existsSync(tools.built) && gypAt !== undefined) {
    went = run('node-gyp', ['rebuild'], {}, join(to, gypAt))
    made = results(to, before)
  }
  // A script that builds by way of `prebuild` stops there with every Node.js of Node-API 10 or later, whose version it compares as text.
  if (made.length === 0 && existsSync(join(to, 'CMakeLists.txt')) && existsSync(join(to, 'node_modules/.bin/cmake-js'))) {
    went = run(join(to, 'node_modules/.bin/cmake-js'), ['rebuild'])
    made = results(to, before)
  }
  const kept = new Map(made.map((file) => [file, readFileSync(join(to, file))]))
  if (env.ORIVON_ADDON_KEEP === undefined || made.length > 0) rmSync(to, { recursive: true, force: true })
  // A build that stopped may have made another add-on before, such as one of the package's own tests.
  if (made.length === 0 || !went) throw new Error(said.trim() === '' ? `its build ${went ? 'made no add-on' : 'failed, and said nothing'}` : said)
  for (const [file, bytes] of kept) {
    mkdirSync(dirname(join(to, file)), { recursive: true })
    // What the host does to a library as it loads one takes longer than loading it, and is the same every time.
    writeFileSync(join(to, file), LIBRARY.test(file) ? runnable(bytes) : bytes, { mode: 0o755 })
  }
  return made
}

/** The names a library asks for that it looks for before it calls (a weak symbol): its linker lists them in the section `dylink.0`. */
function askedSoftly (module) {
  const [IMPORT_INFO, WEAK] = [4, 1]
  const names = new Set()
  for (const section of WebAssembly.Module.customSections(module, 'dylink.0')) {
    const file = new Reader(Buffer.from(section))
    while (file.at < file.bytes.length) {
      const kind = file.number()
      const end = file.number() + file.at
      if (kind === IMPORT_INFO) {
        for (let left = file.number(); left > 0; left--) {
          file.text()
          const name = file.text()
          if ((file.number() & WEAK) !== 0) names.add(name)
        }
      }
      file.at = end
    }
  }
  return names
}

/** The names a module asks of the program that the program does not have: the add-on would stop where it calls one. */
export function missing (bytes, names) {
  const module = new WebAssembly.Module(bytes)
  const softly = askedSoftly(module)
  const own = new Set(WebAssembly.Module.exports(module).map(({ name }) => name))
  // The last is a function that sets a variable of a thread up, which there is only where it needs one: the code looks before it calls.
  // errno is each thread's own, and the host knows where.
  const known = /^(memory|errno|h_errno|__indirect_function_table|__stack_pointer|__memory_base|__table_base|__cpp_exception|__c_longjmp|_ZTH.*)$/
  return [...new Set(WebAssembly.Module.imports(module)
    .filter(({ module: from, name }) => ['env', 'GOT.mem', 'GOT.func'].includes(from) && !known.test(name) && !softly.has(name) && !own.has(name) && !names.has(name)).map(({ name }) => name))]
}

/** `runnable` gives a library's bytes as the host would run them, and `rust` or `from` is the folder of the crate, or the checkout, that the one package `wanted` is made of, for a package that brings no source. */
export function rebuild (dir, wanted, { env = process.env, program, gyp, verbose = false, rust, from, cargo = [], runnable = (bytes) => bytes, say = console.log }) {
  const all = rust === undefined && from === undefined ? everySource(dir) : wanted.flatMap((name) => ['node_modules', HOISTED].map((place) => `${place}/${name}`).filter((folder) => existsSync(join(dir, folder))).slice(0, 1))
  const folders = wanted.length === 0 ? all : all.filter((folder) => wanted.includes(manifestOf(join(dir, folder)).name))
  let failed = 0
  for (const name of wanted) {
    if (folders.some((folder) => manifestOf(join(dir, folder)).name === name)) continue
    failed++
    say(`${name}: ${['node_modules', HOISTED].some((place) => existsSync(join(dir, place, name))) ? 'it brings no source of an add-on (no binding.gyp, and no CMakeLists.txt that its install script builds): name a checkout of it with --source, or its crate with --rust' : 'no such package in node_modules'}`)
  }
  const names = new Set(readFileSync(join(program, 'symbols.txt'), 'utf8').split('\n'))
  const built = builtAddons(dir)
  const kit = folders.length === 0 ? undefined : otherKit(env.PATH)
  if (kit !== undefined) say(kit)
  for (const folder of folders) {
    const { name, version } = manifestOf(join(dir, folder))
    const checkout = rust ?? from
    const { name: other, version: its } = checkout === undefined || !existsSync(join(checkout, 'package.json')) ? {} : manifestOf(checkout)
    if (other === name && its !== undefined && its !== version) say(`${name}: node_modules has version ${version} and ${checkout} has ${its}: its JavaScript may ask for what is not there`)
    try {
      const files = build(dir, folder, { env, gyp, program, verbose, rust, from, cargo, runnable })
      built[folder] = { version, files }
      const libraries = files.filter((file) => LIBRARY.test(file))
      say(`${name}@${version}: ${libraries.map((file) => `${file} (${Math.ceil(statSync(join(dir, BUILT, folder, file)).size / 1024)} KiB)`).join(', ')}`)
      for (const file of libraries) {
        const lacks = missing(readFileSync(join(dir, BUILT, folder, file)), names)
        if (lacks.length > 0) say(`  ${file} uses what this Node.js does not have, and ends the program where it calls it: ${lacks.join(', ')}`)
      }
    } catch (error) {
      failed++
      delete built[folder]
      const output = String(error.message)
      say([`${name}@${version}: not built${whyNot(output) === undefined ? '' : `: ${whyNot(output)}.`}`, ...telling(output).map((line) => `  ${line}`)].join('\n'))
    }
  }
  rmSync(join(dir, BUILT, '.tools'), { recursive: true, force: true })
  mkdirSync(join(dir, BUILT), { recursive: true })
  writeFileSync(join(dir, BUILT, INDEX), `${JSON.stringify(built, null, 2)}\n`)
  return failed === 0 ? 0 : 1
}
