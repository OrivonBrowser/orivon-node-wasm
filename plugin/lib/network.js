// What of the network the project's own code asks for: the ports it listens on, and whether it connects anywhere.
// Only the project's own files are read, not node_modules, so what cannot be known is asked of the developer.
import { hint, warning } from './findings.js'

const PORT = [
  /\.listen\(\s*(\d{2,5})\b/g,
  /\bPORT\b\s*(?:\|\||\?\?)\s*['"]?(\d{2,5})\b/g,
  /\bport\s*[:=]\s*(?:[\w.]*process\.env\.\w+\s*(?:\|\||\?\?)\s*)?['"]?(\d{2,5})\b/gi
]
// An address of this computer that the code dials: another program of the project serves there, such as a test chain or a database.
const OWN = /\b(?:127\.0\.0\.1|localhost):(\d{2,5})\b/g
// Calls that dial out, the modules taken apart, and the clients that dial for the code that loads them.
const CONNECTS = [
  /\bfetch\(|\bnew\s+WebSocket\(/,
  /\bhttps?2?\.(?:request|get|connect)\(|\b(?:net|tls)\.(?:connect|createConnection)\(|\bdns(?:\.promises)?\.(?:lookup|resolve\w*)\(/,
  /(?:\{[^}]*\b(?:request|get|connect|createConnection|lookup)\b[^}]*\}\s*=\s*require\(\s*|import\s*\{[^}]*\b(?:request|get|connect|createConnection|lookup)\b[^}]*\}\s*from\s*)['"](?:node:)?(?:net|tls|https?2?|dns(?:\/promises)?)['"]/,
  /(?:require\(\s*|from\s+|import\(\s*)['"](?:axios|got|node-fetch|undici|pg|mysql2?|redis|ioredis|mongodb|mongoose|nodemailer)['"]/
]
/** Servers a tool asks by itself where the code uses what it fetches from them. */
const ASKED = [{ tool: /\bnext\s+(?:dev|build)\b/, code: /['"]next\/font\/google['"]/, servers: ['fonts.googleapis.com:443', 'fonts.gstatic.com:443'] }]
const DATAGRAM = /['"](?:node:)?dgram['"]/

/** Packages a project has to serve something, whoever calls `listen`. */
const SERVERS = ['express', 'fastify', 'koa', '@hono/node-server', '@hapi/hapi', '@nestjs/core', 'restify', 'polka', 'h3', 'nitro', 'next', 'nuxt', 'ws', 'socket.io']
export const servesBy = (packageJson) => SERVERS.find((name) => Object.hasOwn(packageJson.dependencies ?? {}, name))

/** A listen on port 0 or on none: the system picks one of these. */
const ANY_PORT = /\.listen\(\s*(?:0\b|\)|\{\s*port:\s*0\b)/
const EPHEMERAL = '49152-65535'

const valid = (port) => Number.isInteger(port) && port >= 1024 && port <= 65535

/** `{ ports, inner, listens, connects, datagrams, any }` of `sources`, each `{ path, text }`. */
export function scan (sources) {
  const ports = new Set()
  const inner = new Set()
  let listens
  let connects
  let datagrams
  let any = false
  for (const { path, text } of sources) {
    for (const pattern of PORT) for (const match of text.matchAll(pattern)) if (valid(Number(match[1]))) ports.add(Number(match[1]))
    for (const match of text.matchAll(OWN)) if (valid(Number(match[1]))) inner.add(Number(match[1]))
    if (/\.listen\s*\(/.test(text)) listens ??= path
    if (CONNECTS.some((one) => one.test(text))) connects ??= path
    if (DATAGRAM.test(text)) datagrams ??= path
    any ||= ANY_PORT.test(text)
  }
  return { ports: [...ports].sort((a, b) => a - b), inner: [...inner].filter((port) => !ports.has(port)).sort((a, b) => a - b), listens, connects, datagrams, any }
}

const list = (value) => (typeof value === 'string' ? value.split(',') : value).map((one) => String(one).trim()).filter((one) => one !== '' && one !== 'none')

/**
 * The ports and the servers, from the plugin's options and the scan, with the questions for what neither says.
 * `port` and `connect` are the options of orivon.json, `said` the ports the start's command line says and
 * `server` a package that serves.
 */
export function needs (options, found, said = [], server = undefined) {
  const findings = []
  const ports = options.port === undefined ? [...new Set([...said, ...found.ports])] : [options.port].flat().map(Number)
  const connect = options.connect === undefined ? [] : list(options.connect)
  if (ports.some((port) => !valid(port))) findings.push(warning('orivon.json', 'plugins["orivon-node-wasm"].port must be from 1024 to 65535'))
  if (ports.length === 0 && !found.any && (found.listens ?? server) !== undefined) {
    findings.push(warning(found.listens ?? 'package.json', 'Which port does the program listen on? Write it in orivon.json as plugins["orivon-node-wasm"].port: without it the site asks for no listening and shows no page.'))
  }
  if (options.connect === undefined && found.connects !== undefined) {
    findings.push(warning(found.connects, 'Which servers does the program connect to? Write them in orivon.json as plugins["orivon-node-wasm"].connect, such as "api.example.com:443" (comma separated), "*:*" for any, or "none".'))
  }
  if (options.udp === undefined && found.datagrams !== undefined) {
    findings.push(hint(found.datagrams, 'the program loads dgram: a site asks for UDP with plugins["orivon-node-wasm"].udp, the value of net.udp in a manifest'))
  }
  return { ports: ports.filter(valid), inner: (found.inner ?? []).filter((port) => !ports.includes(port)), connect, any: found.any === true, findings }
}

/**
 * The capabilities of the site's manifest. A port of `inner` is one the code dials on this computer: served by a program of the
 * project it needs no permission, and by another program it does, which cannot be told from here. Dialling a port the project
 * itself listens on needs none.
 */
export function capabilities ({ ports, inner = [], connect, any }, { udp, memoryBytes, storageBytes = 0, concurrentSockets }) {
  const local = inner.map((port) => `127.0.0.1:${port}`)
  const listen = [...ports, ...inner].map(String).concat(any ? [EPHEMERAL] : [])
  const tcp = {
    ...(listen.length === 0 ? {} : { listen: { local: listen } }),
    ...(local.length + connect.length === 0 ? {} : { connect: [...new Set([...local, ...connect])] })
  }
  return {
    fs: storageBytes > 0 ? { quotaBytes: storageBytes } : {},
    net: { concurrentSockets, ...(Object.keys(tcp).length === 0 ? {} : { tcp }), ...(udp === undefined ? {} : { udp }) },
    ...(ports.length === 0 ? {} : { web: { embed: { origins: ports.map((port) => `http://127.0.0.1:${port}`) } } }),
    ...(memoryBytes > 2 ** 30 ? { resources: { sharedMemoryBytes: memoryBytes } } : {})
  }
}

/** The servers the tools of the start's `lines` ask for what `sources` use. */
export function askedBy (lines, sources) {
  return ASKED.filter(({ tool, code }) => lines.some((line) => tool.test(line)) && sources.some(({ text }) => code.test(text))).flatMap(({ servers }) => servers)
}
