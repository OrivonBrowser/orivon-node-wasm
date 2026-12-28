// package-lock.json of what ships. A package whose machine code was replaced has another content, another version or a package more than the project's own lock
// says, and npm in the tab would set that right before it installs anything: it would remove or fetch packages that are read where the site serves them, and fail.
import { readFileSync } from 'node:fs'
import { LISTS } from './packages.js'

const TAKEN = ['version', ...LISTS.filter((list) => list !== 'devDependencies'), 'bin', 'engines', 'cpu', 'os']
const PACKAGE = /^(.*?)((?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/@.][^/]*)\/package\.json$/

const read = ({ bytes, absolute }) => { try { return JSON.parse(String(bytes ?? readFileSync(absolute, 'utf8'))) } catch { return undefined } }
/** What a lock says of a package. Of its commands those that ship, since npm fetches a package anew where one is missing. */
function entryOf (manifest, linked) {
  const entry = Object.fromEntries(TAKEN.filter((key) => manifest[key] !== undefined).map((key) => [key, manifest[key]]))
  const bin = typeof entry.bin === 'string' ? { [manifest.name.split('/').at(-1)]: entry.bin } : entry.bin ?? {}
  delete entry.bin
  const commands = Object.entries(bin).filter(([name]) => linked(name))
  return commands.length === 0 ? entry : { ...entry, bin: Object.fromEntries(commands) }
}

/** The folder whose node_modules holds the package at `path`, '' for the project itself. */
const holder = (path) => path.slice(0, Math.max(0, path.lastIndexOf('node_modules/') - 1))

/**
 * `files` with each package-lock.json, and the package.json beside it, as they are for these files. `before` are the packages the
 * project has, by folder; `replaced` the folders of those another package took the place of.
 */
export function withLocks (files, before, replaced) {
  const manifests = new Map()
  for (const file of files) {
    const path = PACKAGE.exec(file.path) === null ? undefined : file.path.slice(0, -'/package.json'.length)
    if (path !== undefined && (replaced.has(path) || !before.has(path))) manifests.set(path, read(file) ?? {})
  }
  if (manifests.size === 0) return files
  const paths = new Set(files.map((file) => file.path))
  const changed = new Map()
  for (const file of files) {
    if (!/(?:^|\/)package-lock\.json$/.test(file.path) || file.path.includes('node_modules/')) continue
    const base = file.path.slice(0, -'package-lock.json'.length)
    const lock = read(file)
    if (lock?.packages === undefined) continue
    const own = [...manifests].filter(([path]) => path.startsWith(`${base}node_modules/`)).map(([path, manifest]) => [path.slice(base.length), manifest])
    // Only what the project did not have by any name: the build for this computer may be in its lock already, as one of an optional package's.
    const news = own.filter(([path, { version }]) => replaced.has(base + path) || lock.packages[path]?.version !== version)
    if (news.length === 0) continue
    const spec = {}
    for (const [path, manifest] of news) {
      if (replaced.has(base + path) && holder(path) === '' && lock.packages[path]?.version !== manifest.version) spec[path.slice('node_modules/'.length)] = manifest.version
      const { dev, optional, dependencies: asked } = lock.packages[path] ?? {}
      // What only the replaced one needs ships too, and stays.
      const needs = { ...asked, ...manifest.dependencies }
      const dependencies = Object.keys(needs).length === 0 ? undefined : needs
      lock.packages[path] = { ...entryOf({ ...manifest, dependencies }, (name) => paths.has(`${base}${path.slice(0, path.lastIndexOf('node_modules/'))}node_modules/.bin/${name}`)), ...(dev ? { dev } : {}), ...(optional ? { optional } : {}) }
    }
    // One that nobody asks for would be taken for left over, so the package it lies in or was brought for does.
    for (const [path, { version }] of news) {
      const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)
      const over = holder(path)
      const asks = Object.entries(lock.packages).some(([at, entry]) => at !== '' && (over === '' || at === over || at.startsWith(`${over}/`)) && ['dependencies', 'optionalDependencies'].some((list) => entry[list]?.[name] !== undefined))
      if (!asks && !replaced.has(base + path) && lock.packages[over] !== undefined && over !== '') lock.packages[over].dependencies = { ...lock.packages[over].dependencies, [name]: version }
    }
    const pinned = (manifest) => Object.fromEntries(Object.entries(manifest).map(([key, value]) => [key, LISTS.includes(key) ? Object.fromEntries(Object.entries(value).map(([name, range]) => [name, spec[name] ?? range])) : value]))
    lock.packages[''] = pinned(lock.packages[''] ?? {})
    changed.set(file.path, lock)
    if (Object.keys(spec).length > 0) {
      const beside = files.find((one) => one.path === `${base}package.json`)
      if (beside !== undefined) changed.set(beside.path, pinned(read(beside)))
    }
  }
  return files.map((file) => (changed.has(file.path) ? { path: file.path, mode: file.mode, bytes: Buffer.from(`${JSON.stringify(changed.get(file.path), null, 2)}\n`) } : file))
}
