import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { after, describe, it } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { mended, optionsFor } from '../addons/known.js'
import { missing, rebuild, withSource } from '../addons/rebuild.js'
import { filesOfRust } from '../addons/rust/cargo.js'
import { toolsFor, versionsOf } from '../addons/tools.js'
import { telling, whyNot } from '../addons/why.js'
import { buildSite, bytesOf } from '../index.js'
import { compat } from '../lib/compat.js'
import { clearLeft, CODE, codeFiles, isCode, readCode } from '../runtime/code.js'
import { FIRST } from '../runtime/view.js'
import { amount, declares, ended, saysNoRoom, saysRefused } from '../runtime/words.js'
import { pagesOf, withLessMemory } from '../lib/memory.js'
import { collect, commandShim, runsHere } from '../lib/files.js'
import { firstPieces } from '../lib/icu.js'
import { ignorer, literally } from '../lib/ignore.js'
import { askedBy, capabilities, needs, scan, servesBy } from '../lib/network.js'
import { packFiles, parts, sha256 } from '../lib/pack.js'
import { findProgram, MOST_ASSET_BYTES, PAPERS, PROGRAM_ENV } from '../lib/program.js'
import { slim } from '../lib/slim.js'
import { commandLine, findStart, linesOf, NPM, portsOf, unshipped } from '../lib/start.js'
import { withLocks } from '../lib/lock.js'
import { buildFor, withWasm } from '../lib/wasm.js'
import { install, RECORD } from '../runtime/install.js'

const made = []
function folder (files) {
  const dir = mkdtempSync(join(tmpdir(), 'orivon-node-unit-'))
  made.push(dir)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), typeof text === 'string' ? text : JSON.stringify(text))
  }
  return dir
}
after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

