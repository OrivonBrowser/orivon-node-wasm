// Real small projects built by the SDK and opened headless: the plugin's files, the program's view of them, and the page
// over its port. The program is the stand-in (standin.c); native Node runs each project too, so they are real ones.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { PAPERS } from '../lib/program.js'
import { CHROME, openBrowser } from './browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from './browser/host.js'
import { SHIM, build, install, linkTools, missing, project } from './support.js'

const skip = missing() || (CHROME === undefined ? 'no Chrome: set CHROME' : false)

const site = (dir) => JSON.parse(readFileSync(join(dir, 'dist-orivon/orivon-plugins/orivon-node-wasm/node.json'), 'utf8'))
/** Every path of the project the site ships, as the program has it. */
const pathsOf = (dir) => { const { node, project } = site(dir); return [...node.archives.flatMap((one) => one.files), ...node.files, ...project.packs.flatMap((one) => one.files).map((file) => ({ path: `/orivon/app/${file.path}` }))].map((file) => file.path) }
const manifest = (dir) => JSON.parse(readFileSync(join(dir, 'dist-orivon/.well-known/orivon.json'), 'utf8'))

/** The project run by this computer's own Node until `port` answers, what it then serves. */
async function native (dir, args, port) {
  const child = spawn(process.execPath, args, { cwd: dir, stdio: 'pipe' })
  try {
    for (let tried = 0; tried < 100; tried++) {
      try { return await (await fetch(`http://127.0.0.1:${port}/`)).text() } catch { await new Promise((done) => setTimeout(done, 100)) }
    }
    throw new Error('native Node did not listen')
  } finally {
    child.kill()
    await new Promise((done) => child.on('exit', done))
  }
}

describe('a built project opened headless', { skip }, () => {
  let pageOrivon
  let browser
  before(async () => {
    pageOrivon = await bundlePageOrivon(SHIM)
    browser = await openBrowser()
  })
  after(async () => { await browser?.close() })

  /** Opens the built site, hands the tab to `check`, then closes it. */
  async function opened (dir, check) {
    const served = await serveSite(join(dir, 'dist-orivon'), pageOrivon)
    const host = sockets()
    const tab = await browser.page({ onCall: host.onCall })
    try {
      await tab.goto(served.url)
      await check(tab, served)
    } finally {
      await tab.close()
      served.close()
      host.close()
    }
  }
  const text = (tab) => tab.evaluate('document.querySelector("pre").textContent')
  const printed = (tab, what) => tab.until(`document.querySelector("pre")?.textContent.includes(${JSON.stringify(what)})`)
  const viewAt = (tab, port) => tab.until(`document.querySelector("webview")?.dataset.url === "http://127.0.0.1:${port}/"`)

  it('plain http, with no orivon.json and no page: ships the folder without .env, keeps what is written, shows the page over the port', { timeout: 120000 }, async () => {
    const dir = project('http')
    linkTools(dir)
    const out = build(dir)
    assert.match(out, /\.env\.local: left out/)
    assert.ok(!pathsOf(dir).some((path) => path.includes('.env')))
    assert.ok(pathsOf(dir).includes('/orivon/app/server.js'))
    assert.deepEqual(manifest(dir).capabilities.net.tcp, { listen: { local: ['3000'] } })
    assert.equal(manifest(dir).crossOriginIsolated, true)
    await opened(dir, async (tab) => {
      await viewAt(tab, 3000)
      const shown = await text(tab)
      for (const line of ['serving', '<h1>plain http page</h1>', 'one', 'PORT=(unset)', 'listening on http://localhost:3000']) assert.ok(shown.includes(line), `${line}\n${shown}`)
      assert.match(await (await fetch('http://127.0.0.1:3000/')).text(), /plain http page/)
    })
    assert.match(await native(dir, ['server.js'], 3000), /plain http page/)
  })

  it('Express: node_modules ships, orivon.ignore and the build tools do not', { timeout: 300000 }, async (t) => {
    const dir = project('express')
    if (!install(dir)) return t.skip('npm could not install express')
    linkTools(dir)
    build(dir)
    const paths = pathsOf(dir)
    assert.ok(paths.includes('/orivon/app/node_modules/express/package.json'))
    assert.ok(!paths.some((path) => path.includes('/notes/')))
    assert.ok(!paths.some((path) => /\/orivon-(?:sdk|node-wasm)\//.test(path)))
    const files = readdirSync(join(dir, 'node_modules/express'), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).length
    await opened(dir, async (tab) => {
      await viewAt(tab, 3100)
      const shown = await text(tab)
      assert.ok(shown.includes(`/orivon/app/node_modules/express: ${files} files`), shown)
      assert.ok(shown.includes('<h1>express page</h1>'), shown)
    })
    assert.match(await native(dir, ['app.js'], 3100), /express page/)
  })

  it('a command-line program: its arguments, a line typed into the console, its exit code', { timeout: 120000 }, async () => {
    const dir = project('cli')
    linkTools(dir)
    build(dir)
    const shipped = readdirSync(join(dir, 'dist-orivon/orivon-plugins/orivon-node-wasm'))
    assert.deepEqual(PAPERS.filter((name) => !shipped.includes(name)), [])
    await opened(dir, async (tab) => {
      await printed(tab, 'say something')
      assert.equal(await tab.evaluate('document.querySelector("a[data-orivon-source]")?.getAttribute("href")'), '/orivon-plugins/orivon-node-wasm/SOURCE.txt')
      const shown = await text(tab)
      assert.ok(shown.includes('argv[1]=/orivon/app/greet.js'), shown)
      assert.ok(shown.includes('argv[3]=the tab'), shown)
      await tab.evaluate('const i = document.querySelector("input"); i.value = "typed here"; i.form.requestSubmit()')
      await printed(tab, 'read: typed here')
      await printed(tab, 'The program ended with code 3.')
      assert.equal(await tab.evaluate('document.querySelector("form button").hidden'), false)
    })
    assert.equal(manifest(dir).capabilities.net.tcp, undefined)
  })

  it('a WebSocket server: listens and is shown', { timeout: 120000 }, async () => {
    const dir = project('websocket')
    linkTools(dir)
    build(dir)
    await opened(dir, async (tab) => {
      await viewAt(tab, 3200)
      assert.ok((await text(tab)).includes('websocket server'))
    })
    const child = spawn(process.execPath, ['ws.js'], { cwd: dir, stdio: 'pipe' })
    try {
      await new Promise((done) => child.stdout.on('data', done))
      const socket = new WebSocket('ws://127.0.0.1:3200/')
      await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
      socket.send('echo this')
      assert.equal(await new Promise((done) => { socket.onmessage = ({ data }) => done(data) }), 'echo this')
      socket.close()
    } finally {
      child.kill()
    }
  })
})
