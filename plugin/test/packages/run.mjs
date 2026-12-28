// node test/packages/run.mjs <work folder> [id...]: makes each project of list.mjs, runs it with this computer's Node.js and in a tab of a
// headless browser, compares what it answers and prints, and writes a line for each. The folder keeps the projects, so a second run installs nothing.
// Wants ORIVON_SDK, ORIVON_SHIM_ROOT and ORIVON_NODE_PROGRAM.
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openBrowser } from '../browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from '../browser/host.js'
import { PROJECTS } from './list.mjs'

const [work, ...asked] = process.argv.slice(2)
const root = resolve(work)
const PLUGIN = fileURLToPath(new URL('../..', import.meta.url))
const CLI = join(process.env.ORIVON_SDK, 'packages/sdk/bin/orivon-sdk.js')
const MOST = Number(process.env.MOST_MS ?? 150000)
mkdirSync(root, { recursive: true })
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

function make (id, project) {
  const dir = join(root, id)
  for (const [path, text] of Object.entries(project.files)) { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text) }
  const start = project.start === undefined ? {} : { start: project.start }
  const manifest = { name: id.replace(/\W/g, '-'), version: '1.0.0', private: true, ...(project.type === undefined ? {} : { type: project.type }), main: Object.keys(project.files).find((path) => /^(?:index|server|app)\.js$/.test(path)), scripts: { ...project.scripts, ...start } }
  const wanted = JSON.stringify([project.deps, project.prepare])
  const made = join(dir, 'node_modules/.ready')
  if (!existsSync(made) || readFileSync(made, 'utf8') !== wanted) {
    rmSync(join(dir, 'node_modules'), { recursive: true, force: true })
    rmSync(join(dir, 'package-lock.json'), { force: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify(manifest, null, 2))
    mkdirSync(join(dir, 'node_modules'), { recursive: true })
    const npm = (args) => spawnSync('npm', args, { cwd: dir, encoding: 'utf8', timeout: 300000 })
    if (project.deps.length > 0) {
      const done = npm(['install', '--no-audit', '--no-fund', ...(project.scriptsRun ? [] : ['--ignore-scripts']), ...project.deps])
      if (done.status !== 0) throw new Error(`npm install: ${done.stderr.slice(-400)}`)
    }
    if (project.prepare !== undefined) { const done = spawnSync('sh', ['-c', project.prepare], { cwd: dir, encoding: 'utf8', timeout: 120000 }); if (done.status !== 0) throw new Error(`${project.prepare}: ${done.stdout}${done.stderr}`.slice(-600)) }
    mkdirSync(join(dir, 'node_modules'), { recursive: true })
    writeFileSync(made, wanted)
  }
  // What `npm i orivon-node-wasm` leaves, and nothing else.
  const listed = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ ...listed, ...manifest, dependencies: { ...listed.dependencies, 'orivon-node-wasm': '0.1.0' } }, null, 2))
  rmSync(join(dir, 'node_modules/orivon-node-wasm'), { recursive: true, force: true })
  symlinkSync(PLUGIN, join(dir, 'node_modules/orivon-node-wasm'))
  return dir
}

/** What says when, where or how long, npm's own lines, which it words by whether it has a terminal, and what the host tells who runs a program of a call that does less here. */
const plain = (text, dir) => text.replace(/\(node:\d+\)/g, '(node)').replace(/\x1b\[[\d;]*m/g, '').replaceAll(dir, '/orivon/app').replace(/\b[\d.]+ ?m?s\b/g, 'T').replace(/^(?:npm notice run |> |orivon: ).*$/gm, '').replace(/\s*\n\s*/g, '\n').trim()

async function ask (origin, paths) {
  const out = []
  for (const path of paths) {
    const answer = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(30000) })
    out.push(`${path} ${answer.status} ${answer.headers.get('content-type')} ${await answer.text()}`)
  }
  return out.join('\n')
}

