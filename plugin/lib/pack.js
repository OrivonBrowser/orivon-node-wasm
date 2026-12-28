// The project's files as a few archives, each the bytes of whole files one after another. A site's manifest has no room for
// tens of thousands of assets and holds no name with a leading dot, and node_modules has both. A file the same as one
// already packed is not packed again; one larger than an archive is served by itself, in parts.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const PACK_BYTES = 32 * 1024 * 1024

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** `bytes` in parts of `limit`. */
export function parts (bytes, limit = PACK_BYTES) {
  const out = []
  for (let at = 0; at < bytes.length; at += limit) out.push(bytes.subarray(at, at + limit))
  return out
}

/** What the host takes an archived file for where nothing is said: a program and a script have the execute bit, any other file none. */
const usualMode = (data) => ((data[0] === 0x23 && data[1] === 0x21) || data.subarray(0, 4).toString('latin1') === '\0asm' ? 0o755 : 0o644)

/**
 * `{ packs: [{ bytes, files }], large: [{ path, bytes }], size }` for `files`, each `{ path, absolute | bytes, mode }`. A pack's
 * `files` are `{ path, offset, size, mode }`, `mode` only where it is not the one a file has by itself: what the host takes it for, or
 * 0644 with `sums`, which also gives each file its `sha256`, for files that are written one by one.
 */
export function packFiles (files, { limit = PACK_BYTES, sums = false } = {}) {
  const packs = []
  const large = []
  const seen = new Map()
  let chunks = []
  let filled = 0
  let total = 0
  const close = () => {
    if (packs.length > 0) packs.at(-1).bytes = Buffer.concat(chunks, filled)
    chunks = []
    filled = 0
  }
  for (const { path, absolute, bytes, mode } of files) {
    const data = bytes ?? readFileSync(absolute)
    total += data.length
    if (data.length > limit) { large.push({ path, bytes: data }); continue }
    const hash = sha256(data)
    let at = seen.get(hash)
    if (at === undefined) {
      if (packs.length === 0 || filled + data.length > limit) { close(); packs.push({ files: [] }) }
      at = { pack: packs.at(-1), offset: filled }
      chunks.push(data)
      filled += data.length
      seen.set(hash, at)
    }
    const own = mode ?? usualMode(data)
    at.pack.files.push({ path, offset: at.offset, size: data.length, ...(own === (sums ? 0o644 : usualMode(data)) ? {} : { mode: own }), ...(sums ? { sha256: hash } : {}) })
  }
  close()
  return { packs, large, size: total }
}
