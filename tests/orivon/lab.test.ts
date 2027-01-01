// Orivon with the site of the browser's e2e-node-compilers.test.ts open, driven over HTTP on 127.0.0.1:$LAB_PORT (4790) by serve.mjs, by a script or by hand. lab.sh starts it: it copies this file into
// the browser's test/node-runtime/ as lab.local.test.ts, where it is never committed.
//   POST /start {program, args, env, cwd, limit}: one program in the site's tab, answered once it ended as {code, out, err, ms}; the caller that goes away ends it. A tab that died says {code: "gone"} and is opened anew.
//   POST /eval[?tab=n]: JavaScript of the page; POST /main: of the browser's own process, `electron` in it; GET /tab: another tab of the site, its number; /reload[?tab=n], /close?tab=n, /mem, /quit
// LAB_SANDBOX=1 has Chromium's sandbox on, as a person has it. LAB_INFO names a file that is written once all is ready: the port, and the folder that holds the site's files. LAB_PROFILE_KEEP=1 keeps the profile; /restart quits the browser and starts it on the same profile.
import { readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { it } from 'vitest'
import type { ElectronApplication, Page } from 'playwright'
import { closeElectron, launchElectron } from '../support/launch-electron.mjs'
import { findChrome, HERMETIC_RESOLVER } from '../support/smoke-helpers.mjs'
import { navigateToFixture, waitForPageGlobal } from '../support/e2e-helpers.js'
import { serveApp } from './pinned-app.js'
import { LAB_CAPABILITIES, LAB_GRANTS, LAB_TITLE, labSite } from './node-program/lab.js'

const ORIGIN = 'https://node-compilers-e2e.orivon.test'
const PORT = Number(process.env['LAB_PORT'] ?? 4790)
const sandbox = process.env['LAB_SANDBOX'] === '1'
const args = [HERMETIC_RESOLVER, ...(process.env['LAB_ARGS'] ?? '').split(' ').filter((each) => each !== '')]

it('answers', async () => {
  const files = await labSite({ programs: process.env['ORIVON_NODE_PROGRAMS']!, page: fileURLToPath(new URL('./node-compilers-entry.ts', import.meta.url)), list: { files: { 'made.txt': 'by the lab' }, runs: [] } })
  let app: ElectronApplication = await launchElectron({ appPath: '.', args, sandbox })
  const profile = await app.evaluate(({ app: a }) => a.getPath('userData'))
  console.log(await serveApp(app, ORIGIN, {
    orivonApiVersion: 0, id: 'app.orivon.node-compilers-e2e', name: 'lab', version: '1.0.0', entry: 'index.html', assets: Object.keys(files).filter((path) => path !== '/index.html').map((path) => path.slice(1)), crossOriginIsolated: true, capabilities: LAB_CAPABILITIES
  }, 'fs', files, [], LAB_GRANTS))
  const tabs: Page[] = []
  let deaths = 0
  const open = async (n: number): Promise<void> => {
    const page = n === 0 ? await navigateToFixture(app, `${ORIGIN}/`, LAB_TITLE) as unknown as Page : await (async () => {
      const url = `${ORIGIN}/?${String(n)}-${String(Date.now())}`
      await tabs[0]!.evaluate((to) => { window.open(to, '_blank') }, url)
      for (let i = 0; i < 300; i++) { const found = app.windows().find((each) => each.url() === url); if (found !== undefined) return found; await new Promise((resolve) => setTimeout(resolve, 100)) }
      throw new Error('no second tab')
    })()
    page.on('console', (message) => { console.log(`TAB ${String(n)}`, message.text().slice(0, 500)) })
    page.on('crash', () => { deaths++; opening ??= again(n).finally(() => { opening = undefined }); console.log(`TAB ${String(n)} CRASHED`) })
    await waitForPageGlobal(page as never, 'lab')
    tabs[n] = page
  }
  let opening: Promise<void> | undefined
  /** A new tab in the place of one whose process is gone: Playwright hears nothing more of that one. */
  const again = async (n: number): Promise<void> => {
    // The new one first: a window without a tab ends the browser.
    await findChrome(app).click('#new-tab')
    await app.evaluate(({ webContents }) => { for (const each of webContents.getAllWebContents()) if (each.isCrashed()) each.close() })
    await open(n)
  }
  await open(0)
  await tabs[0]!.evaluate(async () => { const { lab } = globalThis as never as { lab: { put: (files: object) => Promise<number>, programs: () => Promise<void> } }; await lab.put({ 'made.txt': 'by the lab' }); await lab.programs() })
  /** `work` in the tab, or 'gone' where the tab dies meanwhile: the next that comes has a new one. */
  const inTab = async (n: number, work: (page: Page) => Promise<unknown>): Promise<unknown> => {
    await opening
    const page = tabs[n]!
    let died = (): void => {}
    const gone = new Promise((resolve) => { died = () => { resolve('gone') }; page.once('crash', died) })
    try {
      const got = await Promise.race([work(page).catch(async (error: Error) => { if (error.message.includes('crashed')) return 'gone'; throw error }), gone])
      if (got === 'gone') await opening
      return got
    } finally { page.off('crash', died) }
  }
  let count = 0
  await new Promise<void>((quit) => {
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://x')
      const n = Number(url.searchParams.get('tab') ?? 0)
      let body = ''
      request.setEncoding('utf8').on('data', (part) => { body += part })
      request.on('end', () => {
        const go = async (): Promise<unknown> => {
          switch (url.pathname) {
            case '/start': {
              const name = `r${String(++count)}`
              let over = false
              response.on('close', () => { if (!over) void tabs[n]!.evaluate((it) => (globalThis as never as { lab: { kill: (name: string) => boolean } }).lab.kill(it), name).catch(() => {}) })
              const said = await inTab(n, async (page) => await page.evaluate(async ([what, it]) => await (globalThis as never as { lab: { start: (what: unknown, name: string) => Promise<unknown> } }).lab.start(what, it as string), [JSON.parse(body), name] as const))
              over = true
              return said === 'gone' ? { code: 'gone', out: '', err: '\nthe page is gone\n', ms: 0 } : said
            }
            case '/eval': return await inTab(n, async (page) => await page.evaluate(`(async () => { ${body} })()`))
            case '/main': return await app.evaluate(async (electron, code) => await (new Function('electron', `return (async () => { ${code} })()`) as (it: unknown) => Promise<unknown>)(electron), body)
            case '/tab': { await open(tabs.length); return tabs.length - 1 }
            case '/close': await tabs[n]!.close(); return 'ok'
            case '/reload': await tabs[n]!.reload(); await waitForPageGlobal(tabs[n] as never, 'lab'); return 'ok'
            case '/mem': return { deaths, tabs: app.windows().map((page) => page.url()), processes: await app.evaluate(({ app: a }) => a.getAppMetrics().map((m) => ({ pid: m.pid, type: m.type, mb: Math.round(m.memory.workingSetSize / 1024), cpu: Math.round(m.cpu.percentCPUUsage) }))) }
            case '/restart': {
              if (url.searchParams.has('kill')) { app.process().kill('SIGKILL'); await new Promise((resolve) => setTimeout(resolve, 1500)) }
              await closeElectron(app, { keepProfile: true }).catch((error: Error) => { console.log('closing:', error.message) })
              app = await launchElectron({ appPath: '.', args, sandbox, reuseProfile: profile })
              tabs.length = 0; await open(0); return 'ok'
            }
            case '/quit': server.close(); quit(); return 'bye'
            default: throw new Error('no such request')
          }
        }
        go().then((value) => { response.end(`${typeof value === 'string' ? value : JSON.stringify(value)}\n`) }, (error: Error) => { response.statusCode = 500; response.end(`${String(error.stack ?? error)}\n`) })
      })
    })
    server.requestTimeout = 0; server.timeout = 0
    server.listen(PORT, '127.0.0.1', () => {
      const all = join(profile, 'app-data')
      const mine = readdirSync(all).find((name) => { try { return readdirSync(join(all, name, 'files')).includes('made.txt') } catch { return false } })
      if (process.env['LAB_INFO'] !== undefined) writeFileSync(process.env['LAB_INFO'], JSON.stringify({ port: PORT, files: mine === undefined ? '' : join(all, mine, 'files'), profile }))
      console.log('READY')
    })
  })
  await closeElectron(app)
}, 86_400_000)
