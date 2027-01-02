// The engine `tab` tells a program that ends badly from a page that dies: node --test tests/tab-engine.test.mjs, with the environment of scripts/env.sh and `tests/engine.sh wasm d8` run before.
import assert from 'node:assert'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { answer, ask, pack, unpack } from './tab-engine/wire.mjs'

const SERVE = fileURLToPath(new URL('./tab-engine/serve.mjs', import.meta.url))
const disk = process.env.NW_DISK ?? join(process.env.W ?? process.env.NW_ROOT ?? '/nowhere', 'root')
const there = (() => { try { readlinkSync('/proc/self'); return readFileSync(join(disk, 'usr/bin/d8')).length > 0 } catch { return false } })()
const skip = there ? false : 'no d8 on the disk of the tests'
const folder = mkdtempSync(join(tmpdir(), 'nw-tab-test-'))
after(() => { rmSync(folder, { recursive: true, force: true }) })

test('what crosses: bytes, objects that stay, streams, failures, an abort', async () => {
  let page
  const seen = []
  const file = { size: 3, closed: new Promise(() => {}), read: async (at) => new Uint8Array([at, 2, 3]), close: async () => { seen.push('closed') } }
  const fs = { open: async () => file, fail: async () => { throw Object.assign(new Error('no'), { code: 'notFound', platformCode: 'ENOENT' }) }, slow: ({ signal }) => new Promise((resolve) => { signal.onabort = () => { resolve('aborted') } }), lines: async () => ({ id: 1, readable: new ReadableStream({ start (c) { c.enqueue({ data: new Uint8Array([7]) }); c.close() } }) }) }
  const server = answer((bytes) => { queueMicrotask(() => page.take(bytes)) }, { fs })
  page = ask((bytes) => { queueMicrotask(() => server.take(bytes)) })
  const far = page.root('fs', Object.keys(fs))
  const opened = await far.open('a')
  assert.equal(opened.size, 3)
  assert.deepEqual(await opened.read(9), new Uint8Array([9, 2, 3]))
  await assert.rejects(far.fail(), { code: 'notFound', platformCode: 'ENOENT', message: 'no' })
  const stop = new AbortController()
  const slow = far.slow({ signal: stop.signal })
  stop.abort()
  assert.equal(await slow, 'aborted')
  const parts = []
  for await (const part of (await far.lines()).readable) parts.push(part)
  assert.deepEqual(parts, [{ data: new Uint8Array([7]) }])
  server.end()
  assert.deepEqual(seen, ['closed'], 'a program that ends leaves no file open')
  assert.deepEqual(unpack(pack({ a: [new Uint8Array(0), new Uint8Array([1])] })), { a: [new Uint8Array(0), new Uint8Array([1])] })
})

/** The engine as run.py holds it, over d8. */
async function engine (more = {}) {
  mkdirSync(folder, { recursive: true })
  assert.equal(spawnSync(process.execPath, [SERVE, 'build', folder], { stdio: 'inherit' }).status, 0)
  const child = spawn(process.execPath, [SERVE, 'serve', folder, disk, join(disk, 'usr/bin/d8'), '/usr/bin/d8'], { stdio: ['pipe', 'pipe', 'pipe', 'pipe'], detached: true, env: { ...process.env, ...more } })
  let out = '', err = '', said = '', heard = () => {}
  child.stdout.on('data', (data) => { out += data }); child.stderr.on('data', (data) => { err += data })
  child.stdio[3].on('data', (data) => { said += data; heard() })
  const line = async () => { while (!said.includes('\n')) await new Promise((resolve) => { heard = resolve }); const [first] = said.split('\n'); said = said.slice(first.length + 1); return first }
  assert.equal(await line(), 'ready')
  return {
    child,
    run: async (...args) => { out = err = ''; child.stdin.write(`${JSON.stringify({ args, env: [], cwd: '/' })}\n`); const status = await line(); await new Promise((resolve) => { setTimeout(resolve, 50) }); return { status, out, err } },
    end: () => { try { process.kill(-child.pid, 'SIGKILL') } catch {} }
  }
}

test('a program that throws or crashes ends, and the page goes on; a page that dies says so', { skip, timeout: 120000 }, async (t) => {
  const it = await engine()
  t.after(it.end)
  assert.deepEqual(await it.run('-e', 'print(6 * 7)'), { status: '0', out: '42\n', err: '' })
  assert.equal((await it.run('-e', 'throw new Error("x")')).status, '1')
  const crashed = await it.run('--allow-natives-syntax', '-e', '%SystemBreak()')
  assert.notEqual(crashed.status, '0')
  assert.notEqual(crashed.status, 'gone')
  assert.equal((await it.run('-e', 'print(1)')).out, '1\n')
  const going = it.run('-e', 'while (true);')
  await new Promise((resolve) => { setTimeout(resolve, 1500) })
  // The renderer of this engine's own browser, in its process group.
  const group = String(it.child.pid)
  for (const pid of readdirSync('/proc').filter((name) => /^\d+$/.test(name))) {
    try {
      const [, , pgrp] = readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ')
      if (pgrp === group && readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=renderer')) process.kill(Number(pid), 'SIGKILL')
    } catch {}
  }
  const gone = await going
  assert.equal(gone.status, 'gone')
  assert.match(gone.err, /the page is gone: its renderer ended: \w+ \d+/)
  console.log(gone.err.trim())
})

test('NW_TAB_SANDBOX=1: the page has the limit of a visitor, and a browser that has no sandbox is refused', { skip: skip || (process.platform === 'linux' ? false : 'Linux alone says what a renderer may map'), timeout: 120000 }, async (t) => {
  const it = await engine({ NW_TAB_SANDBOX: '1' })
  t.after(it.end)
  assert.deepEqual(await it.run('-e', 'print(6 * 7)'), { status: '0', out: '42\n', err: '' })
  const group = String(it.child.pid), renderers = readdirSync('/proc').filter((name) => /^\d+$/.test(name)).filter((pid) => {
    try { return readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ')[2] === group && readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('--type=renderer') } catch { return false }
  })
  assert.notEqual(renderers.length, 0)
  for (const pid of renderers) { assert.match(readFileSync(`/proc/${pid}/limits`, 'utf8'), /^Max data size +\d+/m); assert.match(readFileSync(`/proc/${pid}/status`, 'utf8'), /^Seccomp:\s+2$/m) }
  const without = spawnSync(process.execPath, [SERVE, 'run', disk, join(disk, 'usr/bin/d8'), '/usr/bin/d8', '-e', 'print(1)'], { encoding: 'utf8', env: { ...process.env, NW_TAB_SANDBOX: '1', NW_TAB_FLAGS: '--no-sandbox' } })
  assert.notEqual(without.status, 0)
  assert.match(without.stderr, /NW_TAB_SANDBOX=1, and no sandbox/)
})