describe('the start', () => {
  const dir = folder({ 'server.js': '', 'bin/run.js': '', 'lib/index.js': '' })
  const args = (packageJson) => findStart(dir, packageJson).args
  it('takes orivon.start, then scripts.start, then main, then server.js, then scripts.dev', () => {
    assert.deepEqual(args({ orivon: { start: 'bin/run.js --x 1' }, scripts: { start: 'node server.js' } }), ['/orivon/app/bin/run.js', '--x', '1'])
    assert.deepEqual(args({ scripts: { start: 'NODE_ENV=production node --no-warnings bin/run "a b"' } }), ['--no-warnings', '/orivon/app/bin/run.js', 'a b'])
    assert.deepEqual(args({ main: 'lib', scripts: { dev: 'vite' } }), ['/orivon/app/lib/index.js'])
    assert.deepEqual(args({}), ['/orivon/app/server.js'])
    assert.deepEqual(findStart(folder({}), { main: 'index.js', scripts: { dev: 'vite' } }).args, [NPM, 'run', 'dev'])
  })
  it('gives npm what is more than one node command, and a line of orivon.start to the shell', () => {
    for (const start of ['tsc && node dist/x.js', 'next start', 'node $FILE', 'node *.js']) assert.deepEqual(args({ scripts: { start } }), [NPM, 'start'])
    assert.deepEqual(args({ scripts: { prestart: 'echo', start: 'node server.js' } }), [NPM, 'start'])
    assert.deepEqual(args({ orivon: { start: 'npm run dev' } }), [NPM, 'run', 'dev'])
    assert.deepEqual(args({ orivon: { start: 'vite --port 5000' } }), [NPM, 'exec', '-c', 'vite --port 5000'])
    assert.equal(findStart(dir, { version: '1.2.3', scripts: { start: 'A=1 node server' } }).env.npm_package_version, '1.2.3')
    assert.equal(commandLine('A=1'), undefined)
  })
  it('starts a command of node_modules/.bin without npm, as npm starts it', () => {
    const node = '#!/usr/bin/env node\n'
    const at = folder({ 'node_modules/.bin/vite': node, 'node_modules/.bin/next': node, 'node_modules/.bin/serve': node, 'node_modules/.bin/shell': '#!/bin/sh\n', 'node_modules/.bin/machine': '\x7fELF' })
    const start = (packageJson, option) => findStart(at, packageJson, option)
    const bin = '/orivon/app/node_modules/.bin/'
    assert.deepEqual(start({ scripts: { start: 'NODE_ENV=production next start -p 4000' } }).args, [`${bin}next`, 'start', '-p', '4000'])
    assert.equal(start({ scripts: { start: 'NODE_ENV=production next start' } }).env.NODE_ENV, 'production')
    assert.deepEqual(start({ scripts: { dev: 'vite' } }).args, [`${bin}vite`])
    assert.deepEqual(start({ scripts: { dev: 'vite' } }, 'A=1 npm run dev -- --host').args, [`${bin}vite`, '--host'])
    const { env } = start({ name: 'x', version: '1.2.3', scripts: { dev: 'vite' } }, 'A=1 npm run dev')
    assert.deepEqual([env.A, env.npm_lifecycle_event, env.npm_lifecycle_script, env.npm_package_name, env.INIT_CWD, env.PATH], ['1', 'dev', 'vite', 'x', '/orivon/app', '/orivon/app/node_modules/.bin:/usr/bin:/bin'])
    assert.deepEqual(start({}, 'npx next build --webpack').args, [`${bin}next`, 'build', '--webpack'])
    assert.deepEqual(start({}, 'vite --port 5000').args, [`${bin}vite`, '--port', '5000'])
    // What npm alone knows how to do stays npm's.
    assert.deepEqual(start({ scripts: { start: 'vite', prestart: 'echo' } }).args, [NPM, 'start'])
    for (const line of ['shell', 'machine', 'none', 'vite && vite', 'vite $PORT']) assert.deepEqual(start({ scripts: { start: line } }).args, [NPM, 'start'])
    assert.deepEqual(start({ scripts: { dev: 'vite' } }, 'npm run dev --silent').args, [NPM, 'run', 'dev', '--silent'])
    assert.deepEqual(start({ scripts: { dev: 'vite' } }, 'npm run none').args, [NPM, 'run', 'none'])
    writeFileSync(join(at, '.npmrc'), 'node-options=--max-old-space-size=100\n')
    assert.deepEqual(start({ scripts: { start: 'vite' } }).args, [NPM, 'start'])
  })
  it('reads the ports of such a command too', () => {
    const at = folder(Object.fromEntries(['vite', 'next', 'serve'].map((name) => [`node_modules/.bin/${name}`, '#!/usr/bin/env node\n'])))
    const ports = (packageJson, option) => portsOf(linesOf(findStart(at, packageJson, option), packageJson))
    assert.deepEqual(ports({ scripts: { dev: 'vite' } }), [5173])
    assert.deepEqual(ports({ scripts: { start: 'next start -p 4100' } }), [4100])
    assert.deepEqual(ports({ scripts: { start: 'serve' } }), [3000])
    assert.deepEqual(ports({ scripts: { dev: 'vite' } }, 'npm run dev -- --port 5200'), [5200])
    assert.deepEqual(ports({}, 'npx vite preview'), [4173])
  })
  it('says what stops it', () => {
    assert.equal(findStart(dir, { orivon: { start: 'gone.js' } }).findings[0].level, 'problem')
    assert.equal(findStart(folder({}), {}).findings[0].level, 'problem')
  })
  it('of a folder is the `main` of its package.json, before index.js', () => {
    const start = (files, packageJson) => findStart(folder({ 'package.json': packageJson, ...files }), packageJson)
    const scripts = { start: 'node .' }
    for (const line of ['node .', 'node ./', 'node --no-warnings .']) assert.equal(start({ 'server.js': '', 'index.js': '' }, { main: 'server.js', scripts: { start: line } }).args.at(-1), '/orivon/app/server.js')
    assert.equal(start({ 'src/index.js': '' }, { main: './src', scripts }).script, 'src/index.js')
    assert.equal(start({ 'src/index.js': '', 'index.js': '' }, { main: 'src/index', scripts }).script, 'src/index.js')
    assert.equal(start({ 'index.js': '' }, { scripts }).script, 'index.js')
    assert.equal(start({ 'index.js': '' }, { main: 'gone.js', scripts }).script, 'index.js', 'Node goes on to index.js')
    assert.equal(start({ 'index.js': '' }, { main: '../other.js', scripts }).script, 'index.js')
    assert.equal(start({ 'app/package.json': { main: 'run.js' }, 'app/run.js': '', 'app/index.js': '' }, { scripts: { start: 'node app' } }).script, 'app/run.js')
    assert.equal(start({ 'app.js': '' }, { main: 'app.js', orivon: { start: 'node .' } }).script, 'app.js')
  })
  it('says to build a project first whose start is what its build writes', () => {
    const what = (files, packageJson) => findStart(folder({ ...files, 'package.json': packageJson }), packageJson).findings[0].what
    const start = 'node dist/index.js'
    assert.match(what({}, { scripts: { start, build: 'tsc' } }), /dist\/index\.js, which is no file of the project: run the project's build first \(`npm run build`\)$/)
    assert.match(what({}, { scripts: { start, 'build:server': 'tsc' } }), /\(`npm run build:server`\)$/)
    assert.match(what({}, { scripts: { start } }), /: run the project's build first$/)
    assert.match(what({}, { main: './dist/main.js', scripts: { start: 'node .', build: 'tsc' } }), /names dist\/main\.js, .*build first \(`npm run build`\)$/)
    assert.match(what({}, { main: 'dist/main.js', scripts: { build: 'tsc' } }), /"main" names dist\/main\.js, .*build first \(`npm run build`\)$/)
    assert.match(what({ 'src/a.js': '' }, { scripts: { start: 'node src/b.js', build: 'tsc' } }), /no file of the project$/, 'a name that is misspelt is none')
    assert.match(what({}, { scripts: { start: 'node b.js', build: 'tsc' } }), /no file of the project$/)
  })
  it('names what it reads and does not ship, and the way out for .env', () => {
    const said = (start, files = {}) => {
      const packageJson = { scripts: { start } }
      const at = folder({ 'server.js': '', '.env': 'A=1', ...files })
      const found = findStart(at, packageJson)
      const { files: shipped } = collect(at, packageJson)
      return unshipped(at, found, linesOf(found, packageJson), new Set(shipped.map(({ path }) => path)))
    }
    for (const start of ['node --env-file=.env server.js', 'node --env-file .env server', 'dotenv -e .env -- node server.js', 'echo && node --env-file="./.env" server.js']) {
      const [one, ...more] = said(start)
      assert.deepEqual([one?.level, more.length], ['warning', 0], start)
      assert.match(one.what, /names \.env, which does not ship.*`orivon\.start`.*option `env`/)
    }
    assert.deepEqual(said('node server.js'), [])
    assert.deepEqual(said('node server.js .', { 'orivon.ignore': 'data.json', 'data.json': '' }), [])
    assert.equal(said('node server.js data.json', { 'orivon.ignore': 'data.json', 'data.json': '' })[0].level, 'warning')
    assert.deepEqual(said('node server.js', { 'orivon.ignore': 'server.js' }).map((one) => one.level), ['problem'])
  })
  it('of a package of the workspace is a file that ships, under the folder it is', () => {
    const packageJson = { scripts: { start: 'node node_modules/own/run.js' } }
    const at = folder({ 'packages/own/package.json': { name: 'own' }, 'packages/own/run.js': '', 'node_modules/x/package.json': { name: 'x' } })
    symlinkSync('../packages/own', join(at, 'node_modules/own'))
    const found = findStart(at, packageJson)
    assert.deepEqual(unshipped(at, found, linesOf(found, packageJson), new Set(collect(at, packageJson).files.map(({ path }) => path))), [])
  })
  it('reads the ports of the lines it runs, through the scripts they name', () => {
    const ports = (packageJson) => portsOf(linesOf(findStart(dir, packageJson), packageJson))
    assert.deepEqual(ports({ scripts: { start: 'npm run build && npm run serve', build: 'vite build', serve: 'vite preview --port 8000' } }), [8000])
    assert.deepEqual(ports({ orivon: { start: 'npm run dev' }, scripts: { dev: 'vite' } }), [5173])
    for (const start of ['next start', 'fastify start -l info app.js']) assert.deepEqual(ports({ scripts: { start } }), [3000])
    assert.deepEqual(ports({ scripts: { start: 'node server.js --port=4100' } }), [4100])
    assert.deepEqual(ports({ scripts: { start: 'node server.js' } }), [])
  })
})

it('orivon.ignore reads as .npmignore does', () => {
  const ignored = ignorer(['*.log', 'notes/', '/build', '!keep.log', 'a/**/z'])
  assert.ok(ignored('x/y.log', false))
  assert.ok(!ignored('x/keep.log', false))
  assert.ok(ignored('x/notes', true))
  assert.ok(!ignored('x/notes', false))
  assert.ok(ignored('build', true))
  assert.ok(!ignored('src/build', true))
  assert.ok(ignored('a/b/c/z', false))
})

it('orivon.ignore reads `[...]` and a `\\` as .npmignore does', () => {
  // What minimatch 10, which reads .npmignore for npm, answers.
  const cases = [
    ['*.[jt]s', { 'a.js': true, 'x/a.ts': true, 'a.cs': false }], ['secret[0-9].txt', { 'secret1.txt': true, 'x/secret9.txt': true, 'secret.txt': false, 'secretx.txt': false }],
    ['[!a]b', { xb: true, ab: false, 'x/b': false }], ['[^a-c]b', { xb: true, bb: false }], ['a[]]b', { 'a]b': true, ab: false }], ['a[a-]b', { 'a-b': true, aab: true, abb: false }],
    ['key[[:digit:][:upper:]]', { key1: true, keyA: true, keya: false }], ['[Ss]ecrets/', { 'Secrets/': true, 'x/secrets/': true, secrets: false }], ['keys/[ab]*', { 'keys/alice': true, 'keys/carol': false, 'x/keys/alice': false }],
    ['a[b', { 'a[b': true, ab: false }], ['a[z-a]b', { azb: false, 'a-b': false }], ['a[b/c]d', { 'a[b/c]d': true, abd: false }],
    ['pages/\\[id\\].js', { 'pages/[id].js': true, 'pages/i.js': false }], ['a\\*', { 'a*': true, ab: false }], ['\\#notes', { '#notes': true }]
  ]
  for (const [pattern, names] of cases) for (const [name, wanted] of Object.entries(names)) assert.equal(Boolean(ignorer([pattern])(name.replace(/\/$/, ''), name.endsWith('/'))), wanted, `${pattern} of ${name}`)
  for (const name of ['app/[id]/[...rest].js', 'a*b?', 'c\\d']) assert.ok(ignorer([literally(name)])(name, false), name)
})

it('the files: .env left out and named, a command link made a file, add-ons named and their WASI build taken', () => {
  const dir = folder({
    'package.json': { devDependencies: { 'orivon-sdk': '*' }, dependencies: { dep: '*', native: '*' } },
    '.env': 'A=1', '.git/HEAD': 'x', 'a.js': '',
    'node_modules/dep/package.json': { name: 'dep' }, 'node_modules/dep/cli.js': '',
    'node_modules/native/package.json': { name: 'native' },
    'node_modules/native/build/x.node': 'ELF',
    'node_modules/orivon-sdk/package.json': { name: 'orivon-sdk', dependencies: { tool: '*', dep: '*' } },
    'node_modules/tool/package.json': { name: 'tool' }
  })
  mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true })
  symlinkSync('../dep/cli.js', join(dir, 'node_modules/.bin/dep'))
  chmodSync(join(dir, 'a.js'), 0o666); chmodSync(join(dir, 'node_modules/dep/cli.js'), 0o775)
  const found = collect(dir, { devDependencies: { 'orivon-sdk': '*' }, dependencies: { dep: '*', native: '*' } })
  const paths = found.files.map((file) => file.path)
  assert.ok(paths.includes('node_modules/dep/package.json'), 'a package the project needs ships, though the tools need it too')
  assert.ok(!paths.some((path) => /orivon-sdk|node_modules\/tool|\.git\/|\.env/.test(path)))
  assert.deepEqual(['a.js', 'node_modules/dep/cli.js'].map((path) => found.files.find((file) => file.path === path).mode), [undefined, 0o755], 'an execute bit alone: the rest is what a file has by itself, not the umask of this computer')
  const command = found.files.find((file) => file.path === 'node_modules/.bin/dep')
  assert.equal(command.mode, 0o755)
  assert.match(String(command.bytes), /join\(__dirname, "\.\.\/dep\/cli\.js"\)/)
  assert.match(String(commandShim('node_modules/.bin/x', 'node_modules/x/run', '#!/bin/sh\necho')), /^#!\/bin\/sh\nexec/)
  assert.match(String(commandShim('node_modules/.bin/x', 'node_modules/x/run', '#!/usr/bin/env -S node --flag\n')), /^#!\/usr\/bin\/env -S node --flag\n/)
  assert.ok(found.findings.some((one) => one.file === '.env'))
  assert.deepEqual(found.addons, ['node_modules/native/build/x.node'])
})

it('an add-on compiled for this Node.js ships in its place, one of another version of the package does not', () => {
  const wasm = '\0asm made'
  const dir = folder({
    'node_modules/addon/package.json': { name: 'addon', version: '1.0.0' }, 'node_modules/addon/binding.gyp': '{}',
    'node_modules/addon/build/Release/x.node': 'ELF', 'node_modules/addon/prebuilds/linux-x64/x.node': 'ELF',
    'node_modules/@s/old/package.json': { name: '@s/old', version: '2.0.0' }, 'node_modules/@s/old/binding.gyp': '{}', 'node_modules/@s/old/x.node': 'ELF',
    'node_modules/plain/package.json': { name: 'plain' }, 'node_modules/plain/x.node': wasm,
    'node_modules/.orivon-addons/index.json': { 'node_modules/addon': { version: '1.0.0', files: ['build/Release/x.node'] }, 'node_modules/@s/old': { version: '1.0.0', files: ['x.node'] } },
    'node_modules/.orivon-addons/node_modules/addon/build/Release/x.node': wasm
  })
  assert.deepEqual(withSource(dir), ['node_modules/@s/old', 'node_modules/addon'])
  const collected = collect(dir, {})
  const { files, findings } = withWasm(dir, collected, { scratch: join(dir, 'scratch'), env: {} })
  const addons = files.filter((file) => file.path.endsWith('.node'))
  assert.deepEqual(addons.map((file) => [file.path, String(readFileSync(file.absolute))]), [['node_modules/addon/build/Release/x.node', wasm], ['node_modules/plain/x.node', wasm]])
  assert.ok(!files.some((file) => file.path.includes('.orivon-addons')))
  assert.deepEqual(collected.findings.map((one) => [one.level, one.file]), [['hint', 'node_modules/addon'], ['warning', 'node_modules/@s/old']])
  assert.match(findings[0].what, /^@s\/old: native add-on.*orivon-node-wasm rebuild @s\/old/)
})

it('what is left out does not ship under the name of a link, and a private key or a password ships only where it is asked for', () => {
  const key = (kind) => `-----BEGIN ${kind}PRIVATE KEY-----\nMC4\n-----END ${kind}PRIVATE KEY-----\n`
  const dir = folder({
    'orivon.ignore': 'private/\n*.draft\n!certs/shipped.key\n',
    '.env': 'TOKEN=1', 'private/notes.txt': 'x', 'a.draft': 'x', 'open/b.draft': 'x', 'open/.env.local': 'x', 'open/fine.txt': 'x', '.git/config': 'x', '.hg/store': 'x',
    'certs/server.key': key(''), 'certs/shipped.key': key('RSA '), 'certs/server.pem': '-----BEGIN CERTIFICATE-----\n', 'keys/id_ed25519': key('OPENSSH '), 'store.p12': 'x',
    '.npmrc': '//registry.npmjs.org/:_authToken=npm_abc\n', 'sub/.npmrc': 'fund=false\n//registry.npmjs.org/:_authToken=${NPM_TOKEN}\n', 'prod.env': 'A=1',
    'node_modules/dep/package.json': { name: 'dep' }, 'node_modules/dep/test/key.pem': key('')
  })
  for (const [to, at] of [['.env', 'config.txt'], ['private', 'public'], ['private/notes.txt', 'notes.txt'], ['.git', 'history'], ['open', 'again'], ['certs/server.key', 'open.txt'], ['open/fine.txt', 'good.txt']]) symlinkSync(to, join(dir, at))
  const { files, findings } = collect(dir, { dependencies: { dep: '*' } })
  const paths = files.map((file) => file.path)
  assert.deepEqual(paths, ['again/fine.txt', 'certs/server.pem', 'certs/shipped.key', 'good.txt', 'node_modules/dep/package.json', 'node_modules/dep/test/key.pem', 'open/fine.txt', 'orivon.ignore', 'prod.env', 'sub/.npmrc'])
  const named = (what) => findings.filter((one) => what.test(one.what)).map((one) => one.file).sort()
  assert.deepEqual(named(/leads to/), ['config.txt', 'history', 'notes.txt', 'public'])
  assert.deepEqual(named(/private key or a password/), ['.npmrc', 'certs/server.key', 'keys/id_ed25519', 'open.txt', 'store.p12'])
  assert.deepEqual(named(/if it is a secret/), ['certs/server.pem', 'certs/shipped.key', 'prod.env', 'sub/.npmrc'])
})

it('a private key stays out whatever the name of its file, and so does what is there for secrets alone', () => {
  const body = 'MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7VJTUt9Us8cKj\n'
  const pem = (kind = '', end = '') => `-----BEGIN ${kind}PRIVATE KEY${end}-----\n${body}${body}-----END ${kind}PRIVATE KEY${end}-----\n`
  const account = { type: 'service_account', project_id: 'x', private_key_id: 'abc', private_key: pem() }
  const held = {
    'serviceAccountKey.json': account, 'serviceAccount.json': account, 'x-firebase-adminsdk-y.json': JSON.stringify(account, null, 2), 'AuthKey_X.p8': pem(), 'private_key.txt': pem('RSA '), 'certs/jwt_private': pem('EC '), 'gpg.asc': pem('PGP ', ' BLOCK').replace('-----\n', '-----\nVersion: 1\n\n'),
    'deploy': pem('OPENSSH '), 'old.txt': pem('ENCRYPTED '), 'legacy.cfg': pem('RSA ').replace('-----\n', '-----\nProc-Type: 4,ENCRYPTED\nDEK-Info: AES-128-CBC,00\n\n'), 'crlf.txt': pem().replaceAll('\n', '\r\n'), 'putty': 'PuTTY-User-Key-File-3: ssh-ed25519\n', 'config.yml': `jwt:\n  key: |\n    ${pem().replaceAll('\n', '\n    ')}`,
    'src/key.js': `export default ${JSON.stringify(pem())}`, 'src/lines.ts': `const key = \`${pem()}\``, 'other.json': { private_key: '4c0883a69102937d6231471b5dbb6204fe512961' }, 'app/[id].txt': pem()
  }
  const folders = { '.aws/credentials': '[default]', '.dev.vars': 'A=1', '.dev.vars.production': 'A=1', 'sub/.ssh/config': 'x', '.gnupg/x': 'x', '.docker/config.json': '{}', '.kube/config': 'x' }
  const ships = {
    // They speak of keys and hold none.
    'jwt.js': "pem.replace('-----BEGIN PRIVATE KEY-----', '').replace('-----END PRIVATE KEY-----', '')", 'make.mjs': "const pem = '-----BEGIN PRIVATE KEY-----\\n' + base64(der).match(/.{1,64}/g).join('\\n')", 'guide.md': 'It starts with\n-----BEGIN PRIVATE KEY-----\nand ends.\n',
    'locales/en.json': { private_key: 'Private key', hint: 'Paste what begins with -----BEGIN PRIVATE KEY-----' }, 'locales/de.json': { private_key: 'Schluessel' }, 'public.pem': '-----BEGIN PUBLIC KEY-----\n', 'cert.txt': '-----BEGIN CERTIFICATE-----\n', 'signature.asc': '-----BEGIN PGP SIGNATURE-----\n', '.docker/Dockerfile': 'FROM x',
    'node_modules/dep/package.json': { name: 'dep' }, 'node_modules/dep/test/serviceAccount.json': account, 'node_modules/dep/test/key': pem(), 'node_modules/dep/.aws/credentials': '[default]'
  }
  const dir = folder({ ...held, ...folders, ...ships })
  writeFileSync(join(dir, 'utf16.txt'), Buffer.from(`\ufeff${pem()}`, 'utf16le'))
  const { files, findings } = collect(dir, { dependencies: { dep: '*' } })
  assert.deepEqual(files.map((file) => file.path).sort(), Object.keys(ships).sort())
  assert.deepEqual(findings.filter((one) => /private key or a password/.test(one.what)).map((one) => one.file).sort(), [...Object.keys(held), 'utf16.txt'].sort())
  assert.deepEqual(findings.filter((one) => /holds keys or passwords.*\.env` in orivon\.json: every visitor can read/.test(one.what)).map((one) => one.file).sort(), ['.aws', '.dev.vars', '.dev.vars.production', '.docker/config.json', '.gnupg', '.kube', 'sub/.ssh'])
  // The way out that it names is one.
  const ways = findings.flatMap(({ what }) => /orivon\.ignore: (!.*)$/.exec(what)?.[1] ?? [])
  writeFileSync(join(dir, 'orivon.ignore'), ways.join('\n'))
  const again = collect(dir, { dependencies: { dep: '*' } }).files.map((file) => file.path)
  assert.deepEqual(Object.keys(held).filter((path) => !again.includes(path)), [])
})

it('a link does not ship what is kept for secrets under another name', () => {
  const dir = folder({ '.aws/credentials': '[default]', 'a.js': '' })
  symlinkSync('.aws', join(dir, 'aws')); symlinkSync('.aws/credentials', join(dir, 'credentials'))
  assert.deepEqual(collect(dir, {}).files.map((file) => file.path), ['a.js'])
})

it('what is said of .env names the way out', () => {
  const [one] = collect(folder({ '.env': 'A=1' }), {}).findings
  assert.match(one.what, /plugins\["orivon-node-wasm"\]\.env` in orivon\.json: every visitor can read those values too/)
})

it('a project that is too large ships without documents and declarations, but with every licence and the library of TypeScript', () => {
  const size = 1000
  const file = (path) => ({ path, bytes: Buffer.alloc(size) })
  const kept = ['LICENSE.md', 'license.md', 'LICENCE.markdown', 'LICENSE-MIT.md', 'MIT-LICENSE.md', 'NOTICE.md', 'THIRD-PARTY-NOTICES.md', 'ThirdPartyNotices.md', 'COPYING.md', 'COPYRIGHT.md', 'licenses/zlib.md', 'license.h', 'index.js'].map((name) => `node_modules/a/${name}`)
  const library = ['node_modules/typescript/lib/lib.es2022.d.ts', 'node_modules/typescript/lib/lib.d.ts', 'node_modules/b/node_modules/typescript/lib/lib.dom.d.ts', 'node_modules/typescript/lib/typescript.d.ts', 'node_modules/typescript/package.json']
  const gone = ['README.md', 'CHANGELOG.md', 'index.d.ts', 'index.js.map', 'a.c'].map((name) => `node_modules/a/${name}`)
  const { files, findings } = slim([...kept, ...library, ...gone, 'README.md'].map(file), 0)
  assert.deepEqual(files.map(({ path }) => path), [...kept, ...library, 'README.md'])
  assert.ok(findings.some((one) => one.level === 'warning' && /type declarations, which a start that compiles TypeScript reads/.test(one.what)))
  assert.ok(!slim([...kept, ...gone].map(file), 0).findings.some((one) => /compiles TypeScript/.test(one.what)))
})

describe('the package on npm', () => {
  const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  it('names its repository as npm compares it with the one that publishes', () => {
    assert.deepEqual(packageJson.repository, { type: 'git', url: 'git+https://github.com/OrivonBrowser/orivon-node-wasm.git' })
    assert.match(packageJson.homepage, /^https:\/\/github\.com\/OrivonBrowser\/orivon-node-wasm/)
    assert.equal(packageJson.bugs.url, 'https://github.com/OrivonBrowser/orivon-node-wasm/issues')
    assert.equal(packageJson.engines.node, '>=22.18')
  })
  it('becomes `latest` by a release alone, not by a pre-release', { skip: process.platform === 'win32' && 'the workflow runs on Linux' }, () => {
    const workflow = readFileSync(new URL('../../.github/workflows/release.yml', import.meta.url), 'utf8')
    const step = workflow.slice(workflow.indexOf('- name: Publish with provenance'))
    const script = step.slice(step.indexOf('run: |\n') + 7)
    const bin = folder({ npm: '#!/bin/sh\n[ "$1" = view ] && exit 1\necho "$@"\n' })
    chmodSync(join(bin, 'npm'), 0o755)
    const tag = (version, prerelease) => / --tag (\S+)/.exec(spawnSync('bash', ['-e', '-c', script], { env: { PATH: `${bin}:${process.env.PATH}`, name: 'x', version, prerelease }, encoding: 'utf8' }).stdout)?.[1]
    assert.match(step, /prerelease: \$\{\{ github\.event\.release\.prerelease \}\}/)
    assert.deepEqual([tag('1.0.0', 'false'), tag('1.0.0', 'true'), tag('1.0.0-rc.1', 'false'), tag('1.0.0-rc.1', 'true')], ['latest', 'next', 'next', 'next'])
  })
})

it('a package cannot have the build fetch, read or remove what it names by a path', () => {
  const dir = folder({ 'project/index.js': '', 'theirs/package.json': { name: 'theirs', version: '1.0.0' }, 'theirs/work.txt': 'kept' })
  const theirs = join(dir, 'theirs')
  const project = join(dir, 'project')
  const from = (version, name = '@bad/binding-wasm32-wasi') => {
    mkdirSync(join(project, 'node_modules/bad'), { recursive: true })
    writeFileSync(join(project, 'node_modules/bad/package.json'), JSON.stringify({ name: 'bad', version: '1.0.0', optionalDependencies: { [name]: version } }))
    return withWasm(project, collect(project, {}), { scratch: join(project, '.orivon'), env: process.env })
  }
  // The folder the build keeps it in was that one, which it cleared to put the new one there.
  const out = from(`./../${'../'.repeat(30)}${theirs.slice(1)}`)
  assert.equal(readFileSync(join(theirs, 'work.txt'), 'utf8'), 'kept')
  assert.equal(out.taken, false)
  assert.match(out.findings[0].what, /asks for no version of it that npm publishes/)
  for (const version of [`file:${theirs}`, 'git+file:///home/me/private', 'https://example.com/a.tgz', '1.0.0 & calc', 'latest']) assert.equal(from(version).taken, false, version)
  assert.equal(from('1.0.0', '--registry=http://x/-wasm32-wasi').taken, false)
})

it('machine code: a package for another processor stays out, and the WebAssembly build of what needs it ships', () => {
  const dir = folder({
    'node_modules/tool/package.json': { name: 'tool', optionalDependencies: { '@tool/linux-x64': '1.0.0', '@tool/binding-wasm32-wasi': '1.0.0' } },
    'node_modules/@tool/linux-x64/package.json': { name: '@tool/linux-x64', cpu: ['x64'] }, 'node_modules/@tool/linux-x64/x.node': 'ELF',
    'node_modules/esbuild/package.json': { name: 'esbuild', version: '0.25.0', optionalDependencies: { '@esbuild/linux-x64': '0.25.0' } }, 'node_modules/esbuild/bin/esbuild': 'ELF',
    'node_modules/@esbuild/linux-x64/package.json': { name: '@esbuild/linux-x64', cpu: ['x64'] },
    'node_modules/only/package.json': { name: 'only', optionalDependencies: { 'only-linux-x64': '1' } }, 'node_modules/only-linux-x64/package.json': { name: 'only-linux-x64', cpu: ['x64'] },
    'node_modules/addon/package.json': { name: 'addon' }, 'node_modules/addon/x.node': 'ELF',
    // What npm answered before.
    'scratch/wasm/@tool+binding-wasm32-wasi@1.0.0/node_modules/@tool/binding-wasm32-wasi/package.json': { name: '@tool/binding-wasm32-wasi' },
    'scratch/wasm/@tool+binding-wasm32-wasi@1.0.0/node_modules/@emnapi/core/index.js': '',
    'scratch/wasm/@esbuild+wasi-preview1@0.25.0/node_modules/@esbuild/wasi-preview1/package.json': { name: '@esbuild/wasi-preview1', version: '0.25.0' },
    'scratch/wasm/@esbuild+wasi-preview1@0.25.0/node_modules/@esbuild/wasi-preview1/esbuild.wasm': '\0asm',
    'node_modules/esbuild/lib/main.js': 'var knownUnixlikePackages = {\n  "linux x64 LE": "@esbuild/linux-x64"\n}',
    'node_modules/rollup/package.json': { name: 'rollup', version: '4.0.0' }, 'node_modules/rollup/dist/native.js': 'machine',
    'scratch/wasm/@rollup+wasm-node@4.0.0/node_modules/@rollup/wasm-node/package.json': { name: '@rollup/wasm-node', version: '4.0.0' },
    'scratch/wasm/@rollup+wasm-node@4.0.0/node_modules/@rollup/wasm-node/dist/native.js': 'wasm'
  })
  mkdirSync(join(dir, 'node_modules/.bin'))
  symlinkSync('../esbuild/bin/esbuild', join(dir, 'node_modules/.bin/esbuild'))
  const { files, taken, findings } = withWasm(dir, collect(dir, { orivon: { ignore: ['/scratch'] } }), { scratch: join(dir, 'scratch'), env: {} })
  const paths = files.map((file) => file.path)
  assert.deepEqual(paths.filter((path) => /linux-x64|\.node$/.test(path)), [])
  for (const path of ['@tool/binding-wasm32-wasi/package.json', 'esbuild/node_modules/@esbuild/linux-wasm32/bin/esbuild.wasm', '@emnapi/core/index.js']) assert.ok(paths.includes(`node_modules/${path}`), path)
  const text = (path) => { const { bytes, absolute } = files.find((file) => file.path === `node_modules/${path}`); return String(bytes ?? readFileSync(absolute)) }
  assert.match(text('esbuild/lib/main.js'), /"linux wasm32 LE": "@esbuild\/linux-wasm32",\n  "linux x64 LE"/)
  for (const command of ['.bin/esbuild', 'esbuild/bin/esbuild']) assert.match(text(command), /^#!\/bin\/sh\n/)
  assert.deepEqual([JSON.parse(text('rollup/package.json')).name, text('rollup/dist/native.js')], ['rollup', 'wasm'])
  assert.equal(taken, true)
  assert.deepEqual(findings.map((one) => [one.level, one.what.split(/[ :]/)[0]]), [['hint', 'esbuild'], ['warning', 'only'], ['hint', 'rollup'], ['hint', 'tool'], ['warning', 'addon']])
  assert.deepEqual([undefined, ['x64'], ['wasm32'], ['!arm'], ['!wasm32']].map(runsHere), [true, false, true, true, false])
  const named = (...names) => buildFor({ name: 'x', optionalDependencies: Object.fromEntries(names.map((name) => [name, '1'])) })
  assert.equal(named('@img/sharp-linux-x64', '@img/sharp-freebsd-wasm32', '@img/sharp-webcontainers-wasm32', '@img/sharp-libvips-dev-wasm32').name, '@img/sharp-webcontainers-wasm32')
  assert.equal(named('@t/x-freebsd-wasm32', '@t/x-wasm32').name, '@t/x-wasm32')
  assert.deepEqual(named('@unrs/binding-linux-x64-gnu'), { name: '@unrs/binding-wasm32-wasi', version: '1', whole: false, guess: true })
  assert.equal(named('fsevents'), undefined)
})

it('the WebAssembly build of a package in another folder than the project lies there with what it needs, and nothing of it at the top', () => {
  const dir = folder({
    'front/node_modules/tool/package.json': { name: 'tool', optionalDependencies: { '@tool/binding-wasm32-wasi': '1.0.0' } },
    'front/node_modules/shared/package.json': { name: 'shared', version: '2.0.0' },
    'scratch/wasm/@tool+binding-wasm32-wasi@1.0.0/node_modules/@tool/binding-wasm32-wasi/package.json': { name: '@tool/binding-wasm32-wasi' },
    'scratch/wasm/@tool+binding-wasm32-wasi@1.0.0/node_modules/runtime/index.js': '', 'scratch/wasm/@tool+binding-wasm32-wasi@1.0.0/node_modules/shared/index.js': ''
  })
  const { files } = withWasm(dir, collect(dir, { orivon: { ignore: ['/scratch'] } }), { scratch: join(dir, 'scratch'), env: {} })
  assert.deepEqual(files.map((file) => file.path), [
    'front/node_modules/@tool/binding-wasm32-wasi/node_modules/shared/index.js', 'front/node_modules/@tool/binding-wasm32-wasi/package.json',
    'front/node_modules/runtime/index.js', 'front/node_modules/shared/package.json', 'front/node_modules/tool/package.json'
  ])
})

it('package-lock.json says what ships in the place of machine code, so that npm install in the tab leaves it alone', () => {
  const lock = { lockfileVersion: 3, packages: {
    '': { name: 'p', devDependencies: { typescript: '~7.1.0', lightningcss: '1.0.0' } },
    'node_modules/typescript': { version: '7.1.0', dev: true, integrity: 'sha512-x', resolved: 'https://r/ts.tgz', bin: { tsc: 'bin/tsc' } },
    'node_modules/lightningcss': { version: '1.0.0', dev: true, integrity: 'sha512-y', resolved: 'https://r/l.tgz', dependencies: { 'only-its': '1' } },
    'node_modules/only-its': { version: '1.0.0', dev: true, integrity: 'sha512-z', resolved: 'https://r/o.tgz' }
  } }
  const dir = folder({
    'package.json': { name: 'p', devDependencies: { typescript: '~7.1.0', lightningcss: '1.0.0' } }, 'package-lock.json': lock,
    'node_modules/typescript/package.json': { name: 'typescript', version: '7.1.0' }, 'node_modules/typescript/bin/tsc': '#!/usr/bin/env node\n',
    'node_modules/lightningcss/package.json': { name: 'lightningcss', version: '1.0.0' }, 'node_modules/only-its/package.json': { name: 'only-its', version: '1.0.0' },
    'scratch/wasm/typescript@^6.0.2/node_modules/typescript/package.json': { name: 'typescript', version: '6.0.3', bin: { tsc: 'bin/tsc', tsserver: 'bin/tsserver' } }, 'scratch/wasm/typescript@^6.0.2/node_modules/typescript/bin/tsc': '#!/usr/bin/env node\n',
    'scratch/wasm/lightningcss-wasm@1.0.0/node_modules/lightningcss-wasm/package.json': { name: 'lightningcss-wasm', version: '1.0.0', dependencies: { 'napi-wasm': '^1' } },
    'scratch/wasm/lightningcss-wasm@1.0.0/node_modules/napi-wasm/package.json': { name: 'napi-wasm', version: '1.1.0' }
  })
  mkdirSync(join(dir, 'node_modules/.bin'))
  symlinkSync('../typescript/bin/tsc', join(dir, 'node_modules/.bin/tsc'))
  const collected = collect(dir, { orivon: { ignore: ['/scratch'] } })
  const { files, replaced } = withWasm(dir, collected, { scratch: join(dir, 'scratch'), env: {} })
  const said = (path) => { const { bytes, absolute } = withLocks(files, collected.packages, replaced).find((file) => file.path === path); return JSON.parse(String(bytes ?? readFileSync(absolute))) }
  const { '': root, ...packages } = said('package-lock.json').packages
  assert.deepEqual(packages, {
    'node_modules/typescript': { version: '6.0.3', bin: { tsc: 'bin/tsc' }, dev: true },
    'node_modules/lightningcss': { version: '1.0.0', dependencies: { 'only-its': '1', 'napi-wasm': '^1' }, dev: true },
    'node_modules/only-its': lock.packages['node_modules/only-its'],
    'node_modules/napi-wasm': { version: '1.1.0' }
  })
  for (const { devDependencies } of [root, said('package.json')]) assert.deepEqual(devDependencies, { typescript: '6.0.3', lightningcss: '1.0.0' })
  assert.deepEqual(withLocks(collected.files, collected.packages, new Set()), collected.files)
})

it('the network: ports and connections read from the code, questions for what it cannot say', () => {
  const found = scan([{ path: 'a.js', text: "const http = require('http'); app.listen(process.env.PORT || 4000); http.get('http://x')" }])
  const asked = needs({}, found)
  assert.deepEqual(asked.ports, [4000])
  assert.ok(asked.findings.some((one) => one.what.startsWith('Which servers')))
  assert.equal(needs({ connect: 'none' }, found).findings.length, 0)
  const said = needs({ connect: 'api.example.com:443, x:80', port: 5000 }, found)
  assert.deepEqual(capabilities(said, { memoryBytes: bytesOf('2GiB'), concurrentSockets: 9 }), {
    fs: {},
    net: { concurrentSockets: 9, tcp: { listen: { local: ['5000'] }, connect: ['api.example.com:443', 'x:80'] } },
    web: { embed: { origins: ['http://127.0.0.1:5000'] } },
    resources: { sharedMemoryBytes: 2 ** 31 }
  })
  assert.deepEqual(capabilities(said, { memoryBytes: 0, storageBytes: bytesOf('1GiB'), concurrentSockets: 9 }).fs, { quotaBytes: 2 ** 30 })
  const chain = needs({ connect: 'none' }, scan([{ path: 'a.js', text: "new Provider('http://127.0.0.1:8545'); app.listen(3000)" }]))
  assert.deepEqual([chain.ports, capabilities(chain, { memoryBytes: 0, concurrentSockets: 9 }).net.tcp], [[3000], { listen: { local: ['3000', '8545'] }, connect: ['127.0.0.1:8545'] }])
  const fonts = [{ path: 'app/layout.tsx', text: 'import { Geist } from "next/font/google"' }]
  assert.deepEqual([askedBy(['npm run dev', 'next dev'], fonts), askedBy(['next start'], fonts)], [['fonts.googleapis.com:443', 'fonts.gstatic.com:443'], []])
  const connects = (text) => scan([{ path: 'c.js', text }]).connects !== undefined
  for (const text of ["const { get } = require('https')", "import { connect } from 'node:net'", "tls.connect(443)", "require('pg')"]) assert.ok(connects(text), text)
  for (const text of ["import express from 'express'; app.get('/', f)", "const http = require('http'); http.createServer(f)"]) assert.ok(!connects(text), text)
  assert.match(needs({}, scan([{ path: 'b.js', text: 'server.listen(config.port)' }])).findings[0].what, /Which port/)
  assert.match(needs({}, scan([]), [], servesBy({ dependencies: { fastify: '5' } })).findings[0].what, /Which port/)
  assert.equal(needs({}, scan([]), [3000], servesBy({ dependencies: { fastify: '5' } })).findings.length, 0)
})

it('the archives give back each file, share the same bytes, and a file larger than one goes by itself', () => {
  const files = [['a', 'x'.repeat(5)], ['b', 'y'.repeat(8)], ['c', 'x'.repeat(5)], ['d', ''], ['e', 'z'.repeat(25)], ['f', '#!'], ['g', '#!g']].map(([path, text]) => ({ path, bytes: Buffer.from(text), ...(path === 'g' ? { mode: 0o644 } : {}) }))
  const { packs, large, size } = packFiles(files, { limit: 10 })
  const back = new Map(packs.flatMap(({ bytes, files }) => files.map((file) => [file.path, { ...file, text: String(bytes.subarray(file.offset, file.offset + file.size)) }])))
  for (const { path, bytes } of files.filter((file) => file.path !== 'e')) assert.equal(back.get(path).text, String(bytes), path)
  assert.deepEqual(large.map((file) => file.path), ['e'])
  assert.ok(packs.every((pack) => pack.bytes.length <= 10))
  assert.equal(packs.reduce((sum, pack) => sum + pack.bytes.length, 0), 18)
  assert.equal(size, 5 + 8 + 5 + 25 + 5)
  assert.deepEqual([back.get('f').mode, back.get('g').mode], [undefined, 0o644])
  assert.equal(packFiles([files[5]], { sums: true }).packs[0].files[0].mode, 0o755)
  assert.deepEqual(parts(Buffer.from('abcde'), 2).map(String), ['ab', 'cd', 'e'])
})

describe('the program', () => {
  const wasm = (size) => { const bytes = Buffer.alloc(size); bytes.write('\0asm', 'latin1'); return bytes }
  const dist = (files) => { const dir = folder({}); for (const [name, bytes] of Object.entries(files)) writeFileSync(join(dir, name), bytes); return dir }
  /** The program with the papers `scripts/notices.mjs` writes for it. */
  const whole = (files) => ({ ...Object.fromEntries(PAPERS.map((name) => [name, Buffer.from(name === 'SOURCE.txt' ? sha256(files['node.wasm']) : name)])), ...files })
  const find = (files) => findProgram({ [PROGRAM_ENV]: dist(whole(files)) })
  const problems = ({ findings }) => findings.filter((one) => one.level === 'problem').map((one) => one.file)

  it('is not shipped without its notices, the offer of its source and the licence, nor with the offer for another build', () => {
    assert.deepEqual(problems(findProgram({ [PROGRAM_ENV]: dist({ 'node.wasm': wasm(8) }) })), PAPERS)
    assert.deepEqual(problems(find({ 'node.wasm': wasm(8), 'SOURCE.txt': Buffer.from(sha256(wasm(9))) })), ['SOURCE.txt'])
    assert.deepEqual(problems(find({ 'node.wasm': wasm(8) })), [])
  })

  it('ships as its gzip copy alone, and as it is where a copy saves nothing', () => {
    for (const size of [1024, MOST_ASSET_BYTES + 1]) {
      const { program, findings } = find({ 'node.wasm': wasm(size) })
      assert.ok(gunzipSync(program.gzip).equals(wasm(size)))
      assert.ok(!findings.some((one) => one.level === 'problem'))
    }
    assert.equal(find({ 'node.wasm': wasm(8) }).program.gzip, undefined)
  })

  it('ships uncut where its gzip copy is too large as well, for the build to cut', () => {
    const { program } = find({ 'node.wasm': wasm(MOST_ASSET_BYTES + 1), 'node.wasm.gz': Buffer.alloc(MOST_ASSET_BYTES + 1) })
    assert.equal(program.gzip, undefined)
  })
})

describe('the project\'s files in the site\'s storage', () => {
  const build = (files) => {
    const { packs } = packFiles(Object.entries(files).map(([path, text]) => ({ path, bytes: Buffer.from(text), mode: text.startsWith('#!') ? 0o755 : 0o644 })), { sums: true })
    return { project: { id: sha256(JSON.stringify(packs)), packs: packs.map(({ files }, i) => ({ url: String(i), files })), folders: ['empty'] }, fetched: async (url) => packs[Number(url)].bytes }
  }
  const put = async (home, { project, fetched }, options = {}) => {
    const said = []
    await install(project, { fs, home, fetched, warn: (text) => { said.push(text) }, ...options })
    return said
  }
  const at = (home, path) => { try { return readFileSync(join(home, path), 'utf8') } catch { return undefined } }

  it('are written once, and a new build replaces only what nobody changed', async () => {
    const home = folder({})
    const first = build({ 'a.js': '1', 'b/c.js': '1', 'db.json': '1', 'gone.js': '1', 'removed.js': '1', 'run': '#!/bin/sh' })
    assert.deepEqual(await put(home, first), [])
    assert.deepEqual([at(home, 'a.js'), at(home, 'b/c.js'), statSync(join(home, 'run')).mode & 0o777, statSync(join(home, 'empty')).isDirectory()], ['1', '1', 0o755, true])
    writeFileSync(join(home, 'db.json'), 'mine')
    rmSync(join(home, 'removed.js'))
    await put(home, first, { fetched: () => { throw new Error('asked again') } })
    const said = await put(home, build({ 'a.js': '2', 'b/c.js': '1', 'db.json': '2', 'removed.js': '2', 'new.js': '2' }))
    assert.deepEqual(['a.js', 'b/c.js', 'db.json', 'gone.js', 'removed.js', 'new.js'].map((path) => at(home, path)), ['2', '1', 'mine', undefined, undefined, '2'])
    assert.match(said[0], /2 file\(s\).*db\.json/)
  })

  it('hold the packages of the workspace as links to their folders, which a new build sets right', async () => {
    const home = folder({})
    const with_ = (links) => { const site = build({ 'packages/a/index.js': 'a' }); return { ...site, project: { ...site.project, id: JSON.stringify(links), links } } }
    await put(home, with_([{ path: 'node_modules/@s/a', target: 'packages/a' }, { path: 'node_modules/b', target: 'packages/a' }, { path: 'node_modules/own', target: 'packages/a' }]))
    assert.deepEqual([at(home, 'node_modules/@s/a/index.js'), at(home, 'node_modules/b/index.js'), readlinkSync(join(home, 'node_modules/@s/a'))], ['a', 'a', '../../packages/a'])
    unlinkSync(join(home, 'node_modules/own')); mkdirSync(join(home, 'node_modules/own'))
    await put(home, with_([{ path: 'node_modules/@s/a', target: 'packages' }, { path: 'node_modules/own', target: 'packages' }]))
    assert.deepEqual([readlinkSync(join(home, 'node_modules/@s/a')), at(home, 'node_modules/b/index.js'), statSync(join(home, 'node_modules/own')).isDirectory()], ['../../packages', undefined, true])
  })

  it('are written whatever their name, one that every object has among them', async () => {
    const home = folder({})
    assert.deepEqual(await put(home, build({ constructor: '1', valueOf: '1' })), [])
    assert.deepEqual([at(home, 'constructor'), at(home, 'valueOf')], ['1', '1'])
  })

  it('go to the browser\'s process one by one, not each with the archive it came in, and none is asked for where there is nothing', async () => {
    const heard = { behind: [], reads: 0 }
    const spying = { ...fs, writeFile: async (path, data) => { if (typeof data !== 'string') heard.behind.push(data.buffer.byteLength); await fs.writeFile(path, data) }, readFile: async (path) => { heard.reads++; return await fs.readFile(path) } }
    // As a page holds an archive: all of a buffer, where a small Buffer of Node's is a part of a pool.
    const site = build(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`f${i}.js`, String(i).padStart(100, '.')])))
    const fetched = async (url) => new Uint8Array(await site.fetched(url))
    await put(folder({}), { ...site, fetched }, { fs: spying })
    assert.deepEqual(heard, { behind: Array(40).fill(100), reads: 1 })
    const home = folder({ 'f3.js': 'mine' })
    await put(home, { ...site, fetched })
    assert.deepEqual([at(home, 'f3.js'), at(home, 'f4.js')], ['mine', '4'.padStart(100, '.')])
  })

  it('ask for each folder once, those above first, and for no file before the record says which may be half written', async () => {
    const asked = []
    const spying = { ...fs, mkdir: async (path) => { asked.push(path); await fs.mkdir(path) }, writeFile: async (path, data) => { asked.push(path); await fs.writeFile(path, data) } }
    const home = folder({})
    await put(home, build({ 'a/b/c/one.js': '1', 'a/b/two.js': '2', 'three.js': '3' }), { fs: spying })
    const names = asked.map((path) => path.slice(home.length + 1))
    const files = names.findIndex((name) => name.endsWith('.js'))
    assert.deepEqual(names.slice(0, files).filter((name) => name !== RECORD), ['empty', 'a', 'a/b', 'a/b/c'])
    assert.ok(names.indexOf(RECORD) < files)
    assert.deepEqual(names.slice(files).sort(), [RECORD, 'a/b/c/one.js', 'a/b/two.js', 'three.js'])
    // The next visit has nothing to do, and says so by saying nothing.
    let begun = 0
    const again = build({ 'a/b/c/one.js': '1', 'a/b/two.js': '2', 'three.js': '3' })
    await put(home, again, { begins: () => { begun++ } })
    assert.equal(begun, 0)
    await put(home, build({ 'three.js': '4' }), { begins: () => { begun++ } })
    assert.equal(begun, 1)
    // Folders that are there already, from a visit that was cut short, are no fault.
    writeFileSync(join(home, RECORD), JSON.stringify({ files: {}, pending: ['a/b/c/one.js', 'a/b/two.js', 'three.js'] }))
    writeFileSync(join(home, 'three.js'), '')
    await put(home, build({ 'a/b/c/one.js': '1', 'three.js': '3' }))
    assert.equal(at(home, 'three.js'), '3')
  })

  it('are written again where the page was closed in between', async () => {
    const home = folder({ 'a.js': 'half' })
    const site = build({ 'a.js': 'whole' })
    writeFileSync(join(home, RECORD), JSON.stringify({ files: {}, pending: ['a.js'] }))
    await put(home, site)
    assert.equal(at(home, 'a.js'), 'whole')
  })
})

it('language data travels in pieces, each named by its own sum, and the first is asked for with the program', () => {
  const icu = Buffer.from(Uint8Array.from({ length: 2.5 * 2 ** 20 }, (_, at) => at % 251))
  const dir = folder({ 'node.wasm': '\0asm\x01\0\0\0', 'THIRD-PARTY-NOTICES': 'n', 'SOURCE.txt': sha256(Buffer.from('\0asm\x01\0\0\0')), 'COPYING.AGPL-3.0': 'c' })
  writeFileSync(join(dir, 'icudt.dat'), icu)
  const project = folder({ 'package.json': { name: 'p' }, 'server.js': '1' })
  const { files } = buildSite({ dir: project, env: { ORIVON_NODE_PROGRAM: dir }, options: {}, start: { args: ['server.js'], env: {}, from: 'server.js' }, wanted: { ports: [] }, address: '/orivon-plugins/orivon-node-wasm/', scratch: join(project, '.scratch') })
  const { node } = JSON.parse(files['node.json'])
  const data = node.files.find((file) => file.path === '/usr/lib/node/icudt.dat')
  assert.equal(data.size, icu.length)
  assert.equal(data.pieces.parts.length, 3)
  assert.ok(data.pieces.parts.every(({ url, sha256: sum }) => sha256(gunzipSync(files[url])) === sum && files[url].length < data.pieces.size / 10))
  assert.equal(data.gzip, true)
  assert.ok(Buffer.concat(data.pieces.parts.map(({ url }) => gunzipSync(files[url]))).equals(icu))
  assert.deepEqual(node.ahead, ['/usr/lib/node/icudt.dat#0'])
})

it('the program goes with the sum of each of its pieces, by which a page checks it as it comes', () => {
  const program = Buffer.concat([Buffer.from('\0asm\x01\0\0\0'), Buffer.from(Uint8Array.from({ length: 9 * 2 ** 20 }, (_, at) => (at * 7 + (at >> 12)) % 251))])
  const dir = folder({ 'THIRD-PARTY-NOTICES': 'n', 'SOURCE.txt': sha256(program), 'COPYING.AGPL-3.0': 'c' })
  writeFileSync(join(dir, 'node.wasm'), program)
  const project = folder({ 'package.json': { name: 'p' }, 'server.js': '1' })
  const { files } = buildSite({ dir: project, env: { ORIVON_NODE_PROGRAM: dir }, options: {}, start: { args: ['server.js'], env: {}, from: 'server.js' }, wanted: { ports: [] }, address: '/orivon-plugins/orivon-node-wasm/', scratch: join(project, '.scratch') })
  const { node } = JSON.parse(files['node.json'])
  const served = node.gzipOnly === true ? gunzipSync(files[node.gzip]) : files[node.url]
  assert.equal(node.sha256, sha256(served))
  assert.equal(node.sums.length, served.length)
  assert.deepEqual(node.sums.sha256, [0, 1, 2].map((piece) => sha256(served.subarray(piece * node.sums.size, (piece + 1) * node.sums.size))))
})

it('the pieces every start reads are the ones that hold the table and what Node.js opens first', () => {
  const names = ['icudt78l/aa.res', 'icudt78l/cnvalias.icu', 'icudt78l/fr.res', 'icudt78l/supplementalData.res', 'icudt78l/zoneinfo64.res']
  const places = [1000, 5000, 5100, 9000, 21000]
  const data = Buffer.alloc(24000)
  data.writeUInt16LE(144, 0)
  data.writeUInt16LE(0x27da, 2)
  data.writeUInt32LE(names.length, 144)
  let text = 4 + 8 * names.length
  names.forEach((name, at) => {
    data.writeUInt32LE(text, 144 + 4 + 8 * at)
    data.writeUInt32LE(places[at] - 144, 144 + 8 + 8 * at)
    text += data.write(`${name}\0`, 144 + text)
  })
  assert.deepEqual(firstPieces(data, 1000), [0, 5, ...Array.from({ length: 15 }, (_, at) => 9 + at)])
  assert.deepEqual(firstPieces(Buffer.from('no package'), 1000), [0])
})

it('a tool of napi-rs starts with the memory its module needs, and only one the build brought', () => {
  // (import "a" "f" (func (type 0))) (import "env" "memory" (memory 1001 65536 shared))
  const module = Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 2, 25, 2, 1, 0x61, 1, 0x66, 0, 0, 3, 0x65, 0x6e, 0x76, 6, 0x6d, 0x65, 0x6d, 0x6f, 0x72, 0x79, 2, 3, 0xe9, 7, 0x80, 0x80, 4])
  assert.ok(WebAssembly.validate(module))
  assert.equal(pagesOf(module), 1001)
  assert.equal(pagesOf(module.subarray(0, 14)), undefined)
  const loader = (initial) => `const __sharedMemory = new WebAssembly.Memory({\n\tinitial: ${initial},\n\tmaximum: 65536,\n\tshared: true\n});\n`
  const dir = folder({ 'a.wasi.cjs': loader(16384), 'b.wasi.cjs': loader(1500) })
  for (const name of ['a', 'b']) writeFileSync(join(dir, `${name}.wasm32-wasi.wasm`), module)
  const files = ['a.wasi.cjs', 'a.wasm32-wasi.wasm', 'b.wasi.cjs', 'b.wasm32-wasi.wasm'].map((path) => ({ path, absolute: join(dir, path) }))
  const less = withLessMemory(files, () => true)
  assert.equal(String(less[0].bytes), loader(2025))
  assert.deepEqual(less.slice(1), files.slice(1))
  assert.deepEqual(withLessMemory(files, () => false), files)
})

