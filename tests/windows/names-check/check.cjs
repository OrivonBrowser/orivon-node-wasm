#!/usr/bin/env node
// Says PASS or FAIL for each thing Linux does with names that the disks of Windows and macOS do not. Every line passes in
// Node.js on Linux, which is what it is held to. It keeps its files in `names/` and looks at them again at the next start.
// The lines go to the terminal and, on port 3105 (`PORT`), to a page; the last says how many failed.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { isDeepStrictEqual } = require('node:util')

const top = path.join(process.cwd(), 'names')
const lines = []
const say = (line) => { lines.push(line); console.log(line) }
const codeOf = (run) => { try { run(); return 'done' } catch (error) { return error.code ?? String(error) } }
const read = (at) => fs.readFileSync(at, 'utf8')
const names = (at) => fs.readdirSync(at).sort()

let failed = 0
async function check (what, run, expected) {
  let got
  try { got = await run() } catch (error) { got = error.code ?? String(error) }
  const good = isDeepStrictEqual(got, expected)
  if (!good) failed++
  say(`${good ? 'PASS' : 'FAIL'} ${what}${good ? '' : `: ${JSON.stringify(got)}, not ${JSON.stringify(expected)}`}`)
}

/** A new empty folder for one check. */
let nth = 0
function room () {
  const at = path.join(top, `r${++nth}`)
  fs.mkdirSync(at)
  return (name) => path.join(at, name)
}

