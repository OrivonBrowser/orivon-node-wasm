import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { hostFindings } from '../lib/host.js'

const project = (t, installed) => {
  const dir = mkdtempSync(join(tmpdir(), 'nw-host-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const [where, version] of Object.entries(installed)) {
    mkdirSync(join(dir, 'node_modules', where), { recursive: true })
    writeFileSync(join(dir, 'node_modules', where, 'package.json'), JSON.stringify({ version }))
  }
  return dir
}

test('an orivon-sdk whose host has no way to start a program is said, with what to do', (t) => {
  const [finding, ...more] = hostFindings(project(t, { 'orivon-shim': '0.14.1' }))
  assert.equal(more.length, 0)
  assert.equal(finding.level, 'problem')
  assert.match(finding.what, /brings orivon-shim 0\.14\.1.*needs 0\.16\.3 or later.*"overrides"/)
})

test('the host of an orivon-sdk before 0.11.0 is too old', (t) => {
  assert.equal(hostFindings(project(t, { 'orivon-shim': '0.16.2' })).length, 1)
})

test('a host new enough, or none installed with the project, is nothing to say', (t) => {
  assert.deepEqual(hostFindings(project(t, { 'orivon-shim': '0.16.3' })), [])
  assert.deepEqual(hostFindings(project(t, { 'orivon-shim': '1.0.0' })), [])
  assert.deepEqual(hostFindings(project(t, {})), [])
})

test('the copy under orivon-sdk itself is the one it loads', (t) => {
  assert.equal(hostFindings(project(t, { 'orivon-shim': '0.16.3', 'orivon-sdk/node_modules/orivon-shim': '0.12.0' })).length, 1)
})