describe('what a package needs', () => {
  const packages = (name, version) => new Map([[`node_modules/${name}`, { name, version }]])
  it('names builds that lie in or in place of a package', () => {
    assert.deepEqual(buildFor({ name: 'lightningcss', version: '1.33.0' }), { name: 'lightningcss-wasm', version: '1.33.0', whole: true })
    assert.deepEqual(buildFor({ name: 'next', version: '16.5.3' }), { name: '@next/swc-wasm-nodejs', version: '16.5.3', whole: false, within: 'wasm/@next/swc-wasm-nodejs' })
  })
  it('takes the last TypeScript in JavaScript for one that is machine code', () => {
    assert.deepEqual(buildFor({ name: 'typescript', version: '7.1.2' }), { name: 'typescript', version: '^6.0.2', whole: true, older: true })
    assert.equal(buildFor({ name: 'typescript', version: '6.0.3' }), undefined)
  })
  it('gives buffer.SlowBuffer back to what reads it as it loads, and to nothing else', () => {
    const env = (name, version, node = '27.0.0') => compat(packages(name, version), ['node server.js'], node).env
    for (const version of ['1.4.1', '1.1.6', '2.0.0']) assert.deepEqual(env('jwa', version), { NODE_OPTIONS: '--require=/usr/lib/node/compat/slow-buffer.js' })
    for (const version of ['1.4.2', '2.0.1', '2.0.2']) assert.deepEqual(env('jwa', version), {})
    assert.deepEqual(env('jwa', '1.4.1', '24.4.0'), {})
    const both = compat(new Map([...packages('jwa', '1.4.1'), ...packages('next', '16.5.3')]), ['next start'], '27.0.0')
    assert.equal(both.env.NODE_OPTIONS, '--require=/usr/lib/node/compat/slow-buffer.js --require=/usr/lib/node/compat/plain-headers.js')
    assert.equal(both.files.length, 2)
  })
  it('gives next its old headers, and webpack where it bundles', () => {
    const start = compat(packages('next', '16.5.3'), ['npm start', 'next start'], '27.0.0-alpha.0.5.0')
    assert.deepEqual(start.env, { NODE_OPTIONS: '--require=/usr/lib/node/compat/plain-headers.js' })
    assert.equal(start.files.length, 1)
    assert.deepEqual(compat(packages('next', '16.5.3'), ['next dev -p 4000'], '26.1.0').env, { IS_WEBPACK_TEST: '1' })
    assert.deepEqual(compat(packages('next', '16.5.3'), ['next dev --turbopack'], '26.1.0').env, {})
    assert.deepEqual(compat(packages('express', '5.0.0'), ['node server.js'], '27.0.0'), { env: {}, files: [], findings: [] })
  })
})

