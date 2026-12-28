// timing-page.mjs <program.wasm> <runs> [<op name part>]: timing.mjs in headless Chromium, on a page that is alone in its process group, where the clock has steps of 5 us.
// PLAYWRIGHT: where the package lies, if node does not find it.
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const [program, runs = '1000000', only = ''] = process.argv.slice(2)
const files = { '/': ['text/html', '<!doctype html><title>timing</title>'], '/t.wasm': ['application/wasm', readFileSync(program)], '/timing.mjs': ['text/javascript', readFileSync(new URL('timing.mjs', import.meta.url))] }
const server = createServer((q, r) => { const f = files[q.url]; r.writeHead(f ? 200 : 404, { 'content-type': f?.[0] ?? 'text/plain', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' }); r.end(f?.[1] ?? '') }).listen(0, '127.0.0.1')
await new Promise((done) => server.once('listening', done))
const browser = await chromium.launch({ args: ['--no-sandbox'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) })
const page = await browser.newPage(); page.on('console', (m) => console.log(m.text())); page.on('pageerror', (e) => console.log('page error', e.message))
page.setDefaultTimeout(0); await page.goto(`http://127.0.0.1:${server.address().port}/`)
console.log(`Chromium ${browser.version()}, alone: ${await page.evaluate(() => crossOriginIsolated)}`)
await page.evaluate(async ([runs, only]) => { const { measure } = await import('/timing.mjs'); await measure(await (await fetch('/t.wasm')).arrayBuffer(), Number(runs), only, (line) => console.log(line)) }, [runs, only])
await browser.close(); server.close()
