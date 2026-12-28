// The files of the project the site ships: the folder as it is, node_modules included. Left out: .git, .env*, what
// orivon.ignore names, the build's own folders and packages, and native add-ons but those compiled for this Node.js (addons/). Links are copied as what they point to,
// where that ships itself. A private key or a password ships only where `!name` in orivon.ignore says so.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { join, posix, relative, sep } from 'node:path'
import { BUILT, builtAddons, isWasm } from '../addons/rebuild.js'
import { commandOf, forWindows } from './bin.js'
import { hint, warning } from './findings.js'
import { ignorer } from './ignore.js'
import { laidFlat } from './linked.js'
import { BUILD_PACKAGES, buildOnly, manifestOf } from './packages.js'

/** Files that by their name may hold a secret: they ship, and are named. */
const SECRET = /(?:^|\/)(?:id_rsa|id_ed25519|id_ecdsa|id_dsa|\.npmrc|\.yarnrc\.yml|\.pypirc|\.htpasswd|(?:service-account|credentials)[^/]*\.json|[^/]*\.(?:env|pem|key|p12|pfx|jks|keystore))$/i
/** Files that are one whatever is in them. */
const SECRET_WHOLE = /(?:^|\/)(?:\.netrc|_netrc|\.git-credentials|[^/]+\.(?:p12|pfx|jks|keystore))$/i
const PRIVATE_KEY = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/
const PASSWORD = /^\s*(?:[^\s#;=]*:)?(?:_auth|_authToken|_password)\s*=\s*[^\s$]|^\s*npmAuth(?:Token|Ident)\s*:\s*["']?[^\s"'$]/m
/** Longer files are none of these. */
const MOST_SECRET = 1 << 18
const HISTORY = new Set(['.git', '.hg', '.svn', '.jj'])

/** Whether nobody but the developer is to read the file: a private key, or a password of npm's or yarn's. */
function holdsSecret (path, absolute, size) {
  if (SECRET_WHOLE.test(path)) return true
  if (!SECRET.test(path) || size > MOST_SECRET) return false
  const text = readFileSync(absolute, 'latin1')
  return PRIVATE_KEY.test(text) || (/rc(?:\.yml)?$/.test(path) && PASSWORD.test(text))
}

/**
 * `.bin/x` of a linked command as a file that runs what the link led to, since a link cannot be shipped. A script of Node's is
 * loaded as the main module, under its own path, as Node loads one through a link; any other is started by the shell.
 */
export function commandShim (from, target, text) {
  const line = /^#![^\n]*/.exec(text)?.[0].trimEnd()
  const to = posix.relative(posix.dirname(from), target)
  if (line !== undefined && !/\bnode\b/.test(line)) return Buffer.from(`#!/bin/sh\nexec "$(dirname "$0")/${to}" "$@"\n`)
  const first = line === undefined || /^#!\s*\/usr\/bin\/env\s+node$/.test(line) ? '#!/usr/bin/node' : line
  return Buffer.from(`${first}\nprocess.argv[1] = require('node:path').join(__dirname, ${JSON.stringify(to)})\nrequire('node:module').runMain()\n`)
}

/** What a build keeps for the next build alone: 65 MB for the smallest project of Next.js, of the 512 MiB a site may be. `!.next/cache` in orivon.ignore ships it. */
const CACHES = ['.next/cache']

function ignoreLines (dir, packageJson) {
  let file = ''
  try { file = readFileSync(join(dir, 'orivon.ignore'), 'utf8') } catch {}
  return [...CACHES, ...file.split('\n'), ...(Array.isArray(packageJson?.orivon?.ignore) ? packageJson.orivon.ignore : [])]
}

/** What is in a `.bin` folder, but for what is Windows' alone. */
function commandsIn (absolute) {
  const entries = readdirSync(absolute, { withFileTypes: true })
  const names = new Set(entries.map(({ name }) => name))
  return entries.filter(({ name }) => !forWindows(absolute, name, names))
}

/** A folder a build of this project wrote, which holds a site and nothing of the project. */
const isBuiltSite = (path) => { try { return statSync(join(path, '.well-known', 'orivon.json')).isFile() } catch { return false } }

const isPackageFolder = (path) => /(?:^|\/)node_modules\/(?:@[^/]+\/)?[^/@.][^/]*$/.test(path)

/** Whether npm takes `cpu` of a package.json for a computer whose `process.arch` is `wasm32`. */
export function runsHere (cpu) {
  const list = cpu === undefined ? [] : [cpu].flat().map(String)
  const taken = list.filter((one) => !one.startsWith('!'))
  return !list.includes('!wasm32') && (taken.length === 0 || taken.includes('wasm32') || taken.includes('any'))
}

/** `{ files: [{ path, absolute, mode } | { path, bytes, mode, target }], folders, addons, findings }`, `path` from the project's folder, sorted; `target` is what a command of `.bin` runs, `folders` are
 * the empty ones, `links` the packages of node_modules that are folders of the project itself, `{ path, target }`, `packages` the manifests of node_modules by folder, `machine` the packages for another processor left out, by name, `compiled` those whose add-on
 * was compiled for this Node.js. */
export function collect (dir, packageJson) {
  const ignored = ignorer(ignoreLines(dir, packageJson))
  const skip = new Set([...buildOnly(dir, packageJson)].map((folder) => relative(dir, folder).split(sep).join('/')))
  const root = realpathSync(dir)
  const files = []
  const addons = []
  const findings = []
  const linked = []
  const links = []
  const outside = []

  const folders = []
  const packages = new Map()
  const machine = new Map()

  /** Whether what lies at `path` of the project ships under its own name: what a link leads to is asked, or it would ship under another. */
  const shipsItself = (path, folder) => path === '' || path.split('/').every((name, at, names) => {
    const each = names.slice(0, at + 1).join('/')
    const isFolder = folder || at < names.length - 1
    return !HISTORY.has(name) && !name.startsWith('.env') && each !== '.orivon' && !skip.has(each) && !ignored(each, isFolder)
  })

  /** A package of the project's own workspace: a link to a folder that ships, which the program would otherwise meet twice, and which finds what lies beside it only at its own place. */
  const isMember = (real) => { const place = relative(root, real).split(sep).join('/'); return place !== '' && !place.split('/').includes('node_modules') && shipsItself(place, true) }

  /** `own` is where the folder really lies, which is not `from` below a link. */
  const walk = (from, above, own = from) => {
    const entries = posix.basename(from) === '.bin' ? commandsIn(join(dir, own)) : readdirSync(join(dir, own), { withFileTypes: true })
    if (entries.length === 0 && !from.split('/').includes('node_modules')) folders.push(from)
    for (const entry of entries) {
      const path = from === '' ? entry.name : `${from}/${entry.name}`
      const absolute = join(dir, own, entry.name)
      let stat
      try { stat = statSync(absolute) } catch { continue }
      const folder = stat.isDirectory()
      // The commands of a package of the store are for its own install.
      if (flat !== undefined && (entry.name === 'node_modules' ? !own.startsWith('node_modules/') : entry.name === '.bin' && own !== from)) {
        if (from === own && folder) for (const kept of commandsIn(absolute)) if (kept.isFile()) files.push({ path: `${path}/${kept.name}`, absolute: join(absolute, kept.name) })
        continue
      }
      if (HISTORY.has(entry.name) || (from === '' && entry.name === '.orivon') || path === BUILT || skip.has(path)) continue
      if (entry.name.startsWith('.env')) {
        findings.push(warning(path, 'left out of the site: a .env file holds secrets and every visitor could read it'))
        continue
      }
      if (ignored(path, folder) || (folder && from === '' && isBuiltSite(absolute))) continue
      if (folder && isPackageFolder(path)) {
        const manifest = manifestOf(absolute)
        // What npm would not install on such a computer is not taken there: machine code of another.
        if (!runsHere(manifest.cpu)) { machine.set(manifest.name ?? entry.name, path); continue }
        packages.set(path, manifest)
      }
      const command = posix.basename(from) === '.bin' && entry.isFile() ? commandOf(absolute) : undefined
      if (entry.isSymbolicLink() || command !== undefined) {
        let real
        // A link that leads nowhere is none, and so is what stands for one.
        try { real = realpathSync(command === undefined ? absolute : join(dir, own, command)) } catch { continue }
        if (real !== root && !real.startsWith(root + sep)) { outside.push(path); continue }
        const target = relative(root, real).split(sep).join('/')
        if (!shipsItself(target, folder)) {
          // A tool of the build has its commands in .bin, which are nobody's loss.
          if (posix.basename(from) !== '.bin') findings.push(warning(path, `left out of the site: it leads to ${target}, which does not ship`))
          continue
        }
        if (!folder && posix.basename(from) === '.bin') { files.push({ path, bytes: commandShim(path, target, readFileSync(real, 'latin1')), mode: 0o755, target }); continue }
        if (folder && isPackageFolder(path) && isMember(real)) { links.push({ path, target }); continue }
        linked.push(path)
      }
      const real = realpathSync(absolute)
      const place = relative(root, real).split(sep).join('/')
      if (own !== from && !entry.isSymbolicLink() && !shipsItself(place, folder)) continue
      if (folder) {
        if (!above.has(real)) walk(path, new Set([...above, real]), place)
      } else if (stat.isFile()) {
        if (path.endsWith('.node') && !isWasm(absolute)) addons.push(path)
        else {
          // The key of a package's own tests is no secret, and everybody has it.
          const others = place.includes('node_modules/')
          if (!others && ignored(path, false) !== false && [path, place].some((name) => holdsSecret(name, absolute, stat.size))) {
            findings.push(warning(path, `left out of the site: it holds a private key or a password, and every visitor could read it. A program that needs it there says so in orivon.ignore: !${path}`))
            continue
          }
          if (!others && SECRET.test(path)) findings.push(warning(path, 'ships with the site, where every visitor can read it: name it in orivon.ignore if it is a secret'))
          // An execute bit alone: the other bits are this computer's umask, a Windows disk has none, and each mode that is not a file's usual one costs the first visit more calls.
          files.push({ path, absolute, ...((stat.mode & 0o111) !== 0 ? { mode: 0o755 } : {}) })
        }
      }
    }
  }
  const flat = laidFlat(dir, (path) => !shipsItself(path, true), (name, real, manifest) => {
    const place = relative(root, real).split(sep).join('/')
    if (BUILD_PACKAGES.includes(name) || skip.has(place)) return false
    if (real !== root && !real.startsWith(root + sep)) { outside.push(`node_modules/${name}`); return false }
    if (runsHere(manifest.cpu)) return true
    machine.set(manifest.name ?? name, place)
    return false
  }, isMember)
  walk('', new Set([root]))
  for (const { path, real } of flat?.places ?? []) {
    packages.set(path, manifestOf(real))
    if (isMember(real)) { links.push({ path, target: relative(root, real).split(sep).join('/') }); continue }
    walk(path, new Set([root, real]), relative(root, real).split(sep).join('/'))
  }
  for (const { path, target, script } of flat?.commands ?? []) if (existsSync(script)) files.push({ path, bytes: commandShim(path, target, readFileSync(script, 'latin1')), mode: 0o755, target })
  const compiled = new Set()
  const shipped = new Map(files.map((file, index) => [file.path, index]))
  const built = Object.entries(builtAddons(dir)).flatMap(([from, addon]) => {
    if (flat === undefined) return [[from, addon, from]]
    let real
    try { real = realpathSync(join(dir, from)) } catch { return [] }
    return flat.places.filter((place) => place.real === real).map(({ path }) => [path, addon, from])
  })
  for (const [folder, { version, files: made }, from] of built) {
    const manifest = packages.get(folder)
    if (manifest === undefined) continue
    if (manifest.version !== version) {
      findings.push(warning(folder, `${manifest.name}: its add-on was compiled for version ${version} and this is ${manifest.version}: run \`npx orivon-node-wasm rebuild ${manifest.name}\` again`))
      continue
    }
    compiled.add(folder)
    for (const name of made) {
      const file = { path: `${links.find((link) => link.path === folder)?.target ?? folder}/${name}`, absolute: join(dir, BUILT, from, name), mode: 0o755 }
      if (shipped.has(file.path)) files[shipped.get(file.path)] = file
      else files.push(file)
    }
    findings.push(hint(folder, `${manifest.name}: the add-on compiled for this Node.js ships (${made.join(', ')})`))
    // What it brings for other computers is what a package looks for after its own build.
    for (let at = addons.length - 1; at >= 0; at--) if (addons[at].startsWith(`${folder}/`)) addons.splice(at, 1)
  }

  if (flat !== undefined) findings.push(hint('node_modules', `its ${flat.places.length} package(s) are linked from a store, and ship as npm lays them: a site holds no links`))
  if (outside.length > 0) findings.push(warning(outside[0], `${outside.length} link(s) lead outside the project and are left out, this one first`))
  if (linked.length > 0) findings.push(hint(linked[0], `${linked.length} link(s) are copied as the files they point to, this one first: what is met through two paths is then two copies`))
  files.sort((a, b) => (a.path < b.path ? -1 : 1))
  links.sort((a, b) => (a.path < b.path ? -1 : 1))
  return { files, folders, links, addons: addons.sort(), packages, machine, compiled, findings }
}
