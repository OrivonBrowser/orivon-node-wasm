// scripts/check-pack.mjs: a packed plugin that is in order, and one of each thing it has to find.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { findings } from '../scripts/check-pack.mjs'

const wasm = '\0asm program'
const LONG = 'return builtins_wasm_generated_code_table_of_the_current_isolate(index);'
const base = {
  'package.json': JSON.stringify({ license: 'MIT AND AGPL-3.0-or-later', repository: { type: 'git', url: 'git+https://github.com/OrivonBrowser/orivon-node-wasm.git' } }),
  'LICENSE.md': 'MIT, and program/ under the GNU Affero General Public License',
  'index.js': '// ours',
  'program/node.wasm': wasm,
  'program/THIRD-PARTY-NOTICES': 'by someone@somewhere.org',
  'program/SOURCE.txt': createHash('sha256').update(wasm).digest('hex'),
  'program/COPYING.AGPL-3.0': 'GNU Affero General Public License'
}
const look = (change) => {
  const files = { ...base }
  change(files)
  const dir = mkdtempSync(join(tmpdir(), 'orivon-node-pack-'))
  try {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true })
      writeFileSync(join(dir, name), text)
    }
    return findings(dir, Object.keys(files), new Set([LONG]))
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

test('a package in order has nothing to say', () => assert.deepEqual(look(() => {}), []))

test('each fault is found', () => {
  const one = (change, pattern) => assert.match(look(change).join('\n'), pattern)
  one((f) => { f['index.js'] = `  ${LONG}` }, /holds a line of patches\/v8/)
  one((f) => { f['runtime/a.js'] = '// GNU Affero General Public License' }, /speaks as one under the AGPL/)
  one((f) => { f['runtime/a.wasm'] = 'x' }, /outside program/)
  one((f) => { f['package.json'] = JSON.stringify({ license: 'MIT' }) }, /license is "MIT"/)
  one((f) => { f['package.json'] = f['package.json'].replace('OrivonBrowser', 'orivonbrowser') }, /repository is ".*orivonbrowser/)
  one((f) => { delete f['LICENSE.md'] }, /LICENSE\.md: not packed/)
  one((f) => { delete f['program/SOURCE.txt'] }, /SOURCE\.txt: not packed/)
  one((f) => { f['program/SOURCE.txt'] = 'other' }, /another node\.wasm/)
  one((f) => { f['program/node.wasm'] = `${wasm} /home/somebody/tree/a.c`; f['program/SOURCE.txt'] = createHash('sha256').update(f['program/node.wasm']).digest('hex') }, /node\.wasm: names "\/home\/somebody\//)
  one((f) => { f['index.js'] = '// ask me@mail.org' }, /address me@mail\.org/)
})
