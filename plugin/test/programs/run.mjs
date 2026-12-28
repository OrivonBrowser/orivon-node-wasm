// node test/programs/run.mjs <work folder> native|lay|host|build|tab|orivon <id>...: starts a finished program that others wrote (list.mjs), asks it what list.mjs says, and writes what it answered to
// <work>/out/<id>.<mode>.txt and a line of numbers to <work>/out/table.tsv. The answers of `native`, this computer's Node.js, are what the other two are compared with.
// make.sh installs the programs in <work>/p. `host` wants what host.sh of ../projects wants, `tab` what ../packages/run.mjs wants. `lay` comes before each `host` and `build` before `tab`: these two ask npm for
// WebAssembly builds, and the others are best run with no network but their own (unshare -n).
// `orivon` opens the same site in a real Orivon, which something of yours drives: it takes `POST /<name>` with JSON at 127.0.0.1:$SITES_PORT (4778). One driver for each program; it answers the browser's question, and writes what was asked to <work>/out/<id>.asked.json.
// LIST: another list than list.mjs. SITE_PORT: `orivon` serves the site there, where a run with VISIT=2 is a second visit, in a browser started again, and with VISIT=3 one more in the same browser; natively
// they are starts on the files of the one before; SITES: a folder of other builds of the sites, <id>/dist-orivon, to compare with; SITE_AT:
// the site is served there by something else; `drawn` of a program is asked in its page, and the
// table then says when it was so. MORE_ENV: more variables for `host` and `build` as JSON.
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { findStart } from '../../lib/start.js'
import { manifestOf } from '../../lib/packages.js'
import { collect } from '../../lib/files.js'
import { compat } from '../../lib/compat.js'

const [folder, mode, ...ids] = process.argv.slice(2)
const { PROGRAMS } = await import(process.env.LIST === undefined ? './list.mjs' : pathToFileURL(resolve(process.env.LIST)).href)
const work = resolve(folder)
const here = dirname(fileURLToPath(import.meta.url))
const PLUGIN = process.env.PLUGIN ?? join(here, '../..')
const { NW_ROOT, NW_HOST, ORIVON_SDK, ORIVON_SHIM_ROOT, ORIVON_NODE_PROGRAM } = process.env
const VISIT = Number(process.env.VISIT ?? 1)
const NTH = VISIT > 1 ? String(VISIT) : ''
const MOST = Number(process.env.MOST_MS ?? 300000)
/** Where `host` lays a project: /orivon/app is the site's own there, and empty. */
const AT = '/srv/app'
const FLAGS = ['--experimental-wasm-exnref', '--wasm-lazy-validation', '--max-old-space-size=4096']
const moved = (text) => text.replaceAll('/orivon/app', AT)
const placed = (env = {}, dir) => Object.fromEntries(Object.entries(env).map(([name, value]) => [name, value.replaceAll('{dir}', dir)]))
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))
mkdirSync(join(work, 'out'), { recursive: true })

/** The project as its page says to set it up, with this plugin beside it, and nothing of an earlier run. */
function ready (id, one) {
  const dir = join(work, 'p', one.folder ?? id)
  if (VISIT > 1 && mode === 'native') return dir
  for (const path of one.clean ?? []) rmSync(join(dir, path), { recursive: true, force: true })
  for (const [path, text] of Object.entries(one.files ?? {})) { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text) }
  for (const [path, text] of Object.entries(one.again ?? {})) writeFileSync(join(dir, path), text)
  const listed = manifestOf(dir)
  if (one.start !== undefined && listed.scripts?.start !== one.start) writeFileSync(join(dir, 'package.json'), JSON.stringify({ ...listed, scripts: { ...listed.scripts, start: one.start } }, null, 2))
  writeFileSync(join(dir, 'orivon.json'), JSON.stringify({ name: id, version: '1.0.0', plugins: { 'orivon-node-wasm': { ...(one.port === undefined ? {} : { port: one.ports ?? one.port }), connect: one.connect ?? 'none', memory: '4GiB', env: { ...placed(one.env, '/orivon/app'), ...(mode === 'build' || mode === 'tab' ? JSON.parse(process.env.MORE_ENV ?? '{}') : {}) }, ...(one.command === undefined ? {} : { start: one.command }) } } }, null, 2))
  return dir
}

