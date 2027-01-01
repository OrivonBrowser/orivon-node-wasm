// What a person does to a site whose Node.js is at work: visits, reloads, closes the tab, quits or kills the browser in the middle of compiling, opens two sites that each run the program. After each step the program has to give
// what native Node.js gives (hot.cjs), and the code it keeps for the next visit (patch 1361, `.orivon-node.code`) has to be whole or absent. visits.sh runs it as an e2e spec of the browser's checkout.
//   ORIVON_NODE_PLUGIN, ORIVON_NODE_DIST: as e2e-node-program-visit.test.ts takes them; HOT: hot.cjs; VISITS: how often each interruption is made (6); LAB_SANDBOX=1: Chromium's sandbox on, as a person has it
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import type { ElectronApplication, Page } from 'playwright'
import type { Manifest } from '../../src/contracts/index.js'
import { closeElectron } from '../support/launch-electron.mjs'
import { waitFor } from '../support/smoke-helpers.mjs'
import { launchShell } from '../support/qa-helpers.js'
import { clickAddressBarRetrying } from '../support/e2e-helpers.js'
import { stubNativeDialogs } from '../support/question-support.js'
import { serveApp } from './pinned-app.js'
import { visitedSite } from './node-program/site.js'

const HOT = process.env['HOT'] as string
const TIMES = Number(process.env['VISITS'] ?? 6)
const RIGHT = (createRequire(import.meta.url)(HOT) as (rounds: number) => string)(120)
/** What the 300 modules below give together. */
const SUM = Array.from({ length: 300 }, (_, i) => Array.from({ length: 60 }, (_, k) => (1 + k) * (i + k) + k)).flat().reduce((a, b) => a + b)
/** Many modules, so that there is much code to keep, then the work, said before and after; the page's title says it too. */
const server = (port: number): string => `const fs = require('node:fs'), t = Date.now()
let sum = 0
fs.mkdirSync('made', { recursive: true })
for (let i = 0; i < 300; i++) { const file = 'made/m' + i + '.js'; if (!fs.existsSync(file)) { fs.writeFileSync(file + '.new', Array.from({ length: 60 }, (_, k) => 'function f' + k + ' (a) { const b = [a, ' + k + ']; return b.map((x) => x * ' + (i + k) + ').reduce((x, y) => x + y) + ' + k + ' }').join('\\n') + '\\nmodule.exports = ' + Array.from({ length: 60 }, (_, k) => 'f' + k + '(1)').join(' + ')); fs.renameSync(file + '.new', file) } sum += require('./' + file) }
const hot = (${readFileSync(HOT, 'utf8').split('module.exports = ')[1]!.split('\nif (require.main')[0]!})
console.log('modules ' + sum)
if (sum !== ${SUM}) globalThis.wrong = true
require('node:http').createServer((q, a) => { a.setHeader('content-type', 'text/html'); a.end('<!doctype html><title>answer ' + globalThis.answer + '</title>') }).listen(${String(port)}, () => { console.log('listening') })
setTimeout(() => { globalThis.answer = hot(120, (r) => { if (r % 20 === 0) console.log('round ' + r) }); console.log('answer ' + (globalThis.wrong ? 'with wrong modules' : answer) + ' in ' + (Date.now() - t)) }, 50)
`.replace("module.exports = hot", 'hot')
const HEAD = "const { createHash } = require('node:crypto')\n"

