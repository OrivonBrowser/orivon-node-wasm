// node tests/start/threads.mjs <site's dist> <folder> <arguments of node as JSON>...: runs each in one page, one after another, and writes what every thread of the page did meanwhile,
// <folder>/<run>-<thread>.cpuprofile, up to its first output (the Workers go with the program: let it stay a second): the page, the Worker with the host's kernel, and those the program's threads run in. tests/speed/top.js reads them; names of the program's functions: ship.mjs --names.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { openBrowser } from '../../plugin/test/browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from '../../plugin/test/browser/host.js'

const [dir, to, ...runs] = process.argv.slice(2)
mkdirSync(to, { recursive: true })
const site = await serveSite(dir, await bundlePageOrivon(process.env.NW_HOST)); const host = sockets(); const browser = await openBrowser()
const tab = await browser.page({ onCall: host.onCall })
const threads = new Map([[tab.sessionId, 'page']])
let sampling = false
const begin = async (id) => { await browser.send('Profiler.enable', {}, id); await browser.send('Profiler.setSamplingInterval', { interval: 500 }, id); await browser.send('Profiler.start', {}, id) }
browser.heard.push(({ method, params }) => {
  if (method !== 'Target.attachedToTarget' || params.targetInfo.type !== 'worker') return
  const id = params.sessionId
  threads.set(id, `${threads.size}-${params.targetInfo.title || 'worker'}`.replace(/[^\w-]+/g, '_'))
  const go = async () => { await browser.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, id); if (sampling) await begin(id); await browser.send('Runtime.runIfWaitingForDebugger', {}, id) }
  go().catch((error) => { console.log(`${threads.get(id)}: ${error.message}`) })
})
await browser.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, tab.sessionId)
await tab.goto(site.url); await tab.until('window.nwReady', 60_000)
for (const [run, args] of runs.entries()) {
  sampling = true
  await Promise.all([...threads.keys()].map((id) => begin(id).catch(() => threads.delete(id))))
  const running = tab.evaluate(`nwRun(${args})`)
  await tab.until('window.nwSaid', 60_000)
  sampling = false
  await Promise.all([...threads].map(async ([id, name]) => { try { writeFileSync(join(to, `${run}-${name}.cpuprofile`), JSON.stringify((await browser.send('Profiler.stop', {}, id)).profile)) } catch { threads.delete(id) } }))
  const said = await running
  console.log(run, 'first', said.first?.toFixed(0), 'ended', said.ended.toFixed(0), said.out.trim().slice(0, 500), said.err.slice(0, 300))
}
await browser.close(); site.close(); host.close(); process.exit()
