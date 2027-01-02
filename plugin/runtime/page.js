// The page's side, what `import ... from 'orivon-node'` gives: says to the page that `node` is the program the site ships, puts
// the project's own files into the site's storage, and starts it. `showNode` is a whole page for it: what happens in one line,
// then the program's own pages. The host tells when a port is listened on, so the page dials none and asks for no permission to.
import fs from 'fs/promises'
import { prepareProgram, setProgram, startProgram } from 'orivon-node-shim/programs'
import { clearLeft, codeFiles, readCode } from './code.js'
import { hex, install } from './install.js'
import { buildView } from './view.js'
import { amount, declares, diedLastTime, ended, noRoom, portTaken, refused, saysNoRoom, saysRefused } from './words.js'

const BASE = '/orivon-plugins/orivon-node-wasm/'
const HOME = '/orivon/app'
// Not the project's folder, which tools do not take for a project where it is somebody's home. It is empty at each visit.
const PERSON = '/tmp'

/** The bytes at an address of the plugin's folder, or at several one after another; of a gzip copy, what it holds. */
async function fetched (url, sha256, gzip = false) {
  const parts = await Promise.all([url].flat().map(async (part) => {
    const answer = await fetch(BASE + part)
    if (!answer.ok) throw new Error(`${part}: the site answered ${answer.status}`)
    return new Uint8Array(await answer.arrayBuffer())
  }))
  let bytes = parts.length === 1 ? parts[0] : new Uint8Array(await new Blob(parts).arrayBuffer())
  // A host that names the encoding has had the browser unpack it already.
  if (gzip && bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  if (sha256 !== undefined && await hex(bytes) !== sha256) throw new Error(`${url} is not the file the site was built with: its SHA-256 differs`)
  return bytes
}

const alone = (name, run) => navigator.locks === undefined ? run() : navigator.locks.request(name, run)

/**
 * A link to where the source of node.wasm is and under what terms, which whoever gives the program out has to show. A page
 * that shows its own marks it `data-orivon-source` and keeps this one away.
 */
function sourceLink () {
  const body = globalThis.document?.body
  if (body === undefined || body === null || document.querySelector('[data-orivon-source]') !== null) return
  const link = document.createElement('a')
  Object.assign(link, { href: `${BASE}SOURCE.txt`, target: '_blank', rel: 'license', textContent: 'Source and licences' })
  link.setAttribute('data-orivon-source', '')
  link.style.cssText = 'position:fixed;left:6px;bottom:4px;z-index:3;font:11px system-ui;color:GrayText;background:Canvas;padding:1px 4px'
  body.append(link)
}

let reading
/** What `node.json` of the site says, read once for the page. */
function read () {
  reading ??= fetched('node.json').then(async (bytes) => ({ ...JSON.parse(new TextDecoder().decode(bytes)), build: await hex(bytes) })).catch((error) => { reading = undefined; throw error })
  return reading
}

let loading
/** `node.json` of the site: read, `node` set and the project's files in place, once for the page. `happens(text, part)` hears of the latter. */
export function load (happens = () => {}) {
  sourceLink()
  loading ??= (async () => {
    // Asked for beside `node.json`: nothing else is of any use before that is here.
    const kept = readCode(fs, HOME)
    const site = await read()
    const code = await codeFiles(kept, site.build, HOME)
    site.loads += code.size
    const at = (url) => Array.isArray(url) ? url.map((part) => BASE + part) : BASE + url
    const placed = (list) => list.map((one) => ({
      ...one,
      ...(one.url === undefined ? {} : { url: at(one.url) }),
      ...(one.pieces === undefined ? {} : { pieces: { ...one.pieces, parts: one.pieces.parts.map((part) => ({ ...part, url: at(part.url) })) } })
    }))
    const { gzip, env, ...node } = site.node
    setProgram('node', {
      ...node,
      url: at(node.url),
      ...(gzip === undefined ? {} : { gzip: at(gzip) }),
      files: [...placed(node.files), ...code.files],
      packs: placed(node.packs),
      archives: placed(node.archives),
      env: { HOME: PERSON, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', USER: 'orivon', ...env }
    })
    await alone('orivon-node-files', () => install(site.project, {
      fs,
      home: HOME,
      fetched,
      // Node.js is read and compiled meanwhile. What fails here is asked for again by the start, which says why.
      begins: () => { prepareProgram('node').catch(() => {}) },
      placed: (done, all) => { happens(`Putting its files in place: ${done} of ${all}`, done / all) }
    }))
    void clearLeft(fs, HOME)
    return site
  })().catch((error) => { loading = undefined; throw error })
  return loading
}

/**
 * Node.js with `args`, as `child_process.spawn` answers it, with the events the host adds (orivon-shim, src/shim/child-process/README.md). Without `args` the project's own start. `env` is added to the
 * start's own, `cwd` is the project's folder unless given. Once it answered, `spawn`, `exec` and `fork` of the page's own
 * `child_process` start `node`, `npm` and `npx` too.
 */
export async function spawnNode (args, options = {}) {
  const site = await load()
  return startProgram('node', args ?? site.start.args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    ...options,
    cwd: options.cwd ?? HOME,
    env: { ...site.start.env, ...options.env }
  })
}

const PORT_IN_TEXT = /(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})/g
/** A program may take a port for a moment to see whether it is free, and says where its page is just after it listens. */
const SETTLE_MS = 100
/** How long the project's page stays once its server has closed: one that starts anew listens again before, and its page goes on. */
const CLOSED_MS = 5000
const VISIT = 'orivon-node-visit'

