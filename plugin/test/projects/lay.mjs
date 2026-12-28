// node lay.mjs <project> <folder of a disk> <list>: writes the files of a project as the site would ship them, WebAssembly builds in the place
// of machine code included, for a run on the WASIX host in Node.js. `list` gets the paths that may be started, one a line, which mark.c marks, and the links it makes.
import { linkSync, mkdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { collect } from '../../lib/files.js'
import { manifestOf } from '../../lib/packages.js'
import { withWasm } from '../../lib/wasm.js'

const [from, disk, list, at = `/p/${from.split('/').at(-1)}`] = process.argv.slice(2)
const dir = resolve(from)
const to = join(resolve(disk), at)
const collected = collect(dir, manifestOf(dir))
const { files, findings } = withWasm(dir, collected, { scratch: process.env.LAY_SCRATCH ?? '/tmp/orivon-lay', env: process.env })
rmSync(to, { recursive: true, force: true })
const made = new Set()
const run = []
for (const { path, absolute, bytes, mode } of files) {
  const file = join(to, path)
  if (!made.has(dirname(file))) { mkdirSync(dirname(file), { recursive: true }); made.add(dirname(file)) }
  if (bytes !== undefined) writeFileSync(file, bytes)
  else if (path.startsWith('node_modules/')) { try { linkSync(absolute, file) } catch { copyFileSync(absolute, file) } } else copyFileSync(absolute, file)
  if (((mode ?? 0) & 0o111) !== 0 || path.endsWith('.wasm')) run.push(`${at}/${path}`)
}
for (const path of collected.folders) mkdirSync(join(to, path), { recursive: true })
for (const { path, target } of collected.links) { mkdirSync(dirname(join(to, path)), { recursive: true }); run.push(`${at}/${path}\t${relative(dirname(path), target)}`) }
writeFileSync(list, `${run.join('\n')}\n`)
for (const { level, file, what } of findings) console.log(`${level}: ${file}: ${what}`)
console.log(`${files.length} files in ${to}, ${run.length} that start`)
