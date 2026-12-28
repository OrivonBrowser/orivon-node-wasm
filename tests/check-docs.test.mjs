import assert from 'node:assert'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'check-docs.mjs')
const check = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 30_000 })

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'check-docs-'))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  return root
}

const good = {
  'patches/v8/0001-a.patch': '',
  'docs/patches.md': '# Patches\n\n| `0001` | `v8` | x |\n',
  'README.md': '# A\n\n[patches](docs/patches.md#patches), `0001`, `docs/patches.md`\n',
}

test('the pages of this repository are true', () => {
  const run = check()
  assert.strictEqual(run.status, 0, run.stdout + run.stderr)
})

test('a tree whose pages are true passes', (t) => {
  const root = tree(good)
  t.after(() => rmSync(root, { recursive: true }))
  assert.strictEqual(check(root).status, 0, check(root).stdout)
})

test('each untruth is named', (t) => {
  const root = tree({
    ...good,
    'patches/node/0002-b.patch': '',
    'README.md': '[gone](docs/gone.md) [anchor](docs/patches.md#none) `0999` `scripts/gone.sh`\n',
  })
  t.after(() => rmSync(root, { recursive: true }))
  const run = check(root)
  assert.strictEqual(run.status, 1)
  for (const said of ['docs/gone.md leads nowhere', 'no heading #none', 'no patch 0999', 'no scripts/gone.sh', '0 rows for patch 0002']) assert.ok(run.stdout.includes(said), `${said}\n${run.stdout}`)
})
