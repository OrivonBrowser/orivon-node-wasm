// The list of what node.wasm holds (packaging/licences.json) against what a build holds. The fixtures show that each kind of
// difference is found; with NW_RELEASE (an out/Release) the real build is checked too, and SRC and KIT must be set.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { check, componentOf, cratesInAmaro, readList, renderSource, sourcePath } from '../scripts/notices.mjs'

const list = () => ({
  components: [
    { name: 'V8', files: ['deps/v8/src/', 'deps/v8/third_party/v8/'], texts: ['src:deps/v8/LICENSE'], version: { is: '1.2', from: { file: 'v.h', patterns: ['MAJOR (\\d+)', 'MINOR (\\d+)'] } } },
    { name: 'ada', files: ['deps/ada/'], texts: ['src:deps/ada/LICENSE'] }
  ],
  kit: { version: 'kit 1', libraries: [{ name: 'libc', libs: ['c', 'm'], texts: [] }] },
  rust: { std: { rustc: '1.0', crates: ['std'], texts: [] } },
  amaro: { 'swc-1.0.0': { texts: [] } },
  npm: { allowed: ['MIT', 'ISC'], override: {} }
})
const build = () => ({
  compiled: ['deps/v8/src/a.cc', 'deps/ada/ada.cpp'],
  js: [],
  libs: ['m', 'libnode_crates.a'],
  crates: ['node_crates', 'std', 'icu'],
  vendor: new Map([['icu', []]]),
  amaro: ['swc-1.0.0'],
  npm: [{ name: 'a', version: '1.0.0', licence: 'MIT OR ISC' }],
  kitVersion: 'kit 1',
  rustc: '1.0'
})
const files = { 'src:v.h': 'MAJOR 1\nMINOR 2\n', 'src:deps/v8/LICENSE': 'BSD', 'src:deps/ada/LICENSE': 'MIT' }
const problemsAfter = (change, extra = {}) => {
  const found = build()
  const entries = list()
  change(found, entries)
  return check(found, entries, (name) => ({ ...files, ...extra })[name])
}

test('a build the list covers has nothing to say', () => {
  assert.deepEqual(problemsAfter(() => {}), [])
})

test('a library the list lacks is found', () => {
  assert.match(problemsAfter((found) => found.compiled.push('deps/newlib/x.c'))[0], /no entry .*deps\/newlib\/x\.c/)
  assert.match(problemsAfter((found) => found.compiled.push('deps/v8/third_party/newlib/x.h'))[0], /deps\/v8\/third_party\/newlib/)
  assert.match(problemsAfter((found) => found.libs.push('z'))[0], /linked with z/)
  assert.match(problemsAfter((found) => found.crates.push('tokio'))[0], /crate tokio/)
  assert.match(problemsAfter((found) => found.amaro.push('new-2.0.0'))[0], /new-2\.0\.0/)
  assert.match(problemsAfter((found) => { found.npm[0].licence = 'GPL-2.0-only' })[0], /GPL-2\.0-only/)
})

test('a folder of another\'s code inside a covered one needs its own entry', () => {
  const entries = [{ files: ['deps/LIEF/'] }, { files: ['deps/LIEF/third-party/spdlog/'] }]
  assert.equal(componentOf('deps/LIEF/third-party/new/a.h', entries), undefined)
  assert.equal(componentOf('deps/LIEF/third-party/spdlog/bundled/a.h', entries), undefined)
  assert.equal(componentOf('deps/LIEF/third-party/spdlog/a.h', entries), entries[1])
  assert.equal(componentOf('deps/LIEF/src/a.cpp', entries), entries[0])
})

test('the list cannot stay behind the sources', () => {
  assert.match(problemsAfter(() => {}, { 'src:v.h': 'MAJOR 1\nMINOR 3\n' })[0], /V8 is 1\.3 in the sources and the list says 1\.2/)
  assert.match(problemsAfter((found) => found.compiled.pop())[0], /ada is in the list and the build holds no file/)
  assert.match(problemsAfter((found) => { found.amaro = [] })[0], /no longer names it/)
  assert.match(problemsAfter((found) => { found.kitVersion = 'kit 2' })[0], /kit 2/)
  assert.match(problemsAfter((found) => { found.rustc = '1.1' })[0], /rustc is 1\.1/)
  assert.match(problemsAfter(() => {}, { 'src:deps/ada/LICENSE': undefined })[0], /text src:deps\/ada\/LICENSE is not there/)
})

test('a file under the GPL alone is found', () => {
  assert.match(problemsAfter(() => {}, { 'src:deps/ada/ada.cpp': '// SPDX-License-Identifier: GPL-2.0-only\n' })[0], /speaks of the GPL/)
  assert.deepEqual(problemsAfter(() => {}, { 'src:deps/ada/ada.cpp': '// SPDX-License-Identifier: Apache-2.0 OR GPL-2.0-or-later\n' }), [])
  assert.deepEqual(problemsAfter(() => {}, { 'src:deps/ada/ada.cpp': '// under the GNU Affero General Public License\n' }), [])
})

test('paths and crates are read from what a build writes', () => {
  assert.equal(sourcePath('../../deps/ada/ada.cpp', '/b'), 'deps/ada/ada.cpp')
  assert.equal(sourcePath('/b/deps/ada/ada.h', '/b'), 'deps/ada/ada.h')
  assert.equal(sourcePath('gen/x.h', '/b'), undefined)
  assert.equal(sourcePath('/usr/include/x.h', '/b'), undefined)
  const wasm = Buffer.from(`${'x'.repeat(9000)}/cargo/registry/src/index.crates.io-1949cf8c6b5b557f/bytes-1.12.1/src/lib.rs`).toString('base64')
  assert.deepEqual(cratesInAmaro(`const wasm = "${wasm}"`), ['bytes-1.12.1'])
})

test('the offer of the source names the build and nothing of the machine that made it', () => {
  const text = renderSource({
    programSha256: 'abc', repository: 'https://host.example/repo/', commit: 'c0ffee',
    deps: { sources: { node: { url: 'https://host.example/node.tar.gz', sha256: 'def' }, host: { url: 'https://host.example/shim.tgz' } } },
    kit: { source: 'https://host.example/kit', sourceCommit: '1', wasixLibc: 'v1', wasixLibcCommit: '2' },
    list: readList()
  })
  assert.match(text, /https:\/\/host\.example\/repo\/tree\/c0ffee/)
  assert.match(text, /swc_ts_fast_strip/)
  assert.match(text, /wasix-org\/rust\/archive\/[0-9a-f]{40}\.tar\.gz \(tag v/)
  assert.match(text, /scripts\/ship\.mjs/)
  assert.doesNotMatch(text, /\/home\/|\/tmp\//)
})

test('the build agrees with the list', { skip: !process.env.NW_RELEASE && 'set NW_RELEASE (and SRC, KIT) to a build of node' }, () => {
  const script = join(dirname(fileURLToPath(import.meta.url)), '../scripts/notices.mjs')
  const builtAt = process.env.NW_BUILT_AT
  execFileSync(process.execPath, [script, '--check', '--release', process.env.NW_RELEASE, ...(builtAt ? ['--built-at', builtAt] : [])], { stdio: 'inherit' })
})