it('the first paint of the page is the one its script goes on with', () => {
  const html = readFileSync(new URL('../runtime/site/index.html', import.meta.url), 'utf8')
  assert.equal(/<style>\n([\s\S]*?)\n<\/style>/.exec(html)[1], FIRST)
})

it('says what happened in words that fit it', () => {
  const how = (more) => ended({ name: 'shop', ports: [3000], code: 1, signal: null, news: [], last: '', ...more }).title
  const told = (code, port = 3000) => ({ news: [{ syscall: 'listen', address: '0.0.0.0', port, code }] })
  assert.equal(how(told('EADDRINUSE')), 'Port 3000 is in use')
  assert.equal(how(told('EACCES')), 'This site may not accept connections on port 3000')
  assert.equal(how(told('EACCES', 4000)), 'shop stopped because of an error')
  assert.equal(how({ ...told('EADDRINUSE'), code: 0 }), 'shop has ended')
  assert.equal(how({ last: "Error: ENOSPC: no space left on device, write" }), 'There is no room left for the files of this site')
  assert.equal(how({ code: null, signal: 'SIGABRT', last: 'FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory' }), 'shop ran out of memory')
  assert.match(ended({ name: 'shop', ports: [], code: null, signal: 'SIGSEGV', news: [], last: '' }).text, /ended by SIGSEGV/)
  assert.equal(saysRefused({ code: 'EACCES' }), true)
  assert.equal(saysNoRoom({ message: 'ENOSPC: no space left on device, write' }), true)
})

