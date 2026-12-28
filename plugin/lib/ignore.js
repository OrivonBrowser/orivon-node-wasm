// The patterns of `orivon.ignore`, read as .npmignore reads its own: `*`, `**`, `?`, a trailing `/` for folders alone,
// a pattern with a `/` anchored at the project, `!` to take a name back. The last one that matches decides.
const escaped = (text) => text.replace(/[.+^${}()|[\]\\]/g, '\\$&')

function rule (line) {
  let text = line.trim()
  if (text === '' || text.startsWith('#')) return undefined
  const take = text.startsWith('!')
  if (take) text = text.slice(1)
  const folder = text.endsWith('/')
  if (folder) text = text.slice(0, -1)
  const anchored = text.includes('/')
  if (text.startsWith('/')) text = text.slice(1)
  const body = text.split(/(\*\*\/|\*\*|\*|\?)/).map((part) =>
    part === '**/' ? '(?:.*/)?' : part === '**' ? '.*' : part === '*' ? '[^/]*' : part === '?' ? '[^/]' : escaped(part)).join('')
  return { take, folder, pattern: new RegExp(`${anchored ? '^' : '(?:^|/)'}${body}$`) }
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
