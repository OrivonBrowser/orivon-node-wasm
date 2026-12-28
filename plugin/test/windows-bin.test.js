// A node_modules npm laid on Windows gives the site it gives on Linux. `fixtures/windows-bin/bin.json` holds what npm's own
// cmd-shim wrote for four commands.
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, it } from 'node:test'
import { commandOf } from '../lib/bin.js'
import { collect } from '../lib/files.js'
import { packFiles } from '../lib/pack.js'
import { findStart } from '../lib/start.js'

const { files, commands, bin } = JSON.parse(readFileSync(new URL('fixtures/windows-bin/bin.json', import.meta.url), 'utf8'))
const made = []
after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

const manifest = { name: 'site', scripts: { start: 'tool --port 1' } }

function project (windows) {
  const dir = mkdtempSync(join(tmpdir(), 'orivon-node-bin-'))
  made.push(dir)
  const put = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text) }
  put('package.json', JSON.stringify(manifest))
  for (const [path, text] of Object.entries(files)) put(path, text)
  // A script of the project's own that is called as Windows' are.
  put('tools/tool', 'x')
  put('tools/tool.cmd', 'x')
  mkdirSync(join(dir, 'node_modules/.bin'))
  if (windows) for (const [name, text] of Object.entries(bin)) put(`node_modules/.bin/${name}`, text)
  else {
    for (const [name, target] of Object.entries(commands)) {
      // npm gives a command the execute bit where the system has one.
      chmodSync(join(dir, 'node_modules', target), 0o775)
      symlinkSync(`../${target}`, join(dir, 'node_modules/.bin', name))
    }
  }
  return dir
}

const shipped = (dir) => collect(dir, manifest).files.map(({ path, absolute, bytes, target }) => ({ path, text: String(bytes ?? readFileSync(absolute)), target }))

it('the files, their text and what each command runs are the same', () => {
  const linux = shipped(project(false))
  assert.deepEqual(shipped(project(true)), linux)
  assert.deepEqual(linux.filter(({ path }) => path.startsWith('node_modules/.bin/')).map(({ path }) => path.slice(18)), Object.keys(commands).sort())
  assert.ok(linux.some(({ path }) => path === 'tools/tool.cmd'))
})

it('the packs hold the same bytes, and the same modes but for a command that says nothing of itself', () => {
  const [linux, windows] = [false, true].map((each) => packFiles(collect(project(each), manifest).files).packs)
  const list = (packs) => packs.flatMap(({ files }) => files).filter(({ path }) => path !== 'node_modules/bare/start')
  assert.deepEqual(list(windows), list(linux))
  assert.deepEqual(windows.map(({ bytes }) => bytes), linux.map(({ bytes }) => bytes))
})

it('the start is the same, without npm', () => {
  const [linux, windows] = [false, true].map((each) => findStart(project(each), manifest))
  assert.deepEqual(windows, linux)
  assert.equal(windows.args[0], '/orivon/app/node_modules/.bin/tool')
})

it('a script that is no command of Windows, one that leads nowhere and one with Windows line ends', () => {
  const dir = project(true)
  const at = (name, text) => { writeFileSync(join(dir, 'node_modules/.bin', name), text); return join(dir, 'node_modules/.bin', name) }
  assert.equal(commandOf(at('own', '#!/bin/sh\nexec node "$basedir/../tool/cli.js" "$@"\n')), undefined)
  assert.equal(commandOf(at('crlf', bin.tool.replace(/\n/g, '\r\n'))), '../tool/cli.js')
  at('gone', bin.tool.replaceAll('tool/cli.js', 'gone/cli.js'))
  const paths = shipped(dir).map(({ path }) => path)
  assert.ok(paths.includes('node_modules/.bin/own') && paths.includes('node_modules/.bin/crlf') && !paths.includes('node_modules/.bin/gone'))
})