const most = (pid) => {
  const all = spawnSync('ps', ['-eo', 'pid=,ppid='], { encoding: 'utf8' }).stdout.trim().split('\n').map((line) => line.trim().split(/\s+/).map(Number))
  const own = new Set([pid])
  for (let grew = true; grew;) { grew = false; for (const [child, parent] of all) if (own.has(parent) && !own.has(child)) { own.add(child); grew = true } }
  let top = 0
  for (const one of own) { try { top = Math.max(top, Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${one}/status`, 'utf8'))?.[1] ?? 0)) } catch {} }
  return Math.round(top / 1024)
}
const answers = (port) => new Promise((done) => { const socket = createConnection({ host: '127.0.0.1', port }); socket.setTimeout(5000, () => { socket.destroy(); done(false) }); socket.on('connect', () => { socket.destroy(); done(true) }); socket.on('error', () => done(false)) })

/** What is asked of the program: each answer is a line, with what differs from run to run taken out by the program's `plain`. */
function asker (id, one, output) {
  const lines = []
  const notes = []
  const t = {
    origin: `http://127.0.0.1:${one.port}`, port: one.port, sleep, output, dir: join(work, 'p', one.folder ?? id), mode,
    say: (line) => { lines.push(String(line)) },
    note: (line) => { notes.push(String(line)) },
    site: async (js) => await sites('eval', { url: t.site.at, js }),
    page: async (url, js) => mode === 'native' ? await (await nativePage(url)).evaluate(`(async () => { ${js} })()`) : await sites('eval', { url, js }),
    async raw (path, options = {}) {
      const answer = await fetch(new URL(path, t.origin), { redirect: 'manual', signal: AbortSignal.timeout(options.ms ?? (mode === 'native' ? 15000 : 90000)), ...options, ...(options.json === undefined ? {} : { method: options.method ?? 'POST', body: JSON.stringify(options.json), headers: { 'content-type': 'application/json', ...options.headers } }) })
      // To the end: a server may keep back the last byte until what it answered is stored (express-session).
      const bytes = Buffer.from(await answer.arrayBuffer())
      return { status: answer.status, headers: answer.headers, bytes, text: async () => bytes.toString(), json: async () => JSON.parse(bytes.toString()) }
    },
    async ask (path, options = {}) {
      const answer = await t.raw(path, options)
      const { bytes } = answer
      const type = answer.headers.get('content-type') ?? ''
      const text = bytes.toString()
      const shown = options.show === false ? '' : type === '' && text.includes('\ufffd') ? bytes.toString('latin1').replace(/[^ -~]/g, (one) => `\\x${one.charCodeAt(0).toString(16).padStart(2, '0')}`) : /text|json|javascript|xml/.test(type) || (type === '' && !text.includes('\ufffd')) ? text : `${bytes.length} bytes, sum ${[...bytes].reduce((sum, byte) => (sum * 31 + byte) >>> 0, 7)}`
      // Before what is long is summed: a page may name the project's folder.
      const placeless = shown.replaceAll(t.dir, '/APP').replaceAll('/orivon/app', '/APP').replaceAll(AT, '/APP')
      const plain = one.plain === undefined ? placeless : one.plain(placeless)
      lines.push(`${options.method ?? (options.json === undefined ? 'GET' : 'POST')} ${path} ${answer.status} ${type} ${plain.length > 1500 ? `${plain.length} characters, sum ${[...Buffer.from(plain)].reduce((sum, byte) => (sum * 31 + byte) >>> 0, 7)}: ${plain.slice(0, 200)}` : plain}`)
      let json
      try { json = JSON.parse(text) } catch {}
      return { status: answer.status, headers: answer.headers, text, json, bytes }
    },
    async until (what, ms, test) { const end = Date.now() + ms; while (Date.now() < end) { try { const found = await test(); if (found) return found } catch {} await sleep(300) } lines.push(`NOT in ${ms} ms: ${what}`); return undefined }
  }
  return { t, lines, notes }
}

let chrome
let opened
/** The program's page in a headless Chrome of this computer: what a person sees natively. */
async function nativePage (url) {
  if (opened === undefined) {
    chrome = await (await import('../browser/cdp.js')).openBrowser()
    opened = await chrome.page({ onCall: () => {} })
    await opened.goto(url)
  }
  return opened
}
async function closeNativePage () { await chrome?.close(); chrome = opened = undefined }

/** Waits for the port, asks, and answers `{ first, lines }`. `alive` says whether the program is still there. */
async function drive (id, one, output, alive, from, site) {
  const { t, lines, notes } = asker(id, one, output)
  t.site.at = site
  let first
  while (Date.now() - from < MOST) {
    if (one.port === undefined ? one.ended?.test(output()) || !alive() : await answers(one.port)) {
      try { if (one.first !== undefined) { const { status } = await t.raw(one.first); if (status >= 500) throw new Error('not yet') } first = Date.now() - from; break } catch {}
    }
    if (!alive()) break
    await sleep(50)
  }
  if (first === undefined) return { lines: [`never answered${alive() ? '' : ', it ended'}`], first }
  if ((mode === 'orivon' || mode === 'native') && one.drawn !== undefined) {
    const seen = await t.until('its page drawn', MOST, () => t.page(`${t.origin}/`, one.drawn))
    if (seen) t.note(`drawn ${Date.now() - from}`)
  }
  const heat = Date.now()
  try { await one.check(t) } catch (error) { lines.push(`the check stopped: ${error.stack?.split('\n').slice(0, 2).join(' ')} ${error.cause?.message ?? ''}`) }
  return { lines, notes, first, asked: Date.now() - heat }
}

async function process_ (id, one, command, args, options) {
  let text = ''
  const from = Date.now()
  const child = spawn(command, args, { ...options, detached: true, stdio: [one.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] })
  let gone = false
  child.on('exit', () => { gone = true })
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { text += data })
  let top = 0
  const timer = setInterval(() => { top = Math.max(top, most(child.pid)) }, 1000)
  try { return { ...await drive(id, one, () => text, () => !gone, from), memory: Math.max(top, most(child.pid)), text } } finally {
    clearInterval(timer)
    try { process.kill(-child.pid, 'SIGTERM') } catch {}
    await sleep(1500)
    try { process.kill(-child.pid, 'SIGKILL') } catch {}
  }
}

function native (id, one, dir) {
  // `npx`: as the plugin starts a command line that names no program of its own, and with the npm the site ships, which is another version than this computer's.
  const bin = join(work, 'npm-of-the-program')
  if (one.npx === true) { mkdirSync(bin, { recursive: true }); for (const name of ['npm', 'npx']) writeFileSync(join(bin, name), `#!/bin/sh\nexec node ${resolve(ORIVON_NODE_PROGRAM)}/npm/bin/${name}-cli.js "$@"\n`, { mode: 0o755 }) }
  const line = one.npx === true ? `npx -c '${one.command}'` : one.command ?? 'npm start'
  return process_(id, one, 'sh', ['-c', line], { cwd: dir, env: { ...clean(), PATH: `${one.npx === true ? `${bin}:` : ''}${dir}/node_modules/.bin:${NW_ROOT}/node24/bin:/usr/bin:/bin`, HOME: join(work, 'home'), ...placed(one.env, dir) } })
}
const clean = () => ({ LANG: 'C.UTF-8', npm_config_update_notifier: 'false' })

/** The files of `host`: the project as a site ships it, on a disk of its own. */
function lay (id, one, dir) {
  const disk = join(work, 'd', id)
  rmSync(disk, { recursive: true, force: true })
  const base = join(work, 'd/base')
  if (!existsSync(base)) throw new Error(`${base} is missing: bash projects/host.sh lay ${base} <program folder>`)
  spawnSync('cp', ['-al', base, disk])
  rmSync(join(disk, 'tmp'), { recursive: true, force: true }); mkdirSync(join(disk, 'tmp'))
  const list = `${disk}.run`
  const laid = spawnSync(join(NW_ROOT, 'bin/node24'), [join(here, '../projects/lay.mjs'), dir, disk, list, AT], { encoding: 'utf8' })
  if (laid.status !== 0) throw new Error(`lay: ${laid.stdout}${laid.stderr}`)
  writeFileSync(join(work, 'out', `${id}.lay.txt`), laid.stdout)
  const help = compat(collect(dir, manifestOf(dir)).packages, [one.command ?? one.start ?? ''], JSON.parse(readFileSync(join(ORIVON_NODE_PROGRAM, 'program.json'), 'utf8')).version)
  for (const { path, bytes } of help.files) { mkdirSync(dirname(join(disk, path)), { recursive: true }); writeFileSync(join(disk, path), bytes) }
  writeFileSync(`${disk}.env`, JSON.stringify(help.env))
  const engine = [join(NW_HOST, 'scripts/wasix-run.mjs'), '--dir', disk, '--unmarked']
  const flags = FLAGS
  const marked = spawnSync(join(NW_ROOT, 'bin/node24'), [...flags, ...engine, join(disk, 'usr/bin/mark')], { input: readFileSync(list), encoding: 'utf8' })
  if (marked.status !== 0) throw new Error(`mark: ${marked.stderr}`)
  rmSync(list)
}

function host (id, one, dir) {
  const disk = join(work, 'd', id)
  const engine = [join(NW_HOST, 'scripts/wasix-run.mjs'), '--dir', disk, '--unmarked']
  const flags = FLAGS
  const options = JSON.parse(readFileSync(join(dir, 'orivon.json'), 'utf8')).plugins['orivon-node-wasm']
  const start = findStart(dir, manifestOf(dir), options.start)
  if (start.args === undefined) throw new Error(JSON.stringify(start.findings))
  const env = { PATH: `${AT}/node_modules/.bin:/usr/bin:/bin`, HOME: '/tmp', NODE_ICU_DATA: '/usr/lib/node', NAPI_RS_FORCE_WASI: '1', ...Object.fromEntries(Object.entries(start.env).map(([name, value]) => [name, moved(value)])), ...placed(one.env, AT) }
  const help = JSON.parse(readFileSync(`${disk}.env`, 'utf8'))
  if (help.NODE_OPTIONS !== undefined) help.NODE_OPTIONS = [help.NODE_OPTIONS, env.NODE_OPTIONS].filter(Boolean).join(' ')
  Object.assign(env, help)
  Object.assign(env, JSON.parse(process.env.MORE_ENV ?? '{}'))
  const said = ['ORIVON_WASIX_STALL', 'ORIVON_WASIX_TRACE'].filter((name) => process.env[name] !== undefined).map((name) => [name, process.env[name]])
  return process_(id, one, join(NW_ROOT, 'bin/node24'), [...flags, ...engine, '--cwd', AT, ...Object.entries(env).flatMap(([name, value]) => ['--env', `${name}=${value}`]), '--argv0', '/usr/bin/node', '--path', '/usr/bin/node', join(disk, 'usr/bin/node'), ...start.args.map(moved)], { cwd: '/', env: { PATH: `${NW_ROOT}/bin:/usr/bin:/bin`, ...Object.fromEntries(said) } })
}

/** The site of `tab`, made by orivon-sdk with this plugin. */
async function build (id, one, dir) {
  const link = join(dir, 'node_modules/orivon-node-wasm')
  rmSync(link, { recursive: true, force: true })
  mkdirSync(dirname(link), { recursive: true })
  symlinkSync(PLUGIN, link)
  const was = readFileSync(join(dir, 'package.json'))
  const listed = JSON.parse(was)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ ...listed, dependencies: { ...listed.dependencies, 'orivon-node-wasm': '0.1.0' } }, null, 2))
  let built
  try { built = spawnSync(process.execPath, [join(ORIVON_SDK, 'packages/sdk/bin/orivon-sdk.js'), 'build'], { cwd: dir, encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 28 }) } finally { writeFileSync(join(dir, 'package.json'), was); rmSync(link, { force: true }) }
  writeFileSync(join(work, 'out', `${id}.build.txt`), `${built.stdout}${built.stderr}`)
  if (built.status !== 0) throw new Error(`build: ${built.stdout}${built.stderr}`.slice(-1500))
}

