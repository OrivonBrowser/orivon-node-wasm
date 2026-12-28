// Which packages of node_modules are only there for the build: orivon-sdk, this plugin and what nothing else needs.
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'

export const BUILD_PACKAGES = ['orivon-sdk', 'orivon-node-wasm']
export const LISTS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']

export const manifestOf = (dir) => { try { return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) } catch { return {} } }

/** The folder of `name` as Node finds it from `from`, no higher than `top`. */
export function folderOf (name, from, top) {
  for (let dir = from; ; dir = dirname(dir)) {
    const found = join(dir, 'node_modules', name)
    if (existsSync(join(found, 'package.json'))) return found
    if (dir === top || dirname(dir) === dir) return undefined
  }
}

function closure (top, seeds) {
  const found = new Set()
  const queue = seeds.map((name) => folderOf(name, top, top)).filter((dir) => dir !== undefined)
  while (queue.length > 0) {
    const dir = queue.pop()
    const real = realpathSync(dir)
    if (found.has(dir)) continue
    found.add(dir)
    const manifest = manifestOf(dir)
    // Under a linked layout the packages of a package stand beside its real folder.
    const from = real === dir ? dir : real
    for (const list of LISTS) {
      for (const name of Object.keys(manifest[list] ?? {})) {
        if (list === 'devDependencies') continue
        const next = folderOf(name, from, from.startsWith(top + sep) ? top : undefined)
        if (next !== undefined) queue.push(next)
      }
    }
  }
  return found
}

/** The folders, from the project, of the packages the site leaves out. */
export function buildOnly (dir, packageJson) {
  const names = LISTS.flatMap((list) => Object.keys(packageJson?.[list] ?? {}))
  const needed = closure(dir, names.filter((name) => !BUILD_PACKAGES.includes(name)))
  const tools = closure(dir, names.filter((name) => BUILD_PACKAGES.includes(name)))
  return new Set([...tools].filter((one) => !needed.has(one)))
}
