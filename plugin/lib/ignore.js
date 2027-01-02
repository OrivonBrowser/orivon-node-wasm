// The patterns of `orivon.ignore`, read as .npmignore reads its own: `*`, `**`, `?`, `[a-z]`, `[!a-z]`, a `\` before a character that stands for itself, a trailing `/` for folders alone,
// a pattern with a `/` anchored at the project, `!` to take a name back. The last one that matches decides.
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A part of a pattern that is more than text. A `[` that nothing closes before the next `/` is text. */
const SPECIAL = /(\*\*\/|\*\*|\*|\?|\\[^]|\[[!^]?\]?(?:\[:\w+:\]|\\[^/]|(?!\[:\w+:\])[^\]/\\])*\])/u
const NAMED = { alnum: '\\p{L}\\p{Nl}\\p{Nd}', alpha: '\\p{L}\\p{Nl}', blank: ' \\t', digit: '\\p{Nd}', lower: '\\p{Ll}', punct: '\\p{P}', space: '\\s', upper: '\\p{Lu}', word: '\\p{L}\\p{Nl}\\p{Nd}\\p{Pc}', xdigit: 'A-Fa-f0-9' }

/** `[...]` as an expression for one character that is no `/`. */
function oneOf (text) {
  const not = /^\[[!^]/.test(text)
  const items = [...text.slice(not ? 2 : 1, -1).matchAll(/\[:(\w+):\]|\\([^])|([^])/gu)].map(([, name, kept, plain]) => (Object.hasOwn(NAMED, name ?? '') ? { set: NAMED[name] } : { char: kept ?? plain ?? `[:${name}:]`, dash: plain === '-' }))
  let set = ''
  const put = (char) => char.replace(/[\\\]^[-]/g, '\\$&')
  for (let at = 0; at < items.length; at++) {
    const [{ set: named, char }, dash, last] = items.slice(at, at + 3)
    if (named !== undefined) set += named
    else if (dash?.dash && last?.char !== undefined) {
      // A range that runs backwards holds nothing.
      if (char.codePointAt(0) <= last.char.codePointAt(0)) set += `${put(char)}-${put(last.char)}`
      at += 2
    } else set += put(char)
  }
  return set === '' ? (not ? '[^/]' : '(?!)') : `(?!/)[${not ? '^' : ''}${set}]`
}

/** `path` as a pattern that names it and nothing like it. */
export const literally = (path) => path.replace(/[*?[\]\\]/g, '\\$&')

function rule (line) {
  let text = line.trim()
  if (text === '' || text.startsWith('#')) return undefined
  const take = text.startsWith('!')
  if (take) text = text.slice(1)
  const folder = text.endsWith('/')
  if (folder) text = text.slice(0, -1)
  const anchored = text.includes('/')
  if (text.startsWith('/')) text = text.slice(1)
  const body = text.split(SPECIAL).map((part, at) => (at % 2 === 0 ? escaped(part)
    : part === '**/' ? '(?:.*/)?' : part === '**' ? '.*' : part === '*' ? '[^/]*' : part === '?' ? '[^/]' : part.startsWith('\\') ? escaped(part.slice(1)) : oneOf(part))).join('')
  return { take, folder, pattern: new RegExp(`${anchored ? '^' : '(?:^|/)'}${body}$`, 'u') }
}

/** `(path, isFolder) => boolean` over the lines of the patterns, `path` from the project's folder with `/`; undefined, which is as good as false, where no line names it. */
export function ignorer (lines) {
  const rules = lines.map(rule).filter((one) => one !== undefined)
  return (path, isFolder) => {
    let out
    for (const one of rules) if ((isFolder || !one.folder) && one.pattern.test(path)) out = !one.take
    return out
  }
}
