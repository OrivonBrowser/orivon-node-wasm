// The bytecode a program's start leaves for the next one (Node's `src/code_keep.h`, patch 1361): one file among the project's own, which this page checks
// before it hands it to Node.js, and an order that says where to keep it.
import { hex } from './install.js'

/** Beside RECORD of install.js, in the project's folder: the site has no other storage. */
export const CODE = '.orivon-node.code'
const PACK = '/usr/lib/node/code.pack'
const ORDER = '/usr/lib/node/code.order'
const SUM = 32
const MAGIC = 'ONCODE1\n'

/** What Node.js writes at the most (patch 1361): a longer file is none of its, and is not read into the page at every visit. */
const MOST = 64 << 20

/** Node.js writes under a name of its own, `CODE.<number>`, and renames it: a tab that ends in between leaves that file, of up to MOST bytes. A program that writes one now takes far less than this. */
const LEFT_MS = 60_000

/** Removes from the project's folder `home` what a start that was cut off left of the file. */
export async function clearLeft (fs, home, now = Date.now()) {
  try {
    for (const name of await fs.readdir(home)) {
      if (!name.startsWith(`${CODE}.`) || !/^\d+$/.test(name.slice(CODE.length + 1))) continue
      if (now - (await fs.stat(`${home}/${name}`)).mtimeMs > LEFT_MS) await fs.rm(`${home}/${name}`, { force: true })
    }
  } catch {}
}

/** The bytes that were kept in the project's folder `home`, if any. */
export async function readCode (fs, home) {
  try {
    const at = `${home}/${CODE}`
    return (await fs.stat(at)).size <= MOST ? new Uint8Array(await fs.readFile(at)) : undefined
  } catch {}
}

/** Whether `bytes` are whole, and what the build `name` left. */
export async function isCode (bytes, name) {
  if (bytes.length < SUM + MAGIC.length + 4) return false
  const text = (from, length) => new TextDecoder().decode(bytes.subarray(from, from + length))
  if (text(SUM, MAGIC.length) !== MAGIC) return false
  const at = SUM + MAGIC.length
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(at, true)
  if (length !== name.length || text(at + 4, length) !== name) return false
  return await hex(bytes.slice(SUM)) === [...bytes.subarray(0, SUM)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** The files of the program that have it read what was kept, where that is of the build `name`, and keep what it compiles: `{ files, size }`. */
export async function codeFiles (kept, name, home) {
  const bytes = await kept
  const file = async (path, content) => ({ path, url: URL.createObjectURL(new Blob([content])), sha256: await hex(content) })
  const order = await file(ORDER, new TextEncoder().encode(`${home}/${CODE}\n${name}\n`))
  // One that is torn or of another build is written over by the next.
  if (bytes === undefined || !await isCode(bytes, name)) return { files: [order], size: 0 }
  return { files: [order, await file(PACK, bytes)], size: bytes.length }
}
