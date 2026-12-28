// node test/open.mjs <built site folder> [--get <path>]... [--run <command line>] [--until <text>] [--ms <most>]: opens the site headless, says when its first
// output came and when its port answered, asks the program for each path, runs the command line beside it, and prints what the console shows. Ends with 1 where
// the text or the port never came.
import { spawn } from 'node:child_process'
import { openBrowser } from './browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from './browser/host.js'

const [dir, ...rest] = process.argv.slice(2)
const all = (name) => rest.flatMap((one, i) => (one === `--${name}` ? [rest[i + 1]] : []))
const gets = all('get')
const [text] = all('until')
const most = Number(all('ms')[0] ?? 90000)

const site = await serveSite(dir, await bundlePageOrivon(process.env.ORIVON_SHIM_ROOT))
const host = sockets()
const browser = await openBrowser()
const tab = await browser.page({ onCall: host.onCall })
const shown = () => tab.evaluate('document.querySelector("pre")?.textContent ?? ""').catch(() => '')
const from = Date.now()
await tab.goto(site.url)
let first
let port
let ok = false
while (Date.now() - from < most) {
  await new Promise((done) => setTimeout(done, 100))
  const now = await shown()
  if (first === undefined && now.replace('Starting...\n', '') !== '') first = Date.now() - from
  port = await tab.evaluate('document.querySelector("webview")?.dataset.url').catch(() => undefined)
  const ended = /\nThe program (?:ended|was ended)|Node did not start/.test(now)
  if (text !== undefined ? now.includes(text) : port !== undefined) { ok = true; break }
  if (ended) { ok = text === undefined && gets.length === 0 && now.includes('ended with code 0'); break }
}
console.log(`first output ${first} ms, ${ok ? 'there' : 'NOT there'} after ${Date.now() - from} ms${port === undefined ? '' : `, ${port}`}`)
for (const path of gets) {
  try {
    const answer = await fetch(new URL(path, port), { signal: AbortSignal.timeout(30000) })
    console.log(`GET ${path}: ${answer.status} ${(await answer.text()).replace(/\s+/g, ' ').slice(0, 300)}`)
  } catch (error) { ok = false; console.log(`GET ${path}: ${error.message} ${error.cause?.message ?? ''}`) }
}
for (const line of all('run')) if (await new Promise((done) => spawn(line, { shell: true, stdio: 'inherit' }).on('close', done)) !== 0) ok = false
await new Promise((done) => setTimeout(done, 300))
console.log(await shown())
const own = tab.log.filter((line) => /^(?:exception|error|orivon)/.test(line) && !line.includes('favicon'))
if (own.length > 0) console.log(`--- the page's console\n${own.join('\n').slice(0, 4000)}`)
await browser.close()
site.close()
host.close()
process.exit(ok ? 0 : 1)
