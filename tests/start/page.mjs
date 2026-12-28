// node tests/start/page.mjs <times> <site's dist>...: what a start costs in headless Chromium, for each site in turns. A page is opened anew each time: its
// first start of the program, its second, and the scripts beside this file, which the site ships in its app. NW_HOST: the host's checkout.
import { basename, dirname, resolve } from 'node:path'
import { loadavg } from 'node:os'
import { openBrowser } from '../../plugin/test/browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from '../../plugin/test/browser/host.js'

const [times, ...sites] = process.argv.slice(2)
const seen = new Map()
const note = (dir, what, ms) => { const key = `${what}\t${basename(dirname(dirname(resolve(dir))))}`; seen.set(key, [...seen.get(key) ?? [], ms]) }
const orivon = await bundlePageOrivon(process.env.NW_HOST)
for (let time = 0; time < Number(times); time++) {
  for (const dir of time % 2 === 1 ? [...sites].reverse() : sites) {
    const site = await serveSite(dir, orivon); const host = sockets(); const browser = await openBrowser()
    const tab = await browser.page({ onCall: host.onCall })
    await tab.goto(site.url); await tab.until('window.nwReady', 60_000)
    const run = async (...args) => {
      const said = await tab.evaluate(`nwRun(${JSON.stringify(args)}, { env: { N: '3' } })`)
      if (said.code !== 0) throw new Error(`${dir} ${args}: ${JSON.stringify(said)}`)
      return said
    }
    note(dir, 'first start in a page, first output', (await run('-p', '1+1')).first)
    const second = await run('-p', '1+1')
    note(dir, 'second start, first output', second.first); note(dir, 'second start, ended', second.ended)
    const [children, workers] = (await run('child-worker.js')).out.split('\n').map((line) => (line.match(/\d+/g) ?? []).map(Number))
    note(dir, 'child', children[1]); note(dir, 'Worker', workers[1])
    for (const [, what, ms] of (await run('server.js')).out.matchAll(/([a-z][a-z ]*?) (\d+)(?=\s|$)/g)) note(dir, what, Number(ms))
    await browser.close(); site.close(); host.close()
  }
}
for (const [key, all] of [...seen].sort()) { const by = all.sort((a, b) => a - b); console.log(`${key}\t${by[by.length >> 1].toFixed(0)}\tleast ${by[0].toFixed(0)}`) }
console.log('load', loadavg().map((load) => load.toFixed(1)).join(' '))
process.exit()