async function tab (id, one, dir) {
  const { openBrowser } = await import('../browser/cdp.js')
  const { bundlePageOrivon, serveSite, sockets } = await import('../browser/host.js')
  const site = await serveSite(join(dir, 'dist-orivon'), await bundlePageOrivon(ORIVON_SHIM_ROOT))
  const net = sockets()
  const browser = await openBrowser()
  const page = await browser.page({ onCall: net.onCall })
  let text = ''
  let top = 0
  let ended = false
  const look = async () => {
    text = await page.evaluate('document.querySelector("pre")?.textContent ?? ""').catch(() => text)
    ended = /\nThe program (?:ended|was ended)|Node did not start/.test(text)
    top = Math.max(top, most(process.pid))
  }
  let going = true
  const from = Date.now()
  await page.goto(site.url)
  const watching = (async () => { while (going) { await look(); await sleep(500) } })()
  try {
    const found = await drive(id, one, () => text, () => !ended, from)
    const own = page.log.filter((line) => /^(?:exception|error|orivon)/.test(line) && !line.includes('favicon'))
    return { ...found, memory: top, text: `${text}\n--- the page's console\n${own.join('\n').slice(0, 6000)}` }
  } finally {
    going = false
    await watching
    await browser.close()
    site.close()
    net.close()
  }
}