/**
 * Whether the visit before this one, in this tab, ended with its program running and the page not told: the tab was ended. Kept for the tab alone, which
 * forgets it when it is closed and when the browser is: a browser that is quit or killed tells no page either, and nothing went wrong in this one.
 */
function endedBefore () {
  try { return sessionStorage.getItem(VISIT) === 'running' } catch { return false }
}
function visit (running) {
  try { if (running) sessionStorage.setItem(VISIT, 'running'); else sessionStorage.removeItem(VISIT) } catch {}
}

const lastLine = (text) => text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').split('\n').findLast((line) => line.trim() !== '')
/** Once `child` has ended, and given its ports back. */
const over = (child) => new Promise((done) => { child.once('close', done); setTimeout(done, 3000); child.kill('SIGKILL') })

/** Whether the site was let show pages of this computer. */
const mayShow = async () => (await globalThis.orivon?.app?.grants?.().catch(() => undefined))?.some(({ capability }) => capability === 'web.embed') ?? true

/** The servers the site's manifest names. */
const servers = async () => (await globalThis.orivon?.app?.manifest?.().catch(() => undefined))?.capabilities?.net?.tcp?.connect ?? []

/**
 * The whole page: a line that says what happens while the project starts, its own pages over the whole tab once one of its ports
 * is listened on, and its console a button away. One tab of the site runs the program, since its files are locked while it runs.
 */
