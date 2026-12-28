// Add-ons written for Bare and Node.js at once (sodium-native, udx-native, rocksdb-native): CMake builds them, with modules that the package names among its devDependencies and that
// an install leaves out. No script of theirs builds one, since the package brings a build for each system it knows.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Whether Node.js loads what the package at `path` builds: one without cmake-napi is for Bare alone. */
export const isForBare = (path, manifest) => manifest.addon === true && manifest.devDependencies?.['cmake-napi'] !== undefined && existsSync(join(path, 'CMakeLists.txt'))

/** The built `.node` files below `dir`. */
const below = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((entry) => entry.isFile() && entry.name.endsWith('.node')).map((entry) => ({ name: entry.name, path: join(entry.parentPath, entry.name) }))

/** Builds the package at `to`; `run(command, args, own)` answers whether that went well, `own` for a tool that is to know which computer it runs on. */
export function buildForBare (to, manifest, run) {
  const modules = Object.fromEntries(Object.entries(manifest.devDependencies ?? {}).filter(([name]) => name.startsWith('cmake-')))
  // These want a CMake newer than most systems have; that one is a package too.
  writeFileSync(join(to, 'package.json'), JSON.stringify({ ...manifest, devDependencies: {}, dependencies: { ...manifest.dependencies, ...modules, 'cmake-runtime': '*' } }))
  if (!run('npm', ['install', '--no-package-lock', '--ignore-scripts', '--no-audit', '--no-fund'], true)) return
  const tool = readdirSync(join(to, 'node_modules')).find((name) => /^cmake-runtime-/.test(name))
  const cmake = tool === undefined ? 'cmake' : join(to, 'node_modules', tool, 'bin', process.platform === 'win32' ? 'cmake.exe' : 'cmake')
  if (!run('sh', ['-c', 'chmod +x "$0" 2>/dev/null; "$0" -G "Unix Makefiles" -S . -B build -DCMAKE_BUILD_TYPE=Release', cmake])) return
  // cmake-napi's name for the one that Node.js loads, beside the one for Bare.
  const name = manifest.name.replace('/', '__').replace(/^@/, '')
  const target = `${name}-${manifest.version}-${createHash('sha256').update(`napi ${join(to, 'package.json')}`).digest('hex').slice(0, 8)}_module`
  if (!run('sh', ['-c', '"$0" --build build --parallel "$JOBS" --target "$1"', cmake, target])) return
  const place = join(to, 'prebuilds/linux-wasm32')
  mkdirSync(place, { recursive: true })
  for (const { name, path } of below(join(to, 'build'))) renameSync(path, join(place, name))
}
