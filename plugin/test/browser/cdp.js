// Headless Chrome driven over the DevTools protocol with Node's own WebSocket: no driver package.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const CHROME = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((path) => path !== undefined && existsSync(path))

const sleep = (ms) => new Promise((done) => { setTimeout(done, ms) })

export async function openBrowser () {
  const profile = mkdtempSync(join(tmpdir(), 'orivon-node-chrome-'))
  const child = spawn(CHROME, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--mute-audio', '--no-first-run', ...(process.env.CHROME_FLAGS ?? '').split(' ').filter(Boolean), 'about:blank'], { stdio: 'ignore' })
  const portFile = join(profile, 'DevToolsActivePort')
  for (let waited = 0; !existsSync(portFile) || readFileSync(portFile, 'utf8').split('\n').length < 2; waited += 50) {
    if (waited > 30000) { child.kill(); throw new Error('Chrome did not start') }
    await sleep(50)
  }
  const [port, path] = readFileSync(portFile, 'utf8').split('\n')
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
  let next = 0
  const waiting = new Map()
  const heard = []
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    if (message.id !== undefined) {
      const { done, fail } = waiting.get(message.id)
      waiting.delete(message.id)
      if (message.error) fail(new Error(message.error.message))
      else done(message.result)
    } else for (const listener of heard) listener(message)
  }
  // A page the system ended (no memory left) answers nothing any more: a minute without an answer is a failure.
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const late = setTimeout(() => { reject(new Error(`the browser did not answer ${method}`)) }, 60000)
    const settled = (run) => (value) => { clearTimeout(late); run(value) }
    const { done, fail } = { done: settled(resolve), fail: settled(reject) }
    waiting.set(++next, { done, fail })
    socket.send(JSON.stringify({ id: next, method, params, ...(sessionId ? { sessionId } : {}) }))
  })

  /** A tab: what its console says, what its page calls through `__orivonCall`, and scripts run in it. */
  async function page ({ onCall } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
    const log = []
    const tab = {
      log,
      sessionId,
      evaluate: async (expression) => {
        const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
        return result.value
      },
      goto: async (url) => { await send('Page.navigate', { url }, sessionId) },
      /** Waits until `expression` is true in the page. */
      until: async (expression, ms = 30000) => {
        for (let waited = 0; ; waited += 100) {
          if (await tab.evaluate(`Boolean(${expression})`).catch(() => false)) return
          if (waited > ms) throw new Error(`still waiting for ${expression}\n${log.join('\n')}\n${await tab.evaluate('document.body?.innerText').catch(() => '')}`)
          await sleep(100)
        }
      },
      /** A picture of the page, as a PNG's bytes. */
      shot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64'),
      size: async (width, height, mobile = false) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }, sessionId) },
      dark: async (on) => { await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: on ? 'dark' : 'light' }] }, sessionId) },
      /** Runs `source` in every page before its own scripts. */
      first: async (source) => { await send('Page.addScriptToEvaluateOnNewDocument', { source }, sessionId) },
      close: async () => { await send('Target.closeTarget', { targetId }) }
    }
    heard.push((message) => {
      if (message.sessionId !== sessionId) return
      const { method, params } = message
      if (method === 'Runtime.consoleAPICalled') log.push(params.args.map((a) => a.value ?? a.description).join(' '))
      else if (method === 'Runtime.exceptionThrown') log.push(`exception: ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`)
      else if (method === 'Log.entryAdded') log.push(`${params.entry.level}: ${params.entry.text} ${params.entry.url ?? ''}`)
      else if (method === 'Runtime.bindingCalled' && params.name === '__orivonCall') onCall?.(JSON.parse(params.payload), tab)
    })
    await send('Runtime.enable', {}, sessionId)
    await send('Log.enable', {}, sessionId)
    await send('Page.enable', {}, sessionId)
    await send('Runtime.addBinding', { name: '__orivonCall' }, sessionId)
    return tab
  }

  return {
    send,
    heard,
    page,
    async close () {
      socket.close()
      child.kill()
      await new Promise((done) => { child.on('exit', done); setTimeout(done, 3000) })
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }) } catch {}
    }
  }
}
