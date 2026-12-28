// A project whose node_modules pnpm laid: what it ships is laid as npm does it, each package finds what it found before, and starts from its command.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import { collect } from '../lib/files.js'
import { manifestOf } from '../lib/packages.js'

test('packages linked from a store are laid as npm lays them', { skip: process.platform === 'win32' }, (t) => {
  const work = mkdtempSync(join(tmpdir(), 'orivon-linked-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const dir = join(work, 'project')
  const put = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), typeof text === 'string' ? text : JSON.stringify(text)) }
  const link = (path, to) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); symlinkSync(relative(dirname(join(dir, path)), join(dir, to)), join(dir, path)) }
  const store = (name, version, needs = {}, more = {}) => {
    const beside = `node_modules/.pnpm/${name.replace('/', '+')}@${version}/node_modules`
    put(`${beside}/${name}/package.json`, { name, version, main: 'index.js', ...more })
    put(`${beside}/${name}/index.js`, `module.exports = ['${name}', '${version}'${Object.keys(needs).map((need) => `, require('${need}')`).join('')}]\n`)
    for (const [need, at] of Object.entries(needs)) link(`${beside}/${need}`, `node_modules/.pnpm/${need.replace('/', '+')}@${at}/node_modules/${need}`)
  }
  put('package.json', { name: 'top', version: '1.0.0', dependencies: { tool: '1.0.0', deep: '2.0.0' } })
  put('index.js', "console.log(JSON.stringify([require('tool'), require('deep')]))\n")
  store('deep', '1.0.0'); store('deep', '2.0.0'); store('@some/part', '1.0.0', { deep: '1.0.0' }); store('left-out', '1.0.0'); store('for-arm', '1.0.0', {}, { cpu: ['arm64'] })
  store('tool', '1.0.0', { '@some/part': '1.0.0', deep: '1.0.0', 'for-arm': '1.0.0' }, { bin: { tool: './cli.js' } })
  put('node_modules/.pnpm/tool@1.0.0/node_modules/tool/index.js', "module.exports = ['tool', require('@some/part'), require('deep'), require('left-out')]\n")
  put('node_modules/.pnpm/tool@1.0.0/node_modules/tool/cli.js', "#!/usr/bin/env node\nconsole.log('cli', JSON.stringify(require('./index.js')))\n")
  link('node_modules/.pnpm/node_modules/left-out', 'node_modules/.pnpm/left-out@1.0.0/node_modules/left-out')
  link('node_modules/tool', 'node_modules/.pnpm/tool@1.0.0/node_modules/tool'); link('node_modules/deep', 'node_modules/.pnpm/deep@2.0.0/node_modules/deep'); link('node_modules/member', 'member')
  // A package of the workspace, with needs of its own.
  put('member/package.json', { name: 'member', version: '1.0.0', main: 'index.js' }); put('member/index.js', "console.log(JSON.stringify([require('deep'), require('tool')[0]]))\n")
  link('member/node_modules/deep', 'node_modules/.pnpm/deep@1.0.0/node_modules/deep'); link('member/node_modules/tool', 'node_modules/.pnpm/tool@1.0.0/node_modules/tool')
  put('member/node_modules/.bin/tool', '#!/bin/sh\nexec node /a/path/of/this/computer "$@"\n')

  const { files, links, machine, packages } = collect(dir, manifestOf(dir))
  const to = join(work, 'site')
  const read = (path) => execFileSync(process.execPath, [join(to, path)], { encoding: 'utf8' }).trim()
  const paths = files.map((file) => file.path)
  assert.equal(new Set(paths).size, paths.length)
  assert.ok(!paths.some((path) => path.includes('.pnpm/')), 'the store itself does not ship')
  for (const { path, absolute, bytes } of files) {
    mkdirSync(dirname(join(to, path)), { recursive: true })
    if (bytes === undefined) execFileSync('cp', [absolute, join(to, path)])
    else writeFileSync(join(to, path), String(bytes).replace('#!/usr/bin/node', '#!/usr/bin/env node'))
  }
  // A package of the workspace is the folder it is, under its other name.
  assert.deepEqual(links, [{ path: 'node_modules/member', target: 'member' }])
  for (const { path, target } of links) symlinkSync(join(to, target), join(to, path))
  assert.equal(read('index.js'), '[["tool",["@some/part","1.0.0",["deep","1.0.0"]],["deep","1.0.0"],["left-out","1.0.0"]],["deep","2.0.0"]]')
  for (const path of ['member/index.js', 'node_modules/member/index.js']) assert.equal(read(path), '[["deep","1.0.0"],"tool"]', path)
  for (const path of ['node_modules/.bin/tool', 'member/node_modules/.bin/tool']) assert.match(read(path), /^cli \["tool",/, path)
  assert.deepEqual([...machine.keys()], ['for-arm'])
  assert.equal(packages.get('node_modules/deep').version, '2.0.0')
})

test('a project over the size of a site ships without what no program reads', async () => {
  const { slim } = await import('../lib/slim.js')
  const file = (path, size) => ({ path, bytes: Buffer.alloc(size) })
  const files = [file('index.js', 10), file('index.js.map', 10), file('node_modules/a/history.js', 10), file('node_modules/a/index.js.map', 30), file('node_modules/a/LICENSE', 5), file('node_modules/a/README.md', 5), file('node_modules/a/index.d.ts', 20)]
  const names = (room) => slim(files, room).files.map(({ path }) => path)
  assert.equal(slim(files, 90).findings.length, 0)
  assert.deepEqual(names(60), files.map(({ path }) => path).filter((path) => path !== 'node_modules/a/index.js.map'))
  assert.deepEqual(names(40), ['index.js', 'index.js.map', 'node_modules/a/history.js', 'node_modules/a/LICENSE'])
  assert.deepEqual(slim(files, 20).findings.map(({ level }) => level), ['hint', 'warning'])
})
