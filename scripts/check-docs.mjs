// check-docs.mjs [root]: what README.md and docs/ say of the patches and of files is true. A link or a path in backticks names a file that exists, a patch number in
// backticks is a patch, and docs/patches.md has one row for each patch. Prints each fault and ends with 1 if there is one.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..'))
const faults = []
const patches = ['node', 'v8'].flatMap((folder) => {
  const at = join(root, 'patches', folder)
  return existsSync(at) ? readdirSync(at).filter((name) => /^\d{4}-.*\.patch$/.test(name)).map((name) => ({ number: name.slice(0, 4), folder })) : []
})
const docs = join(root, 'docs')
const pages = ['README.md', ...(existsSync(docs) ? readdirSync(docs).filter((name) => name.endsWith('.md')).map((name) => `docs/${name}`) : [])].filter((page) => existsSync(join(root, page)))
// Only paths that start with one of these are this repository's: the others are in Node's tree or the reader's project.
const own = /^(docs|notes|packaging|patches|plugin|port|scripts|tests)\/[\w./-]+$/
// The slug GitHub gives a heading.
const slug = (heading) => heading.toLowerCase().replace(/[^\w\- ]/g, '').trim().replace(/ /g, '-')
const headings = (file) => readFileSync(file, 'utf8').split('\n').filter((line) => /^#{1,6} /.test(line)).map((line) => slug(line.replace(/^#+ /, '')))

for (const page of pages) {
  const text = readFileSync(join(root, page), 'utf8').replace(/^```[\s\S]*?^```/gm, '')
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(target)) continue
    const [path, anchor] = target.split('#')
    const file = path ? resolve(root, dirname(page), path) : join(root, page)
    if (relative(root, file).startsWith('..') || !existsSync(file)) faults.push(`${page}: the link ${target} leads nowhere`)
    else if (anchor && statSync(file).isFile() && !headings(file).includes(anchor)) faults.push(`${page}: ${path || page} has no heading #${anchor}`)
  }
  for (const [, code] of text.matchAll(/`([^`\n]+)`/g)) {
    if (/^\d{4}$/.test(code) && !patches.some((patch) => patch.number === code)) faults.push(`${page}: there is no patch ${code}`)
    if (own.test(code) && !existsSync(join(root, code))) faults.push(`${page}: there is no ${code}`)
  }
}

const table = join(docs, 'patches.md')
if (!existsSync(table)) faults.push('docs/patches.md is missing')
else {
  const rows = [...readFileSync(table, 'utf8').matchAll(/^\| `(\d{4})` \| `(\w+)` \|/gm)]
  for (const { number, folder } of patches) {
    const found = rows.filter((row) => row[1] === number)
    if (found.length !== 1) faults.push(`docs/patches.md: ${found.length} rows for patch ${number}, one is wanted`)
    else if (found[0][2] !== folder) faults.push(`docs/patches.md: patch ${number} lies in patches/${folder}, not patches/${found[0][2]}`)
  }
}

for (const fault of faults) console.log(fault)
console.log(`${pages.length} pages, ${patches.length} patches: ${faults.length} faults`)
process.exit(faults.length ? 1 : 0)