it('knows which servers a manifest names', () => {
  const patterns = ['127.0.0.1:8545', '*.example.com:443', 'ntp.example.org:*', 'a.example.net:1000-2000']
  for (const [host, port] of [['127.0.0.1', 8545], ['api.example.com', 443], ['ntp.example.org', 9], ['a.example.net', 1500], ['api.example.com', undefined]]) assert.ok(declares(patterns, host, port), host)
  for (const [host, port] of [['127.0.0.1', 80], ['example.com', 443], ['a.example.net', 2001], ['evil.org', 443]]) assert.ok(!declares(patterns, host, port), host)
  assert.ok(declares(['*:*'], 'evil.org', 1))
  assert.equal(amount(23_400_000, 70_100_000), '23 of 71 MB')
})

describe('native packages compiled for the site', () => {
  it('finds the source of an add-on: a binding.gyp, one further down that an install script builds, a package for Bare, a linked one', () => {
    const dir = folder({
      'node_modules/a/binding.gyp': '', 'node_modules/@s/b/binding.gyp': '', 'node_modules/a/node_modules/c/binding.gyp': '',
      'node_modules/deep/package.json': { name: 'deep', scripts: { install: 'node install.js' } }, 'node_modules/deep/lib/crypto/binding.gyp': '',
      'node_modules/example/package.json': { name: 'example' }, 'node_modules/example/examples/one/binding.gyp': '',
      'node_modules/bare/package.json': { name: 'bare', addon: true, devDependencies: { 'cmake-napi': '1' } }, 'node_modules/bare/CMakeLists.txt': '', 'node_modules/bare-alone/package.json': { name: 'bare-alone', addon: true }, 'node_modules/bare-alone/CMakeLists.txt': '',
      'store/linked/binding.gyp': '', 'node_modules/plain/index.js': ''
    })
    symlinkSync(join(dir, 'store/linked'), join(dir, 'node_modules/linked'))
    assert.deepEqual(withSource(dir).sort(), ['node_modules/@s/b', 'node_modules/a', 'node_modules/a/node_modules/c', 'node_modules/bare', 'node_modules/deep', 'node_modules/linked'])
  })

  const headers = {
    'program/include/node/node_version.h': '#define NODE_MAJOR_VERSION 27\n#define NODE_MINOR_VERSION 0\n#define NODE_PATCH_VERSION 1\n#define NODE_MODULE_VERSION NODE_EMBEDDER_MODULE_VERSION\n#define NODE_MODULE_VERSION 153\n#define NODE_API_SUPPORTED_VERSION_MAX 10\n',
    'program/include/node/config.gypi': '{ "variables": { "openssl_version": 1074790431 } }', 'program/symbols.txt': 'malloc\n'
  }

  it('says of itself what the program says: the version, the processor, OpenSSL', () => {
    const dir = folder(headers)
    assert.deepEqual(versionsOf(join(dir, 'program')), { node: '27.0.1', modules: '153', napi: '10', openssl: '4.1.1' })
  })

  it("runs the package's own script, which meets no download and a node-gyp for this system", () => {
    // A stand-in for node-gyp, which leaves an empty module where the real one leaves the add-on.
    const dir = folder({
      ...headers,
      'gyp.js': "const fs = require('fs'); fs.mkdirSync('build/Release', { recursive: true }); fs.writeFileSync('build/Release/x.node', Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])); fs.writeFileSync('build/said', [process.arch, process.version, ...process.argv.slice(2)].join(' ')); console.log(fs.readFileSync('build/said', 'utf8'))",
      'node_modules/a/package.json': { name: 'a', version: '1.0.0', scripts: { install: 'prebuild-install -r napi || node-gyp rebuild' } }, 'node_modules/a/binding.gyp': '{}', 'node_modules/a/build/Release/x.node': 'machine code',
      'node_modules/fails/package.json': { name: 'fails', version: '2.0.0', scripts: { install: 'echo "x.c:1:10: fatal error: \'nothing.h\' file not found" >&2; exit 1' } }, 'node_modules/fails/binding.gyp': '{}'
    })
    const lines = []
    const env = { PATH: process.env.PATH, HOME: join(dir, 'home') }
    assert.equal(rebuild(dir, ['a'], { env, program: join(dir, 'program'), gyp: join(dir, 'gyp.js'), say: (line) => lines.push(line) }), 0)
    assert.deepEqual(lines, ['a@1.0.0: build/Release/x.node (1 KiB)'])
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'node_modules/.orivon-addons/index.json'), 'utf8')), { 'node_modules/a': { version: '1.0.0', files: ['build/Release/x.node'] } })
    assert.equal(readFileSync(join(dir, 'node_modules/a/build/Release/x.node'), 'utf8'), 'machine code')
    assert.equal(rebuild(dir, ['none'], { env, program: join(dir, 'program'), gyp: join(dir, 'gyp.js'), say: (line) => lines.push(line) }), 1)
    assert.equal(lines[1], 'none: no such package in node_modules')
  })

  it('builds a package that brings no source from a checkout of it, where its build file lies, and leaves the checkout alone', () => {
    const dir = folder({
      ...headers,
      'gyp.js': "const fs = require('fs'); require('helper'); fs.mkdirSync('build/Release', { recursive: true }); fs.writeFileSync('build/Release/x-' + process.platform + '-' + process.arch + '.node', Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]))",
      'node_modules/a/package.json': { name: 'a', version: '1.0.0' },
      'checkout/package.json': { name: 'a', version: '1.1.0' }, 'checkout/.git/HEAD': '', 'checkout/src/binding.gyp': '{}', 'checkout/node_modules/helper/index.js': ''
    })
    const lines = []
    const from = join(dir, 'checkout')
    const options = { env: { PATH: process.env.PATH, HOME: join(dir, 'home') }, program: join(dir, 'program'), gyp: join(dir, 'gyp.js'), say: (line) => lines.push(line) }
    assert.equal(rebuild(dir, ['a'], options), 1)
    assert.match(lines[0], /brings no source .* --source/)
    assert.equal(rebuild(dir, ['a'], { ...options, from }), 0)
    assert.deepEqual(lines.slice(1), [`a: node_modules has version 1.0.0 and ${from} has 1.1.0: its JavaScript may ask for what is not there`, 'a@1.0.0: src/build/Release/x-linux-wasm32.node (1 KiB)'])
    assert.equal(existsSync(join(from, 'src/build')), false)
  })

  it('says where the kit on PATH is none of those this Node.js takes add-ons of, and builds all the same', () => {
    const dir = folder({
      ...headers, 'gyp.js': "const fs = require('fs'); fs.mkdirSync('build/Release', { recursive: true }); fs.writeFileSync('build/Release/x.node', Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]))",
      'node_modules/a/package.json': { name: 'a', version: '1.0.0' }, 'node_modules/a/binding.gyp': '{}',
      'new/bin/orivon-cc': '', 'new/VERSION': 'orivon-wasix 0.5.0\nplatform linux-x64\n', 'sdk/bin/orivon-cc': '', 'sdk/VERSION': 'orivon-wasix 0.4.3\nplatform linux-x64\n', 'own/bin/orivon-cc': '', 'own/VERSION': 'orivon-wasix 0.1.1\n', 'mute/bin/orivon-cc': ''
    })
    const said = (...kits) => {
      const lines = []
      assert.equal(rebuild(dir, ['a'], { env: { PATH: [...kits.map((kit) => join(dir, kit, 'bin')), process.env.PATH].join(delimiter), HOME: join(dir, 'home') }, program: join(dir, 'program'), gyp: join(dir, 'gyp.js'), say: (line) => lines.push(line) }), 0)
      return lines
    }
    const made = 'a@1.0.0: build/Release/x.node (1 KiB)'
    const [warned, ...rest] = said('new')
    assert.match(warned, /^warning: the orivon-wasix kit on PATH is 0\.5\.0, and this Node\.js takes add-ons of 0\.1\.1 and 0\.4\.3:/)
    assert.deepEqual(rest, [made])
    for (const kits of [['own'], ['sdk'], ['own', 'new'], ['mute']]) assert.deepEqual(said(...kits), [made])
  })

  it('gives a script node-gyp with the processor and the headers, whatever it asks for besides', () => {
    const dir = folder({ ...headers, 'gyp.js': 'console.log(process.arch, process.version, process.argv.slice(2).join(" "))' })
    const { env } = toolsFor(join(dir, 'tools'), { env: { PATH: process.env.PATH, HOME: join(dir, 'home') }, program: join(dir, 'program'), gyp: join(dir, 'gyp.js') })
    // What detect-libc and its like read, which the site has too: the names of files are made of it.
    const read = spawnSync('sh', ['-c', `node -p "fs.readSync(fs.openSync('/usr/bin/ldd'), Buffer.alloc(99)) > 9 && /musl/.test(fs.readFileSync('/usr/bin/ldd', 'utf8'))"`], { env, encoding: 'utf8' })
    assert.equal(read.stdout, 'true\n')
    const said = spawnSync('sh', ['-c', "node-gyp-build 'node-gyp rebuild -j 4'; prebuild-install || echo none"], { env, encoding: 'utf8' })
    assert.equal(said.stdout, `wasm32 v27.0.1 rebuild -j 4 --release --arch=wasm32 --nodedir=${join(dir, 'program')}\nnone\n`)
  })

  it('says why one was not built, by the first cause its build names', () => {
    assert.match(whyNot("a.c:5:10: fatal error: 'asm/x.h' file not found\nundefined symbol: fork"), /needs the header asm\/x\.h/)
    assert.match(whyNot('Package pixman-1 was not found in the pkg-config search path.'), /the library pixman-1 .*ORIVON_PREFIX/)
    assert.match(whyNot('wasm-ld: error: x.o: undefined symbol: fork'), /calls fork\(\)/)
    assert.match(whyNot('x.S:3:1: error: unknown directive'), /assembly of another processor/)
    assert.equal(whyNot('something else'), undefined)
    assert.deepEqual(telling('make: Entering directory x\n  CC(target) a.o\na.c:1:1: error: no\n  1 | x\nmake: Leaving directory x'), ['a.c:1:1: error: no', '  1 | x'])
  })

  it('changes the sources that know no such processor, in the copy alone, and in no other', () => {
    assert.match(mended('re2', 'vendor/abseil-cpp/absl/base/internal/direct_mmap.h', () => 'a\n#ifdef __linux__\nb'), /defined\(__linux__\) && !defined\(__wasm__\)/)
    assert.equal(mended('any', 'src/a.cc', () => '#ifdef __linux__'), undefined)
    assert.equal(mended('@parcel/watcher', 'src/Glob.cc', () => '#ifdef __wasm32__'), '#ifdef __EMSCRIPTEN__')
    assert.equal(mended('other', 'src/Glob.cc', () => '#ifdef __wasm32__'), undefined)
    assert.deepEqual(optionsFor('constructor'), [])
    assert.equal(mended('lightningcss', 'node/src/lib.rs', () => '#[cfg(not(target_arch = "wasm32"))]\n#[cfg(target_arch = "wasm32")]'), '#[cfg(not(target_os = "unknown"))]\n#[cfg(target_arch = "wasm32")]')
    // Forgotten after the isolate ends: what is declared first is destroyed last.
    const snapshot = mended('isolated-vm', 'src/module/isolate_handle.cc', () => '\t\tSnapshotCreator snapshot_creator{isolate};\n\t\twork();\n\t\tPlatformDelegate::UnregisterIsolate(isolate);\n\t}')
    assert.match(snapshot, /~Forget\(\) \{ PlatformDelegate::UnregisterIsolate\(isolate\); \} \} forget\{isolate\};\s+SnapshotCreator snapshot_creator\{isolate\};\s+work\(\);\s+\}$/)
    assert.match(mended('canvas', 'util/has_lib.js', () => "    case 'gif':\n    case 'cairo':"), /^    case 'gif': return .*ORIVON_PREFIX.*\n    case 'cairo':$/)
  })

  it('names what a module asks of the program and does not find, and no variable of a thread', () => {
    // (import "env" "malloc" (func)) (import "env" "nowhere" (func)) (import "GOT.mem" "errno" (global (mut i32)))
    const text = (name) => [name.length, ...Buffer.from(name)]
    const imports = [3, ...text('env'), ...text('malloc'), 0, 0, ...text('env'), ...text('nowhere'), 0, 0, ...text('GOT.mem'), ...text('errno'), 3, 0x7f, 1]
    const module = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 2, imports.length, ...imports])
    assert.deepEqual(missing(module, new Set(['malloc'])), ['nowhere'])
    // The same with a section `dylink.0` before all others, whose list of imports (4) says that `nowhere` is weak (1).
    const list = [1, ...text('env'), ...text('nowhere'), 1]
    const section = [...text('dylink.0'), 4, list.length, ...list]
    assert.deepEqual(missing(Buffer.concat([module.subarray(0, 8), Buffer.from([0, section.length, ...section]), module.subarray(8)]), new Set(['malloc'])), [])
  })

  it('leaves what the generated JavaScript of napi-rs looks for', () => {
    const { module, loader, text } = filesOfRust('argon2')
    assert.deepEqual([module, loader], ['argon2.wasm32-wasi.wasm', 'argon2.wasi.cjs'])
    assert.match(text, /process\.dlopen/)
  })
})

