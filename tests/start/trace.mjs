// node tests/start/trace.mjs <site's dist> <arguments of node as JSON>...: runs each in one page, one after another, and prints what the engine itself did meanwhile on each thread, by its trace events:
// how often, how many milliseconds. EVENTS=<path> keeps those of each run, <path><run>.json. `wasm.CompileLazy` is a function compiled as it was first called.
import { writeFileSync } from 'node:fs'
import { openBrowser } from '../../plugin/test/browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from '../../plugin/test/browser/host.js'

const [dir, ...runs] = process.argv.slice(2)
const site = await serveSite(dir, await bundlePageOrivon(process.env.NW_HOST)); const host = sockets(); const browser = await openBrowser()
const tab = await browser.page({ onCall: host.onCall })
await tab.goto(site.url); await tab.until('window.nwReady', 60_000)
let events; let over
browser.heard.push(({ method, params }) => { if (method === 'Tracing.dataCollected') events.push(...params.value); else if (method === 'Tracing.tracingComplete') over() })
for (const [run, args] of runs.entries()) {
  events = []
  await browser.send('Tracing.start', { categories: 'v8,v8.wasm,v8.compile,devtools.timeline,v8.wasm.detailed,disabled-by-default-v8.wasm.detailed,disabled-by-default-v8.gc,__metadata', transferMode: 'ReportEvents' })
  const said = await tab.evaluate(`nwRun(${args})`)
  const done = new Promise((resolve) => { over = resolve })
  await browser.send('Tracing.end'); await done
  console.log(`-- ${run}: first ${said.first?.toFixed(0)} ended ${said.ended.toFixed(0)} ${said.out.trim().slice(0, 500)} ${said.err.slice(0, 300)}`)
  if (process.env.EVENTS) writeFileSync(`${process.env.EVENTS}${run}.json`, JSON.stringify(events))
  const names = new Map(events.filter(({ name }) => name === 'thread_name').map(({ pid, tid, args }) => [`${pid}:${tid}`, args.name]))
  const sums = new Map()
  for (const { name, pid, tid, dur } of events) {
    if (dur === undefined) continue
    const key = `${names.get(`${pid}:${tid}`) ?? ''} ${tid}\t${name}`
    const at = sums.get(key) ?? { count: 0, ms: 0 }
    at.count++; at.ms += dur / 1000; sums.set(key, at)
  }
  for (const [key, { count, ms }] of [...sums].sort((a, b) => b[1].ms - a[1].ms).slice(0, Number(process.env.LINES ?? 24))) console.log(`${ms.toFixed(1).padStart(9)} ms ${String(count).padStart(6)}  ${key}`)
}

await browser.close(); site.close(); host.close(); process.exit()
