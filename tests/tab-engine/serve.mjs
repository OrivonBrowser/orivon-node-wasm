// The engine `tab` of run.py: many programs, one after another, in one page of headless Chromium, over the disk that the tests see.
//   serve.mjs build <folder>                               bundles the page and the disk's side of $NW_HOST into <folder>
//   serve.mjs serve <folder> <disk> <program> <inside>     speaks as ../warm.mjs does: a line of JSON {args, env, cwd} on stdin, output to descriptors 1 and 2, its status, a line, to 3
//   serve.mjs run [--cwd p] [--env K=V]... <disk> <program> <inside> [args]   one program, for a look by hand; ends with its status
// Files and sockets are this process's, reached by the page as a site reaches the browser's: by a message for each call. A page that dies says so on 2 ("the page is gone: ...") and `gone` on 3.
// CHROME names the browser, Electron's program too (then electron-main.cjs opens the page); NW_TAB_FLAGS more of its switches, NW_TAB_JS_FLAGS flags of its V8. NW_TAB_CALLS=1 counts the calls that cross.
// NW_TAB_SANDBOX=1 keeps Chromium's sandbox on, as a visitor has it: a tab then holds 8 GB of what it maps on a computer of 16. Chromium refuses that to root, so
// the browser alone runs as NW_TAB_USER (nwtest) then. A page whose renderer has no limit all the same is an error here, never a run.
// NW_TAB_PAGE=site starts each program as a site does (site.js), where page.js makes the kernel itself.
import { execFileSync, spawn } from 'node:child_process'
import { chownSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, writeSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { constants, tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { answer } from './wire.mjs'

const host = process.env.NW_HOST
const need = createRequire(join(host, 'package.json'))
const CHROME = [process.env.CHROME, '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((path) => path !== undefined && existsSync(path))
// As a site that asks for no more than the shim needs.
const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'"

// A granted site's page has Node's `process`; this much of it is asked before anything starts.
const PROCESS = "globalThis.process ??= { env: {}, versions: {}, argv: [], platform: 'linux', nextTick: (run, ...args) => { queueMicrotask(() => run(...args)) } };"

async function build (folder) {
  mkdirSync(folder, { recursive: true })
  const esbuild = need('esbuild')
  const { buildGuest } = await import(pathToFileURL(join(host, 'src/shim/wasix/tests/support/guest-bundle.mjs')).href)
  const shim = { name: 'shim', setup (on) { on.onResolve({ filter: /^shim:/ }, ({ path }) => ({ path: join(host, 'src/shim', path.slice(5).replace(/\.js$/, '.ts')) })) } }
  const common = { bundle: true, logLevel: 'error', absWorkingDir: host, target: 'es2022' }
  await esbuild.build({ ...common, entryPoints: [fileURLToPath(new URL('./page.js', import.meta.url))], platform: 'browser', format: 'iife', outfile: join(folder, 'page.js'), plugins: [shim], alias: { 'path/posix': join(host, 'src/shim/polyfills/path.ts') }, define: { GUEST: JSON.stringify(await buildGuest(esbuild)), 'process.env.NODE_ENV': '"production"' } })
  const { orivonShimPlugin } = await import(pathToFileURL(join(host, 'src/shim/bundler/index.js')).href)
  await esbuild.build({ ...common, entryPoints: [fileURLToPath(new URL('./site.js', import.meta.url))], platform: 'browser', format: 'iife', outfile: join(folder, 'site.js'), banner: { js: PROCESS }, plugins: [shim, orivonShimPlugin()] })
  await esbuild.build({ ...common, stdin: { contents: "export { createRealDiskFs } from './src/shim/tests/support/real-disk-fs.ts'; export { confined } from './src/shim/tests/support/confined.ts'; export { memberNet } from './src/shim/wasix/tests/support/member-net.ts'", resolveDir: host, loader: 'ts' }, platform: 'node', format: 'esm', outfile: join(folder, 'disk.mjs') })
}

const SANDBOX = process.env.NW_TAB_SANDBOX === '1'
/** Who runs a browser that has its sandbox: the same user, unless that is root. */
const ordinary = () => {
  if (!SANDBOX || process.getuid() !== 0) return {}
  const id = (what) => Number(execFileSync('id', [what, process.env.NW_TAB_USER ?? 'nwtest'], { encoding: 'utf8' }))
  return { uid: id('-u'), gid: id('-g') }
}
/** What this computer lets the renderers of `profile` map: Chromium's sandbox sets it, on Linux. */
const limits = (profile) => readdirSync('/proc').filter((name) => /^\d+$/.test(name)).flatMap((pid) => {
  try {
    const line = readFileSync(`/proc/${pid}/cmdline`, 'utf8')
    return line.includes('--type=renderer') && line.includes(profile) ? [/^Max data size +(\S+)/m.exec(readFileSync(`/proc/${pid}/limits`, 'utf8'))[1]] : []
  } catch { return [] }
})

/** The browser and its one page, over the DevTools protocol. `gone` is called once when the page can answer no more. */
async function openPage (url, { gone, said }) {
  const profile = mkdtempSync(join(tmpdir(), 'nw-tab-'))
  const user = ordinary()
  if (user.uid !== undefined) chownSync(profile, user.uid, user.gid)
  process.once('exit', () => { try { rmSync(profile, { recursive: true, force: true }) } catch {} })
  const flags = [...(process.env.NW_TAB_FLAGS ?? '').split(' ').filter(Boolean), ...(process.env.NW_TAB_JS_FLAGS === undefined ? [] : [`--js-flags=${process.env.NW_TAB_JS_FLAGS}`])]
  const electron = basename(CHROME) === 'electron'
  const child = spawn(CHROME, [...(electron ? [fileURLToPath(new URL('./electron-main.cjs', import.meta.url)), '--ozone-platform=headless'] : ['--headless=new']), ...(SANDBOX ? [] : ['--no-sandbox']), '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--mute-audio', '--no-first-run', '--disable-background-networking', '--disable-extensions', '--disable-component-update', ...flags, ...(electron ? [] : ['about:blank'])], { stdio: ['ignore', 'ignore', 'pipe'], ...user, ...(user.uid === undefined ? {} : { cwd: profile }), env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1', ...(user.uid === undefined ? {} : { HOME: profile, TMPDIR: profile }) } })
  process.once('exit', () => { child.kill() })
  let last = ''
  child.stderr.on('data', (data) => { last = (last + data).slice(-3000) })
  const file = join(profile, 'DevToolsActivePort')
  for (let waited = 0; !existsSync(file) || readFileSync(file, 'utf8').split('\n').length < 2; waited += 50) {
    if (waited > 60000 || child.exitCode !== null) throw new Error(`Chromium did not start: ${last}`)
    await new Promise((resolve) => { setTimeout(resolve, 50) })
  }
  const [port, path] = readFileSync(file, 'utf8').split('\n')
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  const waiting = new Map()
  let next = 0, session
  const send = (method, params = {}, sessionId = session) => new Promise((resolve, reject) => {
    waiting.set(++next, { resolve, reject })
    socket.send(JSON.stringify({ id: next, method, params, ...(sessionId === undefined ? {} : { sessionId }) }))
  })
  const lost = (why) => { const words = last.split('\n').filter((line) => /FATAL|ERROR:.*(crash|memory|terminat)|Check failed|# /i.test(line)).slice(-5).join(' | '); gone(`${why}${words === '' ? ', and Chromium says nothing of it' : `; Chromium's last words: ${words}`}`) }
  child.once('exit', (code, signal) => { lost(`Chromium ended with ${signal ?? code}`) })
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data)
    if (id !== undefined) { const one = waiting.get(id); waiting.delete(id); if (error) one.reject(new Error(error.message)); else one.resolve(result) } else if (method === 'Target.targetCrashed') lost(`its renderer ended: ${params.status} ${params.errorCode}`)
    else if (method === 'Runtime.consoleAPICalled') said(params.args.map((arg) => arg.value ?? arg.description).join(' '))
    else if (method === 'Runtime.exceptionThrown') said(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
  }
  await send('Target.setDiscoverTargets', { discover: true })
  let targetId
  if (!electron) ({ targetId } = await send('Target.createTarget', { url: 'about:blank' }))
  // Electron makes no page for whoever asks from outside: its own script did.
  while (targetId === undefined) targetId = (await send('Target.getTargets')).targetInfos.find(({ type }) => type === 'page')?.targetId
  session = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId
  await send('Runtime.enable')
  await send('Page.enable')
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  await send('Page.navigate', { url })
  const from = Date.now()
  while (!await evaluate('typeof begin === "function" && crossOriginIsolated').catch(() => false)) if (Date.now() - from > 60000) throw new Error('the page did not begin'); else await new Promise((resolve) => { setTimeout(resolve, 20) })
  if (SANDBOX && process.platform === 'linux') { const those = limits(profile); if (those.length === 0 || those.includes('unlimited')) throw new Error(`NW_TAB_SANDBOX=1, and no sandbox: the data a renderer may map is ${those.join(', ') || 'not to be read'}`) }
  return { evaluate, version: (await send('Browser.getVersion', {}, undefined)).product, close: () => { child.removeAllListeners('exit'); child.kill() } }
}

async function engine (folder, disk, program, inside, write) {
  const { createRealDiskFs, confined, memberNet } = await import(pathToFileURL(join(folder, 'disk.mjs')).href)
  const { fs } = (await createRealDiskFs(disk, true)).orivon
  const net = memberNet({ realNames: true })
  const names = (of) => Object.keys(of).filter((name) => typeof of[name] === 'function' && name !== 'readFileSync' && name !== 'userSelected')
  let ended
  const read = (file) => { try { return new Uint8Array(readFileSync(file)) } catch { return undefined } }
  const counts = {}
  const counted = (of, about) => process.env.NW_TAB_CALLS !== '1' ? of : Object.fromEntries(Object.entries(of).map(([name, run]) => [name, typeof run !== 'function' ? run : (...args) => { const key = `${about}.${name}`; counts[key] = (counts[key] ?? 0) + 1; return run(...args) }]))
  const test = {
    write: async (fd, data) => { write(fd, data) },
    // A signal by its name, as Node.js says how a child ended.
    ended: async (status) => { ended?.(typeof status === 'string' ? 128 + constants.signals[status] : status) },
    served: async (path) => { try { return read(confined(disk, join(disk, path))) } catch { return undefined } },
    packaged: async (file) => read(join(host, 'src/shim/wasix/programs', `${file}.gz`))
  }
  const page = readFileSync(join(folder, process.env.NW_TAB_PAGE === 'site' ? 'site.js' : 'page.js'))
  const web = createServer((request, response) => {
    const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Content-Security-Policy': POLICY }
    if (request.url === '/') response.writeHead(200, { ...headers, 'Content-Type': 'text/html' }).end('<!doctype html><title>tests</title><link rel="icon" href="data:,"><script src="/page.js"></script>')
    else if (request.url === '/page.js') response.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }).end(page)
    else if (request.url === '/program') response.writeHead(200, { ...headers, 'Content-Type': 'application/wasm' }).end(readFileSync(program))
    // Where the build of a site lays the shell and the tools that the package brings.
    else if (/^\/orivon-programs\/[\w.-]+\.gz$/.test(request.url) && existsSync(join(host, 'src/shim/wasix/programs', request.url.slice(17)))) response.writeHead(200, headers).end(readFileSync(join(host, 'src/shim/wasix/programs', request.url.slice(17))))
    else response.writeHead(404, headers).end()
  })
  const { WebSocketServer } = need('ws')
  new WebSocketServer({ server: web, perMessageDeflate: false, maxPayload: 2 ** 31 - 1 }).on('connection', (socket) => {
    const mine = answer((bytes) => { if (socket.readyState === 1) socket.send(bytes) }, { fs: counted(fs, 'fs'), net: counted(net, 'net'), test })
    socket.on('message', (data) => { mine.take(new Uint8Array(data.buffer, data.byteOffset, data.length)) })
    socket.on('close', () => { mine.end() })
    socket.on('error', () => {})
  })
  // Any free port, of the ones a Linux gives to those who ask for none: the tests name lower ones.
  await new Promise((resolve) => { web.listen(0, '127.0.0.1', resolve) })
  let gone
  const tab = await openPage(`http://localhost:${web.address().port}/`, { gone: (why) => { gone ??= why; ended?.('gone') }, said: (line) => { write(2, new TextEncoder().encode(`the page: ${line}\n`)) } })
  await tab.evaluate(`ready(${JSON.stringify({ fs: names(fs), net: names(net) })}, ${JSON.stringify(createHash('sha256').update(readFileSync(program)).digest('hex'))}, ${JSON.stringify(inside)})`)
  return {
    tab,
    counts,
    async run ({ args, env, cwd }) {
      const over = new Promise((resolve) => { ended = resolve })
      if (gone === undefined) tab.evaluate(`begin(${JSON.stringify({ path: inside, args: [inside, ...args], env, cwd, pid: 2, parentPid: process.pid, standardTypes: [2, 4, 4] })})`).catch((error) => { if (gone === undefined) { gone = error.message; ended?.('gone') } })
      else ended('gone')
      const status = await over
      ended = undefined
      if (status === 'gone') write(2, new TextEncoder().encode(`\nthe page is gone: ${gone}\n`))
      else await tab.evaluate('end()').catch(() => {})
      return status
    }
  }
}

const to = (fd, data) => { for (let at = 0; at < data.length;) { try { at += writeSync(fd, data, at) } catch (error) { if (error.code !== 'EAGAIN') throw error } } }
const [what, ...rest] = process.argv.slice(2)
if (what === 'build') await build(rest[0])
else if (what === 'serve') {
  const it = await engine(...rest, to)
  const asked = createInterface({ input: process.stdin })
  asked.on('close', () => { it.tab.close(); process.exit(0) })
  writeSync(3, 'ready\n')
  for await (const line of asked) {
    const status = await it.run(JSON.parse(line))
    writeSync(3, `${status}\n`)
  }
} else if (what === 'run') {
  const env = ['PATH=/usr/bin:/bin', 'HOME=/home/nwtest'], options = { cwd: '/' }
  while (rest[0]?.startsWith('--')) { const [flag, value] = rest.splice(0, 2); if (flag === '--env') env.push(value); else options[flag.slice(2)] = value }
  const [disk, program, inside, ...args] = rest
  const folder = mkdtempSync(join(tmpdir(), 'nw-tab-page-'))
  await build(folder)
  const it = await engine(folder, disk, program, inside, to)
  rmSync(folder, { recursive: true })
  const from = Date.now()
  const status = await it.run({ args, env, cwd: options.cwd })
  process.stderr.write(`${it.tab.version}: ${status} after ${Date.now() - from} ms${process.env.NW_TAB_CALLS === '1' ? ` ${JSON.stringify(it.counts)}` : ''}\n`)
  it.tab.close()
  process.exit(status === 'gone' ? 125 : status)
} else { process.stderr.write('serve.mjs build | serve | run\n'); process.exit(64) }