describe('the code that a start leaves for the next one', () => {
  const pack = (name, rest = 'the code') => {
    const length = Buffer.alloc(4)
    length.writeUInt32LE(name.length)
    const body = Buffer.concat([Buffer.from('ONCODE1\n'), length, Buffer.from(name), Buffer.from(rest)])
    return new Uint8Array(Buffer.concat([Buffer.from(sha256(body), 'hex'), body]))
  }
  it('is handed to Node.js where it is whole and of this build', async () => {
    const whole = pack('build a')
    assert.equal(await isCode(whole, 'build a'), true)
    assert.equal(await isCode(whole, 'build b'), false)
    assert.equal(await isCode(whole, 'build'), false)
    for (let length = 0; length < whole.length; length++) assert.equal(await isCode(whole.slice(0, length), 'build a'), false, `${length} bytes`)
    for (let at = 0; at < whole.length; at++) { const torn = whole.slice(); torn[at] ^= 4; assert.equal(await isCode(torn, 'build a'), false, `byte ${at}`) }
  })
  it('is read where Node.js can have written it, and no longer file of somebody else', async () => {
    const read = []
    const fs = (size) => ({ stat: async () => ({ size }), readFile: async (path) => { read.push(path); return new Uint8Array(size === 3 ? 3 : 0) } })
    assert.equal((await readCode(fs(3), '/orivon/app')).length, 3)
    assert.equal(await readCode(fs((64 << 20) + 1), '/orivon/app'), undefined)
    assert.equal(await readCode({ stat: async () => { throw new Error('ENOENT') } }, '/orivon/app'), undefined)
    assert.deepEqual(read, [`/orivon/app/${CODE}`])
  })

  it('takes away what a start that was cut off left of the file, and nothing a program may still write', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orivon-left-'))
    const all = [CODE, `${CODE}.12`, `${CODE}.345`, `${CODE}.txt`, `${CODE}.1.bak`, 'x.12']
    for (const name of all) writeFileSync(join(dir, name), 'x')
    await clearLeft(fs, dir)
    assert.deepEqual((await fs.readdir(dir)).sort(), [...all].sort())
    await fs.utimes(join(dir, `${CODE}.345`), 1, 1)
    await clearLeft(fs, dir)
    assert.deepEqual((await fs.readdir(dir)).sort(), all.filter((name) => name !== `${CODE}.345`).sort())
    await clearLeft(fs, dir, Date.now() + 61_000)
    assert.deepEqual((await fs.readdir(dir)).sort(), [CODE, `${CODE}.txt`, `${CODE}.1.bak`, 'x.12'].sort())
    await clearLeft(fs, join(dir, 'none'))
    rmSync(dir, { recursive: true })
  })
  it('is asked for in an order of its own, whatever there is', async () => {
    for (const [kept, paths] of [[undefined, ['/usr/lib/node/code.order']], [pack('other'), ['/usr/lib/node/code.order']], [pack('mine'), ['/usr/lib/node/code.order', '/usr/lib/node/code.pack']]]) {
      const { files, size } = await codeFiles(Promise.resolve(kept), 'mine', '/orivon/app')
      assert.deepEqual(files.map(({ path }) => path), paths)
      assert.equal(size, paths.length === 2 ? kept.length : 0)
      for (const { url, sha256: sum } of files) assert.equal(sha256(Buffer.from(await (await fetch(url)).arrayBuffer())), sum)
      assert.equal(await (await fetch(files[0].url)).text(), `/orivon/app/${CODE}\nmine\n`)
    }
  })
})
