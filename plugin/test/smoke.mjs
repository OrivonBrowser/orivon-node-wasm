// node test/smoke.mjs <built site folder>: opens it headless and prints what the page shows.
import { openBrowser } from './browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from './browser/host.js'

const site = await serveSite(process.argv[2], await bundlePageOrivon(process.env.ORIVON_SHIM_ROOT))
const host = sockets()
const browser = await openBrowser()
const tab = await browser.page({ onCall: host.onCall })
await tab.goto(site.url)
await new Promise((done) => setTimeout(done, Number(process.env.WAIT ?? 8000)))
console.log(await tab.evaluate('document.body.innerText'))
console.log(await tab.evaluate('document.querySelector("webview")?.dataset.url ?? "no view"'))
console.log(tab.log.join('\n'))
await browser.close(); site.close(); host.close()