/** What the driver of Orivon answers to `name`. */
async function sites (name, given = {}) {
  const answer = await fetch(`http://127.0.0.1:${process.env.SITES_PORT ?? 4778}/${name}`, { method: 'POST', body: JSON.stringify(given) })
  const text = await answer.text()
  if (!answer.ok) throw new Error(`${name}: ${text.slice(0, 400)}`)
  try { return JSON.parse(text) } catch { return text.trimEnd() }
}

async function orivon (id, one, dir) {
  if (VISIT === 2) await sites('again')
  else if (VISIT > 2) { await sites('leave'); while (one.port !== undefined && await answers(one.port)) await sleep(100) }
  const from = Date.now()
  const { origin } = await sites('open', process.env.SITE_AT !== undefined ? { at: process.env.SITE_AT, aside: VISIT > 2 ? 2 : 1 } : { folder: process.env.SITES === undefined ? join(dir, 'dist-orivon') : join(resolve(process.env.SITES), id, 'dist-orivon'), aside: VISIT > 2 ? 2 : 1, ...(process.env.SITE_PORT === undefined ? {} : { port: Number(process.env.SITE_PORT) }) })
  let text = ''
  let top = 0
  let going = true
  const look = async () => {
    const said = await sites('eval', { url: origin, js: 'return document.querySelector("pre")?.textContent ?? ""' }).catch(() => text)
    text = typeof said === 'string' ? said : JSON.stringify(said)
  }
  const weigh = async () => {
    // The site's page and the project's page in it.
    top = Math.max(top, (await sites('mem')).filter(({ url }) => url?.startsWith(origin) || url?.startsWith(`http://127.0.0.1:${one.port}`)).reduce((sum, { mb }) => sum + mb, 0))
  }
  const watching = Promise.all([[look, 200], [weigh, 1000]].map(async ([one, ms]) => { while (going) { await one().catch(() => {}); await sleep(ms) } }))
  try {
    const found = await drive(id, one, () => text, () => !/\nThe program (?:ended|was ended)|Node did not start/.test(text), from, origin)
    const { asked } = await sites('opened')
    writeFileSync(join(work, 'out', `${id}.asked${VISIT}.json`), JSON.stringify(asked, null, 2))
    return { ...found, notes: [`asked ${asked.map(({ shownMs, answeredMs }) => `at ${shownMs}, answered at ${answeredMs}`).join(' and ') || 'nothing'}`, ...found.notes ?? []], memory: top, text }
  } finally {
    going = false
    await watching
    if (process.env.SHOT !== undefined) await sites('shot', { url: origin, file: join(work, 'out', `${id}.png`) }).catch(() => {})
  }
}