export function showNode ({ root = document.body, console: showConsole = true } = {}) {
  let child
  let run = 0
  let element
  let name = 'This project'
  const view = buildView(root, {
    hasConsole: showConsole,
    typed: (text) => { child?.stdin.write(text); view.say(text) },
    again: () => { begin() }
  })

  /**
   * Lets go of the project's page. A server that was told to close ends when its last connection does (a WebSocket, a stream of
   * events), and this page's are the ones nobody else would close.
   */
  async function leave () {
    if (element === undefined) return
    delete element.dataset.url
    view.show('start')
    await element.loadURL('about:blank').catch(() => {})
  }

  /** The program's page at `port`, over the whole tab; false where nobody listens there any more. */
  async function show (port) {
    const url = `http://127.0.0.1:${port}/`
    // Without the permission a `<webview>` is an element that never loads anything, and says nothing of it.
    if (!await mayShow()) {
      view.problem(refused.show(name, port))
      return true
    }
    const attached = element !== undefined
    if (!attached) {
      element = document.createElement('webview')
      element.setAttribute('src', 'about:blank')
      element.addEventListener('page-title-updated', (event) => { if (event.title) document.title = event.title })
    }
    element.dataset.url = url
    if (!attached) {
      // Before the element is attached there is nothing to call. It loads under the line.
      const ready = new Promise((done) => { element.addEventListener('did-finish-load', done, { once: true }) })
      view.page.append(element)
      await ready
    }
    try { await element.loadURL(url) } catch (error) {
      if (error.message.includes('ERR_CONNECTION_REFUSED')) { delete element.dataset.url; return false }
      // A page that goes elsewhere while it loads is no failure.
      if (!error.message.includes('ERR_ABORTED')) {
        delete element.dataset.url
        view.say(`the page at ${url} did not load: ${error.message}\n`, 'err')
        view.problem(refused.show(name, port))
        return true
      }
    }
    view.show('page')
    return true
  }

  async function begin () {
    const mine = ++run
    const before = child
    child = undefined
    view.clear()
    view.ended(false)
    view.show('start')
    view.console(false)
    view.happens(`Starting ${name === 'This project' ? '' : name}`.trimEnd())
    if (before !== undefined && before.exitCode === null && before.signalCode === null) await over(before)
    const died = endedBefore()
    const seen = new Set()
    const news = []
    const told = new Set()
    const live = new Map()
    let site
    let timer
    let closing
    let showing = false
    /** The port whose page is shown. */
    let shown
    /** The first of the project's ports that its programs listen on, those it printed before the others. */
    const settle = () => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        if (mine !== run || showing) return
        const port = [...site.ports.filter((one) => seen.has(one)), ...site.ports].find((one) => live.get(one)?.outside)
        if (port === undefined) return
        showing = true
        shown = port
        showing = await show(port)
      }, SETTLE_MS)
    }
    const failed = (message, words, kind = 'err') => {
      if (mine !== run) return
      run++
      visit(false)
      view.say(`${words}\n`, kind)
      view.ended(true)
      // A program with no page of its own is its console, where it says how it went.
      if (site?.ports.length === 0 && showConsole) view.console(true, true)
      else view.problem(message)
    }
    try {
      // Its name first: what goes wrong with its files is said of it.
      site = await read()
      name = site.name
      document.title = name
      await load((words, part) => { if (mine === run) view.happens(words, part) })
      child = await spawnNode()
    } catch (error) {
      const words = `Node did not start: ${error.message}`
      failed(saysNoRoom(error) ? noRoom(name) : saysRefused(error) ? refused.files(name) : { title: `${name} could not start`, text: error.message }, words)
      return
    }
    if (mine !== run) { child.kill('SIGKILL'); return }
    visit(true)
    if (died) view.notice(diedLastTime(name))
    let failure
    let printed = false
    child.on('loading', ({ loaded }) => { if (!printed && mine === run) view.happens(`Loading ${amount(loaded, site.loads)}`, loaded / site.loads) })
    child.on('spawn', () => { if (!printed && mine === run) view.happens(`Starting ${name}`) })
    child.on('error', (error) => { failure = error.message })
    child.on('close', (code, signal) => {
      if (failure !== undefined) failed({ title: `${name} could not start`, text: failure }, `Node did not start: ${failure}`)
      else failed({ ...ended({ name, ports: site.ports, code, signal, news, last: view.last(40) }), last: view.last(12) }, signal === null ? `The program ended with code ${code}.` : `The program was ended by ${signal}.`, code === 0 ? 'out' : 'err')
    })
    child.on('listening', (at) => {
      if (mine !== run) return
      live.set(at.port, at)
      if (at.port === shown) clearTimeout(closing)
      if (site.ports.includes(at.port)) {
        if (at.outside) settle()
        else view.problem(refused.port(name, at.port))
      } else if (at.outside) view.say(`Port ${at.port} is listened on, and this page shows it to nobody: name it in orivon.json as plugins["orivon-node-wasm"].port.\n`, 'err')
    })
    child.on('unlistening', ({ port }) => {
      live.delete(port)
      if (port !== shown || mine !== run) return
      clearTimeout(closing)
      closing = setTimeout(async () => {
        if (mine !== run || !showing || live.has(port)) return
        view.happens(`${name} has closed its server. Its page comes back when it opens one.`)
        await leave()
        showing = false
        settle()
      }, CLOSED_MS)
    })
    child.on('refused', async (what) => {
      news.push(what)
      const { syscall, address, port, code } = what
      const at = port === undefined ? address : `${address}:${port}`
      if (told.has(`${syscall} ${at}`) || mine !== run) return
      told.add(`${syscall} ${at}`)
      if (syscall === 'listen') {
        view.say(code === 'EADDRINUSE'
          ? `Port ${port} is in use by another program on this computer, perhaps a site in another tab: this program cannot listen on it.\n`
          : `This site may not listen on port ${port}${site.ports.includes(port) ? '' : ', which it does not ask for: name it in orivon.json as plugins["orivon-node-wasm"].port'}.\n`, 'err')
        // One that goes on without it, as one that tries the next port does, has its reason said all the same.
        if (code === 'EADDRINUSE' && site.ports.includes(port)) setTimeout(() => { if (mine === run && !showing) view.problem(portTaken(name, port)) }, 1500)
        return
      }
      const declared = declares(await servers(), address, port)
      view.say(`This site may not connect to ${at}${declared ? '' : ', which it does not ask for: name it in orivon.json as plugins["orivon-node-wasm"].connect'}.\n`, 'err')
      if (mine === run && !told.has(address)) { told.add(address); view.notice(refused.server(name, address, declared)) }
    })
    for (const [stream, kind] of [['stdout', 'out'], ['stderr', 'err']]) {
      child[stream].setEncoding('utf8')
      child[stream].on('data', (text) => {
        for (const match of text.matchAll(PORT_IN_TEXT)) seen.add(Number(match[1]))
        view.say(text, kind)
        console[kind === 'err' ? 'warn' : 'log'](text.replace(/\n$/, ''))
        if (mine !== run) return
        if (!printed && site.ports.length === 0) view.console(true, true)
        printed = true
        const said = lastLine(text)
        if (said !== undefined) view.happens(said)
      })
    }
    child.stdin.on('error', () => {})
  }

  addEventListener('pagehide', () => { visit(false) })
  if (navigator.locks === undefined) begin()
  else {
    navigator.locks.request('orivon-node', { ifAvailable: true }, async (lock) => {
      if (lock === null) {
        view.happens('This site already runs in another tab. It starts here when that tab is closed.')
        view.say('This site already runs in another tab. It starts here when that tab is closed.\n')
        await navigator.locks.request('orivon-node', async () => { await begin(); await new Promise(() => {}) })
        return
      }
      await begin()
      await new Promise(() => {})
    })
  }
}
