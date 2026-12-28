// The memory a WebAssembly build of a napi-rs package starts with. Its JavaScript takes 256 MiB, or 1 GiB where the package says so, for a module that needs 64 and grows by itself.
// A program has 4 GiB here in all, and a tool started in three threads takes that three times. So the shipped copy starts with what the module needs and 64 MiB.
import { readFileSync } from 'node:fs'

const LOADER = /(new WebAssembly\.Memory\(\{\s*initial: )(\d+)(,\s*maximum: \d+,\s*shared: true\b)/
const MORE = 1024

/** The pages the first memory a module imports has at least, undefined where it imports none. */
export function pagesOf (bytes) {
  let at = 8
  const number = () => { let value = 0; for (let shift = 0; ; shift += 7) { const byte = bytes[at++]; value += (byte & 127) * 2 ** shift; if (byte < 128) return value } }
  const limits = () => { const flags = bytes[at++]; const least = number(); if ((flags & 1) !== 0) number(); return least }
  while (at < bytes.length) {
    const id = bytes[at++]
    const size = number()
    if (id !== 2) { at += size; continue }
    for (let left = number(); left > 0; left--) {
      for (let name = 0; name < 2; name++) { const length = number(); at += length }
      const kind = bytes[at++]
      if (kind === 0) number()
      else if (kind === 1) { at++; limits() } else if (kind === 2) return limits()
      else if (kind === 3) at += 2
      else return undefined // A type this does not read, so the memory stays as it was.
    }
    return undefined
  }
  return undefined
}

/** `files` with the loaders `path.wasi.cjs` of napi-rs starting with less. `own(path)` says which files the build fetched. */
export function withLessMemory (files, own) {
  const modules = new Map(files.filter(({ path }) => path.endsWith('.wasm32-wasi.wasm')).map((file) => [file.path, file]))
  return files.map((file) => {
    const module = file.path.endsWith('.wasi.cjs') && file.absolute !== undefined && own(file.path) ? modules.get(file.path.replace(/\.wasi\.cjs$/, '.wasm32-wasi.wasm')) : undefined
    if (module?.absolute === undefined) return file
    const text = readFileSync(file.absolute, 'utf8')
    const was = Number(LOADER.exec(text)?.[2] ?? 0)
    if (was <= MORE) return file
    const needs = pagesOf(readFileSync(module.absolute))
    if (needs === undefined || needs + MORE >= was) return file
    return { path: file.path, mode: file.mode, bytes: Buffer.from(text.replace(LOADER, `$1${needs + MORE}$3`)) }
  })
}