let failed = 0
for (const id of ids.length > 0 ? ids : Object.keys(PROGRAMS)) {
  const one = PROGRAMS[id]
  let line
  try {
    const dir = ready(id, one)
    if (mode === 'lay' || mode === 'build') { await { lay, build }[mode](id, one, dir); console.log(`${id}\t${mode}\tready`); continue }
    const peer = one.peer === undefined ? undefined : await one.peer()
    const found = await ({ native, host, tab, orivon })[mode](id, one, dir).finally(async () => { peer?.close(); await closeNativePage() })
    // A program that names its own files in an answer names them by where it lies.
    const text = `${found.lines.join('\n')}\n`.replaceAll(dir, '/APP').replaceAll(mode === 'tab' || mode === 'orivon' ? '/orivon/app' : AT, '/APP')
    let was
    try { was = readFileSync(join(work, 'out', `${id}.native${NTH}.txt`), 'utf8') } catch {}
    writeFileSync(join(work, 'out', `${id}.${mode}${NTH}.txt`), text)
    writeFileSync(join(work, 'out', `${id}.${mode}${NTH}.log`), found.text ?? '')
    let same = 'recorded'
    if (mode === 'native' && was !== undefined) same = was === text ? 'as before' : 'UNSTABLE'
    if (mode !== 'native') { try { same = readFileSync(join(work, 'out', `${id}.native${NTH}.txt`), 'utf8') === text ? 'same' : found.first === undefined ? 'NOTHING' : 'DIFFERS' } catch { same = 'no native answer' } }
    if (same === 'DIFFERS' || same === 'NOTHING') failed++
    line = [id, mode, same, found.first ?? '-', found.asked ?? '-', found.memory, readFileSync('/proc/loadavg', 'utf8').split(' ')[0], (found.notes ?? []).join('; ')].join('\t')
  } catch (error) { failed++; line = [id, mode, `FAILED ${error.message.replace(/\s+/g, ' ').slice(0, 600)}`].join('\t') }
  console.log(line)
  appendFileSync(join(work, 'out/table.tsv'), `${line}\n`)
}
process.exit(failed === 0 ? 0 : 1)
