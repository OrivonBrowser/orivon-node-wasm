// ICU's data package: a table of names and places (ICU's ucmndata.h), then the items. Node.js reads the table and, of the items, what it needs.

/** What every start of Node.js reads: converters' names, and the versions `process.versions` tells of the time zones and the locales. */
const FIRST = ['cnvalias.icu', 'supplementalData.res', 'zoneinfo64.res']

/** The numbers of the pieces of `size` bytes that hold the table and the items every start reads. */
export function firstPieces (data, size) {
  const found = new Set([0])
  const table = data.length < 32 ? 0 : data.readUInt16LE(0)
  // Not a package that can be read: Node.js says so when it starts, and it is no reason to stop a build.
  if (data.length < table + 12 || data.readUInt16LE(2) !== 0x27da) return [...found]
  const count = data.readUInt32LE(table)
  const place = (at) => table + data.readUInt32LE(table + 8 + 8 * at)
  if (count === 0 || table + 4 + 8 * count > data.length) return [...found]
  const add = (from, to) => { for (let at = Math.floor(from / size); at * size < Math.min(to, data.length); at++) found.add(at) }
  add(0, place(0))
  for (let at = 0; at < count; at++) {
    const from = table + data.readUInt32LE(table + 4 + 8 * at)
    const name = data.toString('latin1', from, data.indexOf(0, from))
    // "icudt78l/<name>": the folders below it hold items of the same names.
    if (FIRST.includes(name.slice(name.indexOf('/') + 1))) add(place(at), at + 1 < count ? place(at + 1) : data.length)
  }
  return [...found].sort((a, b) => a - b)
}
