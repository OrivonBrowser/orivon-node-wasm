// node tests/start/profile.mjs <site's dist> <out.cpuprofile> <text of a script>: the script in headless Chromium under --cpu-prof. A page's second program, so that the
// engine has what the first compiled; FIRST=1: it is the first to run the script, else the second. Prints what the script printed; tests/speed/top.js reads the profile. NW_HOST: the host's checkout.
import { writeFileSync } from 'node:fs'
import { openBrowser } from '../../plugin/test/browser/cdp.js'
import { bundlePageOrivon, serveSite, sockets } from '../../plugin/test/browser/host.js'

const [dir, to, script] = process.argv.slice(2)
const site = await serveSite(dir, await bundlePageOrivon(process.env.NW_HOST)); const host = sockets(); const browser = await openBrowser()
const tab = await browser.page({ onCall: host.onCall })
await tab.goto(site.url); await tab.until('window.nwReady', 60_000)
const run = async (...args) => {
  const said = await tab.evaluate(`nwRun(${JSON.stringify(args)})`)
  if (said.code !== 0) throw new Error(JSON.stringify(said))
  return said
}
await run('-p', '1+1')
if (!process.env.FIRST) console.log((await run('-e', script)).out)
console.log((await run('--cpu-prof', '--cpu-prof-interval=500', '--cpu-prof-dir=/tmp', '--cpu-prof-name=p', '-e', script)).out)
writeFileSync(to, (await run('-p', 'require("fs").readFileSync("/tmp/p", "utf8")')).out)
await browser.close(); site.close(); host.close(); process.exit()