let app: ElectronApplication
let chrome: Page
let profile = ''
const launch = async (reuseProfile?: string): Promise<void> => {
  ({ app, chrome } = await launchShell({ env: { ORIVON_DEV_ORIGINS: '0' }, sandbox: process.env['LAB_SANDBOX'] === '1', ...(reuseProfile === undefined ? {} : { reuseProfile }) }))
  await stubNativeDialogs(app)
  profile = await app.evaluate(({ app: a }) => a.getPath('userData'))
}
/** An installed site, with every permission its manifest asks for: one that is only visited over http is asked again at each start of the browser. */
async function origin (port: number, name: string): Promise<string> {
  const { '/.well-known/orivon.json': manifest, ...files } = await visitedSite({ plugin: process.env['ORIVON_NODE_PLUGIN'] as string, program: process.env['ORIVON_NODE_DIST'] as string, name, server: HEAD + server(port), port })
  const url = `https://${name}.orivon.test`
  const served = await serveApp(app, url, { ...JSON.parse(Buffer.from(manifest as Uint8Array).toString()) as Manifest, assets: Object.keys(files).filter((path) => path !== '/index.html').map((path) => path.slice(1)) }, 'fs', files, [], [
    { capability: 'tcp.listen.local', patterns: [String(port)] }, { capability: 'web.embed', patterns: [`http://127.0.0.1:${String(port)}`] }
  ])
  expect(served).toEqual({ granted: true, registered: true })
  return url
}
const inPage = async (url: string, expression: string): Promise<unknown> => await app.evaluate(async ({ webContents }, { url, expression }) => {
  const contents = webContents.getAllWebContents().findLast((each) => each.getURL().startsWith(url) && !each.isCrashed())
  return await Promise.race([contents?.executeJavaScript(expression).catch(() => undefined), new Promise((resolve) => { setTimeout(resolve, 3000) })]) as unknown
}, { url, expression })
const visit = async (url: string): Promise<void> => { await chrome.click('#new-tab'); await clickAddressBarRetrying(chrome, `${url}/`) }
/** What the site's console holds. */
const said = async (url: string): Promise<string> => String(await inPage(url, "document.querySelector('.on pre')?.textContent") ?? '')
const close = async (url: string): Promise<void> => { await app.evaluate(({ webContents }, at) => { webContents.getAllWebContents().findLast((each) => each.getURL().startsWith(at))?.close() }, url) }
/** For a page that got no answer because the site runs in another tab: which tabs of the site there are, and who holds and who waits for its locks. */
const tellHolders = async (url: string): Promise<void> => { log('no answer; tabs of the site:', JSON.stringify(await app.evaluate(({ webContents }, at) => webContents.getAllWebContents().filter((each) => each.getURL().startsWith(at)).map((each) => [each.id, each.getType(), each.getTitle(), each.isCrashed()]), url)), 'locks:', String(await inPage(url, 'navigator.locks.query().then((all) => JSON.stringify(all))'))) }
const answers = async (url: string): Promise<string> => { let text = ''; await waitFor(async () => { text = await said(url); return text.includes('answer ') }, 240_000); const got = /answer (\w+)/.exec(text)?.[1]; if (got === undefined) await tellHolders(url); return got ?? `no answer: ${text.slice(-600)}` }
const pause = async (ms: number): Promise<void> => { await new Promise((resolve) => { setTimeout(resolve, ms) }) }

const names = (): string[] => { const all = join(profile, 'app-data'); return (existsSync(all) ? readdirSync(all) : []).flatMap((site) => existsSync(join(all, site, 'files')) ? readdirSync(join(all, site, 'files')).filter((name) => name.startsWith('.orivon-node.code')) : []) }
/** Every kept code of the profile: 'whole', or what is wrong with it. */
function kept (): string[] {
  const all = join(profile, 'app-data')
  return (existsSync(all) ? readdirSync(all) : []).flatMap((site) => {
    const files = join(all, site, 'files')
    return (existsSync(files) ? readdirSync(files) : []).filter((name) => name.startsWith('.orivon-node.code')).map((name) => {
      let bytes: Buffer
      try { bytes = readFileSync(join(files, name)) } catch { return `${name} renamed meanwhile` }
      const whole = createHash('sha256').update(bytes.subarray(32)).digest().equals(bytes.subarray(0, 32))
      return `${name} ${whole ? 'whole' : `TORN (${String(bytes.length)} bytes)`} ${String(bytes.length >> 10)} KiB`
    })
  })
}
/** Takes the kept code away, so that the visit that follows writes it again and is interrupted there too. */
function forget (): void {
  const all = join(profile, 'app-data')
  for (const site of readdirSync(all)) for (const name of existsSync(join(all, site, 'files')) ? readdirSync(join(all, site, 'files')) : []) if (name.startsWith('.orivon-node.code')) rmSync(join(all, site, 'files', name))
}
const log = (...what: unknown[]): void => { console.log('[visits]', ...what) }

let first = ''
let second = ''
beforeAll(async () => { await launch(); first = await origin(8951, 'one'); second = await origin(8952, 'two') }, 300_000)
afterAll(async () => { await closeElectron(app) }, 60_000)

it('gives the right answer at a first visit, and keeps whole code', async () => {
  await visit(first)
  const from = Date.now()
  expect(await answers(first)).toBe(RIGHT)
  await waitFor(() => kept().length > 0, 30_000)
  log('first visit', Date.now() - from, 'ms;', kept().join(', '))
  await waitFor(() => kept().some((each) => each.startsWith('.orivon-node.code ')), 30_000)
  expect(kept().filter((each) => !each.includes('whole'))).toEqual([])
}, 400_000)

it('gives it after a reload at any moment', async () => {
  for (let i = 0; i < TIMES; i++) {
    forget()
    await inPage(first, 'setTimeout(() => location.reload(), 0)')
    await pause(700 + 900 * i)
    log('reloaded, kept:', kept().join(', '))
  }
  expect(await answers(first)).toBe(RIGHT)
  expect(kept().filter((each) => each.startsWith('.orivon-node.code ') && !each.includes('whole'))).toEqual([])
}, 600_000)

