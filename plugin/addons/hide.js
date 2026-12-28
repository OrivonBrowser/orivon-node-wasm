// Marks every symbol of a static library hidden, so that an add-on that links it keeps its own copy to itself: a shared library exports what is
// visible and asks the program for each function that another library could replace, of which libc++ has more than a thousand.
const LINKING = 'linking'
const SYMBOL_TABLE = 8
const HIDDEN = 4
const UNDEFINED = 0x10
const EXPLICIT_NAME = 0x40
const [FUNCTION, DATA, , SECTION] = [0, 1, 2, 3]

/** The numbers and texts of a WebAssembly file. */
export class Reader {
  constructor (bytes, at = 0) { this.bytes = bytes; this.at = at }
  number () {
    let value = 0
    for (let shift = 0; ; shift += 7) {
      const byte = this.bytes[this.at++]
      value += (byte & 0x7f) * 2 ** shift
      if (byte < 0x80) return value
    }
  }

  text () {
    const size = this.number()
    this.at += size
    return this.bytes.toString('latin1', this.at - size, this.at)
  }
}

/** Changes the symbol table of the object that lies in `bytes`: a flag of the first seven keeps every length as it is. */
function hideIn (bytes) {
  const file = new Reader(bytes, 8)
  while (file.at < bytes.length) {
    const custom = bytes[file.at++] === 0
    const end = file.number() + file.at
    if (custom && file.text() === LINKING) {
      file.number()
      while (file.at < end) {
        const kind = file.number()
        const after = file.number() + file.at
        if (kind === SYMBOL_TABLE) {
          for (let left = file.number(); left > 0; left--) {
            const what = file.number()
            const place = file.at
            const flags = file.number()
            if ((flags & UNDEFINED) === 0 && what !== SECTION) bytes[place] |= HIDDEN
            if (what === DATA) {
              file.text()
              if ((flags & UNDEFINED) === 0) { file.number(); file.number(); file.number() }
            } else {
              file.number()
              if (what !== SECTION && ((flags & UNDEFINED) === 0 || (flags & EXPLICIT_NAME) !== 0)) file.text()
            }
          }
        }
        file.at = after
      }
    }
    file.at = end
  }
}

/** The archive with every object's symbols hidden. */
export function hidden (archive) {
  const bytes = Buffer.from(archive)
  if (bytes.toString('latin1', 0, 8) !== '!<arch>\n') throw new Error('not an archive')
  for (let at = 8; at + 60 <= bytes.length;) {
    const size = Number(bytes.toString('latin1', at + 48, at + 58))
    at += 60
    if (bytes.readUInt32BE(at) === 0x0061736d) hideIn(bytes.subarray(at, at + size))
    at += size + size % 2
  }
  return bytes
}
