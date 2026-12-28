// The `orivon` a page of the test has: files in memory (the shim's own test file system) and TCP through the test's
// process, which holds the real sockets. It stands for the browser's, only as far as a WASIX program uses it.
import { memoryFs } from 'shim:memory-fs'

let next = 0
const waiting = new Map()
const events = new Map()
const call = (op, args) => new Promise((done, fail) => {
  waiting.set(++next, { done, fail })
  window.__orivonCall(JSON.stringify({ id: next, op, args }))
})
const toBase64 = (bytes) => { let text = ''; for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000)); return btoa(text) }
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

window.__orivonAnswer = (id, value, error) => {
  const held = waiting.get(id)
  waiting.delete(id)
  if (error) held.fail(Object.assign(new Error(error.message), { name: 'OrivonError', code: error.code, platformCode: error.platformCode }))
  else held.done(value)
}
window.__orivonEvent = (id, event, value) => { events.get(id)?.(event, value) }

function socketOf (info) {
  let push
  let closed
  const ended = new Promise((done) => { closed = done })
  const readable = new ReadableStream({ start (controller) { push = controller } })
  events.set(info.id, (event, value) => {
    if (event === 'data') push.enqueue(fromBase64(value))
    else if (event === 'end') { try { push.close() } catch {} } else if (event === 'close') { try { push.close() } catch {} closed() }
  })
  call('start', { id: info.id }).catch(() => {})
  const writable = new WritableStream({
    write: (bytes) => call('write', { id: info.id, data: toBase64(bytes) }),
    close: () => call('end', { id: info.id }),
    abort: () => call('destroy', { id: info.id })
  })
  return {
    ...info, id: String(info.id), readable, writable, closed: ended,
    close: async () => { await call('destroy', { id: info.id }) },
    setNoDelay: async () => {}, setKeepAlive: async () => {}
  }
}

const net = {
  connect: async ({ host, port }) => socketOf(await call('connect', { host, port })),
  listen: async ({ port }) => {
    const info = await call('listen', { port })
    let push
    const connections = new ReadableStream({ start (controller) { push = controller } })
    events.set(info.id, (event, value) => { if (event === 'connection') push.enqueue(socketOf(value)) })
    return { id: String(info.id), localAddress: info.localAddress, localPort: info.localPort, connections, closed: new Promise(() => {}), close: async () => { await call('destroy', { id: info.id }) } }
  },
  resolve: async (host) => [host === 'localhost' ? '127.0.0.1' : host],
  lookup: async (host) => [{ address: host === 'localhost' ? '127.0.0.1' : host, family: 4 }],
  localAddresses: async () => [{ address: '127.0.0.1', family: 'ipv4', internal: true, netmask: '255.0.0.0', name: 'lo' }]
}

window.orivon = { version: 0, fs: memoryFs, net }
// A granted site's tab has Node's `process`, which the visitor page's gate waits for.
window.process = window.process ?? { env: {}, versions: {}, argv: [], platform: 'linux', nextTick: (run, ...args) => { queueMicrotask(() => run(...args)) } }

// A `<webview>` as far as the page uses one: a frame, which shows what another site serves where it carries no credentials.
const { createElement } = document
document.createElement = function (name, ...rest) {
  if (name !== 'webview') return createElement.call(this, name, ...rest)
  const frame = createElement.call(this, 'webview')
  const inside = createElement.call(this, 'iframe')
  inside.credentialless = true
  inside.style.cssText = 'border:0;flex:1'
  frame.append(inside)
  frame.loadURL = async (url) => {
    await new Promise((done) => { inside.onload = done; inside.src = url })
  }
  new MutationObserver((_, watch) => { if (frame.isConnected) { watch.disconnect(); frame.dispatchEvent(new Event('did-finish-load')) } }).observe(document, { childList: true, subtree: true })
  return frame
}