it('gives it after its tab was closed at any moment and opened again', async () => {
  for (let i = 0; i < TIMES; i++) {
    await close(first)
    forget()
    await visit(first)
    await pause(900 + 1100 * i)
    log('closed and opened, kept:', kept().join(', '))
  }
  expect(await answers(first)).toBe(RIGHT)
}, 600_000)

it('goes on while another site is visited, and is right after going away in its own tab and coming back', async () => {
  await inPage(first, `location.href = 'about:blank'`)
  await close('about:blank')
  await visit(first)
  await pause(2500)
  await clickAddressBarRetrying(chrome, `${second}/`)
  expect(await answers(second)).toBe(RIGHT)
  await clickAddressBarRetrying(chrome, `${first}/`)
  expect(await answers(first)).toBe(RIGHT)
}, 900_000)

it('runs in two sites at once', async () => {
  await close(first)
  await visit(first)
  await visit(second)
  expect(await Promise.all([answers(first), answers(second)])).toEqual([RIGHT, RIGHT])
}, 900_000)

it('is taken over by a second tab of the site when the first closes in the middle', async () => {
  await inPage(first, 'setTimeout(() => location.reload(), 0)')
  await pause(1500)
  await visit(first)
  await pause(1500)
  // The older of the two.
  await app.evaluate(({ webContents }, at) => { webContents.getAllWebContents().find((each) => each.getURL().startsWith(at))?.close() }, first)
  await waitFor(async () => (await said(first)) !== '', 60_000)
  const got = await answers(first)
  if (got !== RIGHT) log('second tab shows', String(await inPage(first, 'document.body.innerText')).slice(0, 800))
  expect(got).toBe(RIGHT)
}, 900_000)

it('is right after the browser was killed or quit while it computes', async () => {
  for (let i = 0; i < TIMES * 2; i++) {
    forget()
    await inPage(first, 'setTimeout(() => location.reload(), 0)')
    await pause(500 + 800 * (i % 8))
    const was = profile
    if (i % 2 === 0) app.process().kill('SIGKILL')
    await closeElectron(app, { keepProfile: true })
    const left = kept()
    log(i % 2 === 0 ? 'killed, kept:' : 'quit, kept:', left.join(', '))
    expect(left.filter((each) => each.startsWith('.orivon-node.code ') && !each.includes('whole'))).toEqual([])
    await launch(was)
    await visit(first)
  }
  expect(await answers(first)).toBe(RIGHT)
  log('at the end, kept:', kept().join(', '))
}, 1_800_000)

it('leaves no code half written where it is interrupted as it writes it', async () => {
  // The tab of the test before: a second one of the site waits until it is closed.
  await close(first)
  await pause(500)
  await visit(first)
  expect(await answers(first)).toBe(RIGHT)
  for (let i = 0; i < TIMES * 3; i++) {
    const how = ['reloaded', 'closed', 'killed'][i % 3] as string
    forget()
    await inPage(first, 'setTimeout(() => location.reload(), 0)')
    // From the moment that the file is there, some milliseconds on.
    const there = Date.now() + 90_000
    while (names().length === 0 && Date.now() < there) await pause(1)
    await pause([0, 5, 15, 40][Math.floor(i / 3) % 4] as number)
    if (how === 'reloaded') await inPage(first, 'location.reload()')
    if (how === 'closed') { await close(first); await pause(500); log('closed, kept:', kept().join(', ')); await visit(first) }
    if (how === 'killed') {
      const was = profile
      app.process().kill('SIGKILL'); await closeElectron(app, { keepProfile: true }); log('killed, kept:', kept().join(', '))
      await launch(was); await visit(first)
    }
    expect(await answers(first)).toBe(RIGHT)
    await waitFor(() => kept().some((each) => each.startsWith('.orivon-node.code ')), 30_000)
    log(how, 'and visited to the end, kept:', kept().join(', '))
    expect(kept().filter((each) => each.startsWith('.orivon-node.code ') && !each.includes('whole'))).toEqual([])
  }
  // What was cut off lies under a name of its own, until a visit a minute later takes it away (clearLeft of the plugin's runtime/code.js).
  log('left over:', names().join(', '))
  await pause(62_000)
  await inPage(first, 'location.reload()')
  expect(await answers(first)).toBe(RIGHT)
  await waitFor(() => names().length === 1, 10_000)
  expect(names()).toEqual(['.orivon-node.code'])
}, 3_600_000)
