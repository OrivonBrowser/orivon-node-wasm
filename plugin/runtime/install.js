// The project's own files in the site's storage, where the program may write them as any file of a computer.

/** Which files this storage was given, by their sums: what a new build of the site may replace. */
export const RECORD = '.orivon-node.json'
/** Files read or written at once. */
const AT_ONCE = 32

export const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((byte) => byte.toString(16).padStart(2, '0')).join('')

async function atOnce (list, run) {
  let next = 0
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, list.length) }, async () => { while (next < list.length) await run(list[next++]) }))
}

/**
 * Puts the files of `project` below `home`, once for a build of the site: a file the program or the person changed, or removed,
 * since the last build stays as it is and is named in the console. The packages of node_modules are no part of this: they are
 * read where the site serves them. `fetched(url, sha256, gzip)` answers the bytes of an archive, `begins()` hears that there is something to do, and
 * `placed(done, all)` of each file.
 */
export async function install ({ id, packs, folders = [], links = [] }, { fs, home, fetched, warn = console.warn, begins = () => {}, placed = () => {} }) {
  const at = (path) => `${home}/${path}`
  const read = async (path) => { try { return await fs.readFile(at(path)) } catch (error) { if (error.code === 'ENOENT') return undefined; throw error } }
  let before = {}
  try { before = JSON.parse(String(await read(RECORD) ?? '{}')) } catch {}
  if (before.id === id && before.pending === undefined) return
  begins()
  // By path, and a file may be named as something every object has (`constructor`).
  const had = Object.assign(Object.create(null), before.files)
  // Files a page that was closed meanwhile may have left half written: they are this page's to write again.
  const pending = new Set(before.pending ?? [])
  const files = Object.create(null)
  const todo = []
  for (const pack of packs) {
    for (const file of pack.files) {
      files[file.path] = file.sha256
      if (had[file.path] !== file.sha256 || pending.has(file.path)) todo.push({ pack, file })
    }
  }
  /** Whether the file at `path` is no longer the one a build put there. */
  const changed = async (path) => {
    if (pending.has(path)) return false
    const bytes = await read(path)
    if (bytes === undefined) return had[path] !== undefined
    const sum = await hex(bytes)
    return sum !== had[path] && sum !== files[path]
  }
  // The first visit finds nothing of anybody's, which one question answers for all the files.
  const nothing = before.files === undefined && pending.size === 0 && await fs.readdir(home).then((names) => names.length === 0, (error) => error.code === 'ENOENT')
  const kept = []
  const wanted = []
  await atOnce(todo, async (each) => { (!nothing && await changed(each.file.path) ? kept : wanted).push(each) })
  const missing = Object.keys(had).filter((path) => files[path] === undefined)
  // Each folder once, those above first: `recursive` would look at every one above each of them.
  const levels = []
  for (const folder of new Set([...folders, ...wanted.map(({ file }) => file.path.slice(0, Math.max(0, file.path.lastIndexOf('/'))))].flatMap((path) => path.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'))))) {
    if (folder !== '') (levels[folder.split('/').length] ??= []).push(folder)
  }
  const [bytes] = await Promise.all([
    Promise.all([...new Set(wanted.map((each) => each.pack))].map(async (pack) => [pack, await fetched(pack.url, pack.sha256, pack.gzip)])).then((all) => new Map(all)),
    // Before any file: a page closed from here on leaves some half written, and this says which they may be.
    fs.writeFile(at(RECORD), JSON.stringify({ id: before.id, files: had, links: before.links, pending: [...new Set([...pending, ...wanted.map(({ file }) => file.path)])] })),
    (async () => { for (const level of levels) await atOnce(level ?? [], async (folder) => { await fs.mkdir(at(folder)).catch((error) => { if (error.code !== 'EEXIST') throw error }) }) })()
  ])
  let done = 0
  await atOnce(wanted, async ({ pack, file }) => {
    // A copy: what is written goes to the browser's process, and a view is sent with all of the buffer it is a part of, 32 MB for each small file.
    await fs.writeFile(at(file.path), bytes.get(pack).slice(file.offset, file.offset + file.size))
    if (file.mode !== undefined) await fs.chmod(at(file.path), file.mode)
    placed(++done, wanted.length)
  })
  await atOnce(missing, async (path) => { if (!await changed(path)) await fs.rm(at(path), { force: true }) })
  for (const { path, target } of links) {
    const [folder, up] = [path.slice(0, path.lastIndexOf('/')), path.split('/').length - 1]
    const text = `${'../'.repeat(up)}${target}`
    let there
    try { there = await fs.readlink(at(path)) } catch (error) { if (error.code !== 'ENOENT') continue } // What the program put there itself stays.
    if (there === text) continue
    if (there !== undefined) await fs.rm(at(path))
    await fs.mkdir(at(folder), { recursive: true })
    await fs.symlink(text, at(path))
  }
  const gone = (before.links ?? []).filter((path) => !links.some((link) => link.path === path))
  for (const path of gone) { try { if ((await fs.lstat(at(path))).isSymbolicLink()) await fs.rm(at(path)) } catch (error) { if (error.code !== 'ENOENT') throw error } }
  await fs.writeFile(at(RECORD), JSON.stringify({ id, files, links: links.map(({ path }) => path) }))
  if (kept.length > 0) warn(`orivon-node: this build of the site has another version of ${kept.length} file(s) that were changed here, which stay as they are: ${kept.slice(0, 20).map(({ file }) => file.path).join(', ')}`)
}