const portOf = (project) => Number(/(?:port: ?|port = |listen\(|\|\| )(\d{4})/.exec(Object.values(project.files).join('\n'))?.[1] ?? 3000)

async function native (dir, project) {
  const stop = project.peer === undefined ? undefined : await (await import(`./peer-${project.peer}.mjs`)).start(dir)
  const started = project.start !== undefined || project.scripts?.start !== undefined ? ['npm', ['start']] : ['node', [JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).main]]
  const from = Date.now()
  const child = spawn(started[0], started[1], { cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let text = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { text += data })
  const ended = new Promise((done) => child.on('close', done))
  try {
    if (project.gets === undefined) { const code = await Promise.race([ended, sleep(60000).then(() => 'late')]); return { text, code, ms: Date.now() - from } }
    for (let tried = 0; tried < 200; tried++) { try { return { got: await ask(`http://127.0.0.1:${portOf(project)}`, project.gets), ms: Date.now() - from } } catch { await sleep(100) } }
    return { text, code: 'no answer' }
  } finally {
    try { process.kill(-child.pid, 'SIGKILL') } catch {}
    await ended
    stop?.()
  }
}

async function inTab (dir, project, browser, pageOrivon) {
  const stop = project.peer === undefined ? undefined : await (await import(`./peer-${project.peer}.mjs`)).start(dir)
  const site = await serveSite(join(dir, 'dist-orivon'), pageOrivon)
  const host = sockets()
  const tab = await browser.page({ onCall: host.onCall })
  const from = Date.now()
  try {
    await tab.goto(site.url)
    let text = ''
    while (Date.now() - from < MOST) {
      await sleep(150)
      text = (await tab.evaluate('document.querySelector("pre")?.textContent ?? ""').catch((error) => { if (error.message.startsWith('the browser did not')) throw error; return '' })).replace(/^Starting\.\.\.\n/, '')
      const end = /\n?The program (?:ended with code (\d+)|was ended by (\w+))\.\n$/.exec(text)
      if (end !== null || text.includes('Node did not start')) return { text: text.replace(end?.[0] ?? '', ''), code: end === null ? 'not started' : end[2] ?? Number(end[1]), ms: Date.now() - from, log: tab.log }
      if (project.gets !== undefined && await tab.evaluate('document.querySelector("webview")?.dataset.url').catch(() => undefined) !== undefined) return { text, got: await ask(`http://127.0.0.1:${portOf(project)}`, project.gets), ms: Date.now() - from }
    }
    return { text, code: 'late', ms: Date.now() - from, log: tab.log }
  } finally {
    await tab.close()
    site.close()
    host.close()
    stop?.()
  }
}

const pageOrivon = await bundlePageOrivon(process.env.ORIVON_SHIM_ROOT)
let failed = 0
for (const id of asked.length > 0 ? asked : Object.keys(PROJECTS)) {
  const project = PROJECTS[id]
  const clean = () => { for (const each of ['dist', 'data.db', 'pgdata', 'logs', 'uploads', 'f.sqlite', 'tmp']) rmSync(join(root, id, each), { recursive: true, force: true }) }
  let line
  let detail = ''
  try {
    const dir = make(id, project)
    clean()
    const here = await native(dir, project)
    clean()
    make(id, project)
    const built = spawnSync(process.execPath, [CLI, 'build'], { cwd: dir, encoding: 'utf8', timeout: 300000 })
    if (built.status !== 0) throw new Error(`build: ${built.stdout}${built.stderr}`.slice(-1500))
    const browser = await openBrowser()
    const there = await inTab(dir, project, browser, pageOrivon).finally(() => browser.close())
    const [a, b] = [here, there].map((one) => (project.gets === undefined ? `${plain(one.text ?? '', dir)}\n(code ${one.code})` : one.got ?? `${one.text}\n(code ${one.code})`))
    const same = project.loose === undefined ? a === b : project.loose.test(a) && project.loose.test(b)
    if (!same) { failed++; writeFileSync(join(root, `${id}.native.txt`), a); writeFileSync(join(root, `${id}.tab.txt`), b) }
    line = `${same ? 'same  ' : 'DIFFER'} ${id.padEnd(16)} native ${here.ms} ms, tab ${there.ms} ms`
    if (!same) detail = `--- native\n${a.slice(0, 1500)}\n--- tab\n${b.slice(0, 3000)}\n--- the page's console\n${(there.log ?? []).filter((each) => /^(?:exception|error|warning|orivon)/.test(each) && !each.includes('favicon')).join('\n').slice(0, 1500)}\n--- build\n${built.stdout.split('\n').filter((each) => /^(?:warning|problem)/.test(each)).join('\n').slice(0, 1500)}\n`
  } catch (error) { failed++; line = `FAILED ${id.padEnd(16)} ${error.message}` }
  console.log(line)
  if (detail !== '') console.log(detail)
  appendFileSync(join(root, 'table.txt'), `${line}\n`)
}
process.exit(failed === 0 ? 0 : 1)