async function main () {
  const kept = path.join(top, 'kept')
  const second = fs.existsSync(path.join(kept, 'whole'))
  if (second) {
    await check('next visit: A and a are both there, each with its own bytes', () => [names(path.join(kept, 'files')), read(path.join(kept, 'files/A')), read(path.join(kept, 'files/a'))], [['A', 'a'], 'upper', 'lower'])
    await check('next visit: Dir and dir are two folders', () => [names(path.join(kept, 'Dir')), names(path.join(kept, 'dir'))], [['in-Dir'], ['in-dir']])
  }
  fs.rmSync(top, { recursive: true, force: true })
  fs.mkdirSync(top)

  let at = room()
  fs.writeFileSync(at('A'), 'upper')
  fs.writeFileSync(at('a'), 'lower')
  await check('A, then a: two files', () => [names(at('.')), read(at('A')), read(at('a'))], [['A', 'a'], 'upper', 'lower'])
  await check('the plain one is removed, the other stays', () => { fs.unlinkSync(at('A')); return [names(at('.')), read(at('a')), fs.existsSync(at('A'))] }, [['a'], 'lower', false])

  at = room()
  fs.writeFileSync(at('Readme'), 'x')
  await check('readme is not there where only Readme is', () => [fs.existsSync(at('readme')), codeOf(() => fs.readFileSync(at('readme'))), codeOf(() => fs.unlinkSync(at('README'))), codeOf(() => fs.renameSync(at('readme'), at('y')))], [false, 'ENOENT', 'ENOENT', 'ENOENT'])
  await check('O_EXCL makes readme beside Readme, once', () => [codeOf(() => fs.writeFileSync(at('readme'), 'y', { flag: 'wx' })), codeOf(() => fs.writeFileSync(at('readme'), 'z', { flag: 'wx' })), read(at('Readme')), read(at('readme'))], ['done', 'EEXIST', 'x', 'y'])

  at = room()
  await check('Dir and dir are two folders', () => { fs.mkdirSync(at('Dir')); fs.mkdirSync(at('dir')); fs.writeFileSync(at('Dir/f'), '1'); fs.writeFileSync(at('dir/f'), '2'); return [codeOf(() => fs.mkdirSync(at('dir'))), read(at('Dir/f')), read(at('dir/f'))] }, ['EEXIST', '1', '2'])
  await check('a folder in a folder of another case', () => { fs.mkdirSync(at('DIR/x/X'), { recursive: true }); return [names(at('.')), names(at('DIR'))] }, [['DIR', 'Dir', 'dir'], ['x']])

  at = room()
  await check('a renamed to A is one file', () => { fs.writeFileSync(at('a'), '1'); fs.renameSync(at('a'), at('A')); return [names(at('.')), read(at('A')), fs.existsSync(at('a'))] }, [['A'], '1', false])
  await check('a renamed over A takes its place', () => { fs.writeFileSync(at('a'), '2'); fs.renameSync(at('a'), at('A')); return [names(at('.')), read(at('A'))] }, [['A'], '2'])
  await check('a file moved to a, beside A', () => { fs.writeFileSync(at('t'), '3'); fs.renameSync(at('t'), at('a')); return [names(at('.')), read(at('A')), read(at('a'))] }, [['A', 'a'], '2', '3'])

  at = room()
  await check('links between names that differ by case', () => {
    fs.writeFileSync(at('File'), 'bytes')
    fs.symlinkSync('File', at('file'))
    fs.linkSync(at('File'), at('FILE'))
    return [names(at('.')), fs.readlinkSync(at('file')), path.basename(fs.realpathSync(at('file'))), read(at('FILE')), read(at('file'))]
  }, [['FILE', 'File', 'file'], 'File', 'File', 'bytes', 'bytes'])

  at = room()
  const accents = ['\u00c9t\u00e9', '\u00e9t\u00e9', 'e\u0301te\u0301', 'README', 'ReadMe', 'readme', 'aux.c', 'AUX.C']
  await check('accents whole and in parts, three cases of one name, names of devices', () => { for (const name of accents) fs.writeFileSync(at(name), name); return names(at('.')).map((name) => [name, read(at(name))]) }, [...accents].sort().map((name) => [name, name]))

  at = room()
  await check('a name of 256 bytes is too long, 255 are not', () => [codeOf(() => fs.writeFileSync(at('n'.repeat(256)), '')), codeOf(() => fs.statSync(at('n'.repeat(256)))), codeOf(() => fs.mkdirSync(at('\u00e9'.repeat(128)))), codeOf(() => fs.writeFileSync(at('n'.repeat(255)), ''))], ['ENAMETOOLONG', 'ENAMETOOLONG', 'ENAMETOOLONG', 'done'])

  at = room()
  await check('200 names in two cases, written at once', async () => {
    await Promise.all(Array.from({ length: 200 }, async (_, i) => { await fs.promises.writeFile(at(`${i % 2 ? 'n' : 'N'}${i >> 1}`), String(i)) }))
    return names(at('.')).filter((name) => read(at(name)) === String(Number(name.slice(1)) * 2 + (name[0] === 'n' ? 1 : 0))).length
  }, 200)

  at = room()
  await check('another process renames a to A, and this one knows it at once', () => {
    fs.writeFileSync(at('a'), '1')
    fs.existsSync(at('a'))
    const { status } = require('node:child_process').spawnSync(process.execPath, ['-e', 'require("fs").renameSync(process.argv[1], process.argv[2])', at('a'), at('A')])
    return [status, fs.existsSync(at('a')), fs.existsSync(at('A'))]
  }, [0, false, true])

  at = room()
  await check('a watcher hears A and a', async () => {
    const heard = new Set()
    const watcher = fs.watch(at('.'), (_, name) => { heard.add(name) })
    await new Promise((resolve) => setTimeout(resolve, 200))
    fs.writeFileSync(at('A'), '1')
    fs.writeFileSync(at('a'), '2')
    for (let left = 40; left > 0 && heard.size < 2; left--) await new Promise((resolve) => setTimeout(resolve, 50))
    watcher.close()
    return [...heard].sort()
  }, ['A', 'a'])

  // npm on Windows writes `x`, `x.cmd` and `x.ps1` for a command, and the site ships what it ships from Linux.
  await check('.bin holds the command alone, a script of Node\'s', () => { const bin = path.join(process.cwd(), 'node_modules/.bin'); return [names(bin), /^#!.*\bnode\b/.test(read(path.join(bin, 'names-check')))] }, [['names-check'], true])

  for (const [name, text] of [['A', 'upper'], ['a', 'lower']]) { fs.mkdirSync(path.join(kept, 'files'), { recursive: true }); fs.writeFileSync(path.join(kept, 'files', name), text) }
  for (const name of ['Dir', 'dir']) { fs.mkdirSync(path.join(kept, name)); fs.writeFileSync(path.join(kept, name, `in-${name}`), '') }
  fs.writeFileSync(path.join(kept, 'whole'), '')

  const started = performance.now()
  at = room()
  for (let i = 0; i < 1000; i++) fs.writeFileSync(at(`f${i}.js`), 'module.exports = 1')
  const written = performance.now()
  for (let i = 0; i < 1000; i++) require(at(`f${i}.js`))
  say(`TIME 1000 files written in ${Math.round(written - started)} ms, required in ${Math.round(performance.now() - written)} ms`)
  if (!second) say('NOTE open the site again: the next visit is checked too')
  say(failed === 0 ? 'ALL PASS' : `${failed} FAILED`)
}

main().catch((error) => { say(`FAIL the check itself: ${error.stack}`) }).finally(() => {
  if (process.env.ONCE) { process.exitCode = lines.at(-1) === 'ALL PASS' ? 0 : 1; return }
  require('node:http').createServer((_, answer) => { answer.end(`<!doctype html><title>${lines.at(-1).replace(/<.*/, '')}</title><pre>${lines.join('\n').replace(/</g, '&lt;')}</pre>`) }).listen(Number(process.env.PORT ?? 3105))
})
