// A node_modules of links, as pnpm lays it (and yarn, `nodeLinker: pnpm`): each package lies once in a store, what it needs beside it, and a link names it wherever it is used. A site ships no
// links, and a package copied to where a link is would find nothing of what lies beside it. So the packages are laid as npm lays them, `pnpm install --node-linker=hoisted` too: each once, as
// high as nothing of the same name stands in its way.
import { existsSync, readdirSync, realpathSync } from 'node:fs'
import { basename, dirname, join, posix, sep } from 'node:path'
import { manifestOf } from './packages.js'

const STORES = ['.pnpm', '.store']

const listed = (dir) => { try { return readdirSync(dir, { withFileTypes: true }) } catch { return [] } }

/** `{ name: real folder }` of a node_modules folder. */
function packagesIn (modules) {
  const found = new Map()
  const take = (name, path) => { try { const real = realpathSync(path); if (existsSync(join(real, 'package.json'))) found.set(name, real) } catch {} }
  for (const { name } of listed(modules)) {
    if (name.startsWith('.')) continue
    if (name.startsWith('@')) for (const inner of listed(join(modules, name))) take(`${name}/${inner.name}`, join(modules, name, inner.name))
    else take(name, join(modules, name))
  }
  return found
}

/** The folders of the project that have a node_modules of their own: its root and the packages of its workspace. */
function importers (top, skipped, from = '') {
  const own = existsSync(join(top, from, 'node_modules')) ? [from] : []
  return [...own, ...listed(join(top, from)).filter((entry) => entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')).flatMap(({ name }) => {
    const path = from === '' ? name : `${from}/${name}`
    return skipped(path) ? [] : importers(top, skipped, path)
  })]
}

/**
 * Where each package goes: `{ places: [{ path, real, inStore }], commands: [{ path, target, script }] }`, `path` and `target` from the project's folder, `commands` what its `.bin`
 * folders start and `script` the file that is; undefined where node_modules holds no store. `skipped(path)` says which folders do not ship, `taken(name, real, manifest)` whether a package does, `isMember(real)` whether it ships as a link to a folder of the project, beside which it finds what it needs.
 */
export function laidFlat (dir, skipped, taken, isMember = () => false) {
  const top = realpathSync(dir)
  // An empty one is left where pnpm was told to lay its packages without links.
  if (!STORES.some((name) => listed(join(top, 'node_modules', name)).some((entry) => existsSync(join(top, 'node_modules', name, entry.name, 'node_modules'))))) return undefined
  const inStore = (real) => STORES.some((name) => real.startsWith(join(top, 'node_modules', name) + sep))
  const at = new Map()
  const places = []
  const commands = []
  const queue = []
  const put = (path, real) => { at.set(path, real); places.push({ path, real, inStore: inStore(real) }); if (!isMember(real)) queue.push({ path, real }) }
  /** What `name` is for code in the folder `from`, and where. */
  const seen = (name, from) => {
    for (let folder = from; ; folder = folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : '') {
      if (folder !== 'node_modules' && !folder.endsWith('/node_modules')) {
        const path = `${folder === '' ? '' : `${folder}/`}node_modules/${name}`
        if (at.has(path)) return { path, real: at.get(path) }
      }
      if (folder === '') return undefined
    }
  }
  const need = (from, needed) => {
    const got = new Map()
    for (const [name, real] of needed) {
      const manifest = manifestOf(real)
      if (!taken(name, real, manifest)) continue
      const there = seen(name, from)
      const path = there === undefined ? `node_modules/${name}` : there.real === real ? there.path : `${from === '' ? '' : `${from}/`}node_modules/${name}`
      if (there?.real !== real) put(path, real)
      got.set(name, { path, manifest, real })
    }
    return got
  }
  const all = importers(top, skipped)
  for (const from of all) {
    for (const [name, { path, manifest, real }] of need(from, packagesIn(join(top, from, 'node_modules')))) {
      const bin = typeof manifest.bin === 'string' ? { [name.split('/').at(-1)]: manifest.bin } : manifest.bin ?? {}
      for (const [command, script] of Object.entries(bin)) commands.push({ path: `${from === '' ? '' : `${from}/`}node_modules/.bin/${basename(command)}`, target: posix.join(path, String(script)), script: join(real, String(script)) })
    }
  }
  const follow = () => {
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      const { path, real } = next
      // Beside a package of the store lies what it needs; a package of the workspace has that in a node_modules of its own.
      const beside = basename(dirname(real)).startsWith('@') ? dirname(dirname(real)) : dirname(real)
      need(path, new Map([...packagesIn(inStore(real) ? beside : join(real, 'node_modules'))].filter(([, one]) => one !== real)))
    }
  }
  follow()
  // What a package asks for and does not say that it needs: pnpm keeps it where every package of the store finds it.
  for (const store of STORES) need('', new Map([...packagesIn(join(top, 'node_modules', store, 'node_modules'))].filter(([name]) => !at.has(`node_modules/${name}`))))
  follow()
  return { places, commands }
}
