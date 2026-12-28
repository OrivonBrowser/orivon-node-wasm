// What crosses between the page and the test's process, over one WebSocket for each program: calls, their answers, and objects that stay where they are (an open file, a socket), known to
// the other side by a number. Bytes go beside the JSON and never through text.
const BYTES = '$b', OBJECT = '$o', SIGNAL = '$s'

/** One message: a length, that many bytes of JSON, and the bytes it names. */
export function pack (message, asObject) {
  const parts = []
  let at = 0
  const put = (value) => {
    if (value instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && value instanceof SharedArrayBuffer)) value = new Uint8Array(value)
    if (ArrayBuffer.isView(value)) {
      const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
      parts.push(bytes)
      at += bytes.length
      return { [BYTES]: [at - bytes.length, bytes.length] }
    }
    if (Array.isArray(value)) return value.map(put)
    if (typeof value === 'object' && value !== null) return asObject?.(value, put) ?? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, put(each)]))
    return value
  }
  const text = new TextEncoder().encode(JSON.stringify(put(message)))
  const whole = new Uint8Array(4 + text.length + at)
  new DataView(whole.buffer).setUint32(0, text.length, true)
  whole.set(text, 4)
  let to = 4 + text.length
  for (const part of parts) { whole.set(part, to); to += part.length }
  return whole
}

export function unpack (whole, { object, signal } = {}) {
  const length = new DataView(whole.buffer, whole.byteOffset, 4).getUint32(0, true)
  const bytes = whole.subarray(4 + length)
  return JSON.parse(new TextDecoder().decode(whole.subarray(4, 4 + length)), (_, value) => {
    if (typeof value !== 'object' || value === null) return value
    if (BYTES in value) return bytes.slice(value[BYTES][0], value[BYTES][0] + value[BYTES][1])
    if (OBJECT in value) return object(value[OBJECT], value)
    if (SIGNAL in value) return signal(value[SIGNAL])
    return value
  })
}

export const failureOf = (error) => ({ name: error?.name, message: String(error?.message ?? error), code: error?.code, platformCode: error?.platformCode })

/** The side that holds the objects: answers one socket's calls until it closes, then lets go of all that is left. `roots` are the objects known from the start, by name. */
export function answer (send, roots) {
  const held = new Map(Object.entries(roots).map(([name, value]) => [name, { value, streams: new Map() }]))
  const signals = new Map()
  let next = 0
  const asObject = (value, put) => {
    const own = Object.entries(value)
    const is = (kind) => own.filter(([, each]) => each instanceof kind).map(([name]) => name)
    const methods = own.filter(([, each]) => typeof each === 'function').map(([name]) => name)
    const [reads, writes, promises] = [is(ReadableStream), is(WritableStream), is(Promise)]
    if (methods.length + reads.length + writes.length === 0) return undefined
    const id = `h${++next}`
    held.set(id, { value, streams: new Map() })
    for (const name of promises) value[name].then(() => { tell({ settled: id, name }) }, () => { tell({ settled: id, name }) })
    const plain = Object.fromEntries(own.filter(([name]) => ![methods, reads, writes, promises].some((list) => list.includes(name))).map(([name, each]) => [name, put(each)]))
    return { [OBJECT]: id, plain, methods, reads, writes, promises }
  }
  const tell = (message) => { send(pack(message, asObject)) }
  const ended = (id, value) => { if (value !== undefined) held.delete(id) }
  const run = async ({ on, stream, name, args }) => {
    const target = held.get(on)
    if (target === undefined) throw Object.assign(new Error('closed'), { code: 'closed' })
    if (stream === undefined) {
      const result = await target.value[name](...args)
      if (name === 'close' && on.startsWith('h') && target.value.read !== undefined) ended(on, true)
      return result
    }
    const whole = target.value[stream]
    let end = target.streams.get(stream)
    if (end === undefined) target.streams.set(stream, end = name === 'read' || name === 'cancel' ? whole.getReader() : whole.getWriter())
    return await end[name](...args)
  }
  return {
    take (whole) {
      const message = unpack(whole, { signal: (id) => { const made = new AbortController(); signals.set(id, made); return made.signal } })
      if (message.abort !== undefined) { signals.get(message.abort)?.abort(); return }
      run(message).then((value) => { tell({ id: message.id, value }) }, (error) => { tell({ id: message.id, error: failureOf(error) }) })
    },
    end () {
      for (const [id, { value }] of held) if (id.startsWith('h')) { try { Promise.resolve(value.close?.()).catch(() => {}) } catch {} }
      held.clear()
    }
  }
}

/** The side that asks: `root(name, methods)` stands for one of the other side's objects. */
export function ask (send) {
  const waiting = new Map(), settling = new Map()
  let next = 0, signals = 0
  const asObject = (value) => {
    if (!(value instanceof AbortSignal)) return undefined
    const id = ++signals
    if (value.aborted) queueMicrotask(() => { send(pack({ abort: id })) })
    else value.addEventListener('abort', () => { send(pack({ abort: id })) }, { once: true })
    return { [SIGNAL]: id }
  }
  const call = (on, stream, name, args) => new Promise((resolve, reject) => {
    const id = ++next
    waiting.set(id, { resolve, reject })
    send(pack({ id, on, stream, name, args }, asObject))
  })
  const root = (on, methods) => Object.fromEntries(methods.map((name) => [name, (...args) => call(on, undefined, name, args)]))
  const object = (id, { plain, methods, reads, writes, promises }) => {
    const made = { ...plain, ...root(id, methods) }
    for (const name of promises) made[name] = new Promise((resolve) => { settling.set(`${id} ${name}`, resolve) })
    for (const stream of reads) {
      made[stream] = new ReadableStream({
        pull: async (controller) => { const { done, value } = await call(id, stream, 'read', []); if (done) controller.close(); else controller.enqueue(value) },
        cancel: async () => { await call(id, stream, 'cancel', []) }
      }, { highWaterMark: stream === 'connections' ? 0 : 1 })
    }
    for (const stream of writes) {
      made[stream] = new WritableStream({
        write: async (chunk) => { await call(id, stream, 'write', [chunk]) }, close: async () => { await call(id, stream, 'close', []) }, abort: async () => { await call(id, stream, 'abort', []) }
      })
    }
    return made
  }
  return {
    root,
    take (whole) {
      const message = unpack(whole, { object })
      if (message.settled !== undefined) { settling.get(`${message.settled} ${message.name}`)?.(); return }
      const { resolve, reject } = waiting.get(message.id)
      waiting.delete(message.id)
      if (message.error === undefined) resolve(message.value)
      else reject(Object.assign(new Error(message.error.message), message.error))
    }
  }
}
