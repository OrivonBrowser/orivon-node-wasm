// node tests/start/run.mjs <site's dist> <arguments of node as JSON>...: runs each in one page of headless Chromium, one after another, and prints what it wrote, with the
// milliseconds to its first output and to its end. NW_HOST: the host's checkout.
import { openBrowser } from '../../plugin/test/browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from '../../plugin/test/browser/host.js'

const [dir, ...runs] = process.argv.slice(2)
const site = await serveSite(dir, await bundlePageOrivon(process.env.NW_HOST)); const host = sockets(); const browser = await openBrowser()
const tab = await browser.page({ onCall: host.onCall })
await tab.goto(site.url); await tab.until('window.nwReady', 60_000)
for (const args of runs) {
  const { first, ended, code, out, err } = await tab.evaluate(`nwRun(${args})`)
  console.log(`-- ${args.slice(0, 80)}: first ${first?.toFixed(0)} ended ${ended.toFixed(0)}, ${code}\n${out}${err}`)
}
await browser.close(); site.close(); host.close(); process.exit()
