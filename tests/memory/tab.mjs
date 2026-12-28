// Programs of Node.js in a tab of headless Chromium, and what the tab holds.
//   node tab.mjs server <port> <seconds> [<requests a second>]   server.js in a tab, asked by load.mjs from outside; a line each minute
//   node tab.mjs kids <n> [<seconds idle>]                       a program, then n idle ones that it starts: what each further one costs
//   node tab.mjs run <file.js> [args]                            a program of tests/memory
// NODE_WASM and NODE_ICU name the program (as a site ships it) and its language data, NW_HOST the host. SITE is a new folder for the site.
import { createHash } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { copyFileSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openBrowser } from '../../plugin/test/browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from '../../plugin/test/browser/host.js'

const here = fileURLToPath(new URL('.', import.meta.url)); const host = process.env.NW_HOST; const folder = process.env.SITE ?? `/tmp/node-memory-tab-${process.pid}`
const { orivonShimPlugin } = await import(join(host, 'src/shim/bundler/index.js'))
const esbuild = createRequire(join(host, 'package.json'))('esbuild')
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

mkdirSync(join(folder, 'orivon-programs'), { recursive: true })
await esbuild.build({
  stdin: { contents: readFileSync(join(here, 'page.js'), 'utf8'), resolveDir: host }, bundle: true, platform: 'browser', format: 'esm', outfile: join(folder, 'app.js'), plugins: [orivonShimPlugin()], logLevel: 'error', absWorkingDir: host
})
const put = (from, name) => { rmSync(join(folder, name), { force: true }); try { linkSync(from, join(folder, name)) } catch { copyFileSync(from, join(folder, name)) }; return { url: `/${name}`, sha256: digest(readFileSync(from)) } }
const program = put(process.env.NODE_WASM, 'node.wasm'); const icu = put(process.env.NODE_ICU, 'icudt.dat')
const scripts = readdirSync(here).filter((name) => name.endsWith('.js')).map((name) => ({ name, bytes: readFileSync(join(here, name)) }))
const pack = Buffer.concat(scripts.map(({ bytes }) => bytes)); writeFileSync(join(folder, 'pack'), pack)
let offset = 0
const files = scripts.map(({ name, bytes }) => { offset += bytes.length; return { path: `/orivon/app/${name}`, offset: offset - bytes.length, size: bytes.length } })
writeFileSync(join(folder, 'program.json'), JSON.stringify({ ...program, path: '/usr/bin/node', files: [{ path: '/usr/lib/node/icudt.dat', ...icu }], archives: [{ url: '/pack', sha256: digest(pack), files }], env: { NODE_ICU_DATA: '/usr/lib/node' } }))
writeFileSync(join(folder, 'index.html'), '<!doctype html><head><script type="module" src="/app.js"></script></head>')
for (const name of readdirSync(join(host, 'src/shim/wasix/programs'))) copyFileSync(join(host, 'src/shim/wasix/programs', name), join(folder, 'orivon-programs', name))

const site = await serveSite(folder, await bundlePageOrivon(host)); const net = sockets(); const browser = await openBrowser()
const tab = await browser.page({ onCall: net.onCall })
let told = 0
const tell = async () => { for (; told < tab.log.length; told++) console.log(`console: ${tab.log[told]}`); const said = await tab.evaluate('takeSaid()'); if (said !== '') process.stdout.write(said) }
/** The tab's own process: the renderer of this browser that holds the most. */
const renderer = () => {
  const all = execFileSync('ps', ['-eo', 'pid,ppid,rss,args']).toString().split('\n').map((line) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)/.exec(line)).filter(Boolean)
  const below = new Set([String(process.pid)])
  for (let grew = true; grew;) { grew = false; for (const [, pid, parent] of all) if (below.has(parent) && !below.has(pid)) { below.add(pid); grew = true } }
  return all.filter(([, pid, , , args]) => below.has(pid) && args.includes('--type=renderer')).sort((one, other) => other[3] - one[3])[0]
}
const held = () => { const [, pid, , rss] = renderer(); return `tab ${Math.round(rss / 1024)} MB (pid ${pid}, ${readdirSync(`/proc/${pid}/task`).length} threads)` }
const start = async (...args) => await tab.evaluate(`start(${JSON.stringify(args)})`)
const [what, ...rest] = process.argv.slice(2)
let status = 0
try {
  await tab.goto(site.url)
  await tab.until('globalThis.start', 60000)
  if (what === 'server') {
    const [port, seconds, rate = '50'] = rest
    await start('/orivon/app/server.js', port, '60')
    await tab.until('globalThis.said.includes("listening")', 120000)
    const load = spawn(process.execPath, [join(here, 'load.mjs'), port, rate, seconds], { stdio: 'inherit' })
    const ended = new Promise((resolve) => load.on('exit', resolve))
    const watching = setInterval(() => { tell().then(() => { console.log(held()) }, () => {}) }, 60_000)
    status = await ended; clearInterval(watching); await tell(); console.log(held())
  } else if (what === 'kids') {
    const [n, idle = '45'] = rest.map(Number)
    await start('/orivon/app/kids.js', '0'); await sleep(idle * 1000); await tell(); console.log(`one program: ${held()}`)
    await start('/orivon/app/kids.js', String(n)); await tab.until('globalThis.said.split("all up").length > 2', 30000 + n * 15000); await tell(); console.log(`${n + 2} programs: ${held()}`)
    await sleep(idle * 1000); console.log(`${n + 2} programs, ${idle} s later: ${held()}`)
    if (process.env.HOLD) await sleep(Number(process.env.HOLD) * 1000)
  } else {
    await start(`/orivon/app/${rest[0]}`, ...rest.slice(1))
    for (let ended = false; !ended;) { await sleep(5000); ended = await tab.evaluate('running === 0'); await tell(); console.log(held()) }
  }
} catch (error) { status = 1; console.log(error); await tell().catch(() => {}) } finally { await browser.close(); site.close(); net.close(); rmSync(folder, { recursive: true, force: true }) }
process.exit(status)
