// orivon-node-wasm as a plugin of orivon-sdk: a Node project becomes a site. `setup` answers the permissions the project
// needs and the module a page imports as `orivon-node`; `build` packs the project's files beside Node.js.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { constants, gzipSync } from 'node:zlib'
import { compat } from './lib/compat.js'
import { collect } from './lib/files.js'
import { hint, problem } from './lib/findings.js'
import { hostFindings } from './lib/host.js'
import { firstPieces } from './lib/icu.js'
import { withLocks } from './lib/lock.js'
import { askedBy, capabilities, needs, scan, servesBy } from './lib/network.js'
import { packFiles, parts, sha256 } from './lib/pack.js'
import { BUILD_PACKAGES, LISTS, manifestOf } from './lib/packages.js'
import { findProgram, MOST_ASSET_BYTES } from './lib/program.js'
import { MOST_SITE_BYTES, slim } from './lib/slim.js'
import { findStart, linesOf, portsOf, unshipped } from './lib/start.js'
import { withWasm } from './lib/wasm.js'

const runtime = (name) => fileURLToPath(new URL(`./runtime/${name}`, import.meta.url))
const json = (value, indent) => Buffer.from(JSON.stringify(value, null, indent))
const HOME = '/orivon/app'
const ICU_PIECE = 2 ** 20
/** What orivon-sdk adds to a site: the page, its scripts and the host. */
const PAGE_BYTES = 24 * 2 ** 20
/** Of a program, the piece whose sum the page checks as it comes. */
const SUMS_PIECE = 2 ** 22
const UNITS = { '': 1, kib: 2 ** 10, mib: 2 ** 20, gib: 2 ** 30 }

/** `"2GiB"` or a number of bytes; 0 when nothing is asked, undefined for anything else. */
export function bytesOf (value) {
  if (value === undefined) return 0
  const match = /^(\d+(?:\.\d+)?)\s*(kib|mib|gib)?$/i.exec(String(value))
  return match === null ? undefined : Math.floor(Number(match[1]) * UNITS[(match[2] ?? '').toLowerCase()])
}

/** What `build` answers: every file of the site the plugin brings, and what there is to say of the project. */
export function buildSite ({ dir, env, options, start, wanted, address, scratch }) {
  const found = findProgram(env)
  if (found.program === undefined) return { findings: found.findings }
  const { program } = found
  const packageJson = manifestOf(dir)
  const collected = collect(dir, packageJson)
  const wasm = withWasm(dir, collected, { scratch, env })
  const help = compat(collected.packages, linesOf(start, packageJson), program.version)
  const shipping = new Set([...collected.files, ...wasm.files].map(({ path }) => path))
  const findings = [...found.findings, ...collected.findings, ...wasm.findings, ...help.findings, ...unshipped(dir, start, linesOf(start, packageJson), shipping)]
  if (findings.some((one) => one.level === 'problem')) return { findings }

  const files = {}
  /** Bytes as files of the site no larger than one may be, and their addresses from the plugin's folder. */
  const place = (name, bytes) => {
    const cut = parts(bytes, MOST_ASSET_BYTES)
    if (cut.length <= 1) { files[name] = bytes; return name }
    return cut.map((part, i) => { files[`${name}.${i}`] = part; return `${name}.${i}` })
  }
  /** `place`, of a gzip copy where that is smaller: many a host compresses no file of a kind it does not know, and a site may hold 512 MiB. */
  const squeezed = (name, bytes) => {
    const copy = gzipSync(bytes, { level: constants.Z_BEST_COMPRESSION })
    return copy.length < bytes.length * 0.95 ? { url: place(name, copy), gzip: true, served: copy.length } : { url: place(name, bytes), served: bytes.length }
  }
  let loads = 0
  /** Of what is read before the program starts, which the page counts. */
  const first = (name, bytes) => { const { served, ...file } = squeezed(name, bytes); loads += served; return file }
  const archived = (folder, name, list) => {
    const { packs, large, size } = packFiles(list)
    return {
      size,
      archives: packs.map((pack, i) => ({ ...first(`${folder}/${i}.${name}`, pack.bytes), sha256: sha256(pack.bytes), files: pack.files.map((file) => ({ ...file, path: `${HOME}/${file.path}` })) })),
      large: large.map((file, i) => ({ path: `${HOME}/${file.path}`, ...first(`${folder}/large-${i}.${name}`, file.bytes), sha256: sha256(file.bytes) }))
    }
  }
  const node = {
    ...(program.gzip === undefined ? { url: place('node.wasm', program.bytes) } : { url: 'node.wasm', gzip: place('node.wasm.gz', program.gzip), gzipOnly: true }),
    // Its pieces' sums too, so that the page checks it while it arrives and not once it is there.
    sha256: sha256(program.bytes), sums: { length: program.bytes.length, size: SUMS_PIECE, sha256: parts(program.bytes, SUMS_PIECE).map(sha256) }, path: '/usr/bin/node', env: {}, files: [], packs: [], archives: []
  }
  if (program.icu !== undefined) {
    // In pieces: a program reads the table of what is in it, and of the rest what its languages need (patch 0962).
    const pieces = parts(program.icu, ICU_PIECE).map((part, i) => ({ url: place(`icudt/${i}`, gzipSync(part, { level: constants.Z_BEST_COMPRESSION })), sha256: sha256(part) }))
    const path = `/usr/lib/node/${program.icuName}`
    node.files.push({ path, sha256: sha256(program.icu), size: program.icu.length, gzip: true, pieces: { size: ICU_PIECE, parts: pieces } })
    node.ahead = firstPieces(program.icu, ICU_PIECE).map((at) => `${path}#${at}`)
    node.env.NODE_ICU_DATA = '/usr/lib/node'
  }
  for (const { path, bytes } of help.files) node.files.push({ path, ...first(path.split('/').at(-1), bytes), sha256: sha256(bytes) })
  if (program.npm !== undefined) {
    // Fetched when a program first opens one of its files: most starts never ask for npm.
    for (const [i, { bytes, files: list }] of packFiles(program.npm, { sums: true }).packs.entries()) {
      const pack = `/usr/lib/node/npm-${i}.pack`
      const { served, ...file } = squeezed(`npm-${i}.pack`, bytes)
      node.packs.push({ path: pack, ...file, sha256: sha256(bytes), size: bytes.length })
      for (const { path, offset, size, sha256: sum, mode } of list) node.files.push({ path, sha256: sum, size, in: { pack, offset }, ...((mode & 0o111) !== 0 ? { executable: true } : {}) })
    }
  }
  Object.assign(files, program.papers)
  // Packages are read in place. The project's own files are put into the site's storage, since a program may write any of them.
  // What npm and other tools keep for themselves in node_modules (`.package-lock.json`, `.bin`, `.vite`, `.prisma`) they write again.
  const slimmed = slim(wasm.files, MOST_SITE_BYTES - PAGE_BYTES - Object.values(files).reduce((sum, bytes) => sum + bytes.length, 0))
  findings.push(...slimmed.findings)
  const isPackage = (file) => /(?:^|\/)node_modules\/(?:[^.]|\.(?:pnpm|store)\/)/.test(file.path)
  const packages = archived('packages', 'pack', slimmed.files.filter(isPackage))
  node.archives = packages.archives
  node.files.push(...packages.large)
  const shipped = withLocks(slimmed.files, collected.packages, wasm.replaced)
  const own = packFiles(shipped.filter((file) => !isPackage(file)).map((file) => (file.path === 'package.json' ? withoutTools(file) : file)), { sums: true })
  const project = [...own.packs, ...own.large.map(({ path, bytes }) => ({ bytes, files: [{ path, offset: 0, size: bytes.length, sha256: sha256(bytes) }] }))]
    .map(({ bytes, files: list }, i) => { const { served, ...file } = squeezed(`project/${i}.pack`, bytes); return { ...file, sha256: sha256(bytes), files: list } })
  files['node.json'] = json({
    version: program.version,
    node,
    project: { id: sha256(json([project, collected.folders, collected.links])), packs: project, ...(collected.folders.length === 0 ? {} : { folders: collected.folders }), ...(collected.links.length === 0 ? {} : { links: collected.links }) },
    start: { args: [...start.args, ...[options.args ?? []].flat().map(String)], env: withOptions({ ...start.env, ...agent(start, program), ...(wasm.taken ? { NAPI_RS_FORCE_WASI: '1' } : {}), ...(options.env ?? {}) }, help.env) },
    ports: wanted.ports,
    // What the page reads before the program starts: the other files are fetched when one of them is opened.
    loads: program.bytes.length + loads,
    name: packageJson.productName ?? packageJson.name ?? 'Node project'
  })
  const size = packages.size + own.size
  findings.push(hint(address.slice(1), `${slimmed.files.length} file(s) of the project, ${(size / 2 ** 20).toFixed(1)} MiB, in ${packages.archives.length + project.length} archive(s); Node ${program.version} starts ${shownStart(start)} (from ${start.from})`))
  return { files, findings }
}

/** `env` with what a package needs under it, and both ones' NODE_OPTIONS. */
function withOptions (env, needed) {
  const both = [needed.NODE_OPTIONS, env.NODE_OPTIONS].filter((one) => one !== undefined).join(' ')
  return { ...needed, ...env, ...(both === '' ? {} : { NODE_OPTIONS: both }) }
}

/** What npm says of itself to a script, where the script is started without it: tools read which package manager a project has. */
function agent (start, program) {
  const about = program.npm?.find(({ path }) => path === '/usr/lib/node_modules/npm/package.json')
  if (start.env.npm_command === undefined || about === undefined) return {}
  return { npm_config_user_agent: `npm/${JSON.parse(readFileSync(about.absolute, 'utf8')).version} node/v${program.version.split('-')[0]} linux wasm32 workspaces/false` }
}

/** package.json without the build's own packages, which are not shipped: npm would find them missing and fetch them. */
function withoutTools (file) {
  const packageJson = JSON.parse(String(file.bytes ?? readFileSync(file.absolute)))
  const taken = { ...packageJson }
  for (const list of LISTS) {
    if (!BUILD_PACKAGES.some((name) => Object.hasOwn(packageJson[list] ?? {}, name))) continue
    taken[list] = Object.fromEntries(Object.entries(packageJson[list]).filter(([name]) => !BUILD_PACKAGES.includes(name)))
  }
  return { path: file.path, mode: file.mode, bytes: json(taken, 2) }
}

/** The start as a person would type it. */
const shownStart = ({ args }) => args.join(' ').replace(/^\S*\/(np[mx])-cli\.js/, '$1').replaceAll(`${HOME}/`, '')

export default {
  api: 1,
  setup (app) {
    const { dir, env, options, limits } = app
    const start = findStart(dir, manifestOf(dir), options.start)
    const findings = [...start.findings, ...hostFindings(dir)]
    const imports = { 'orivon-node': runtime('page.js') }
    if (start.args === undefined) return { imports, findings }
    const wanted = needs(options, scan(app.sources()), portsOf([...linesOf(start, manifestOf(dir)), `PORT=${start.env.PORT ?? ''}`]), servesBy(manifestOf(dir)))
    findings.push(...wanted.findings)
    wanted.connect.push(...askedBy(linesOf(start, manifestOf(dir)), app.sources()))
    const memoryBytes = bytesOf(options.memory)
    if (memoryBytes === undefined) findings.push(problem('orivon.json', 'plugins["orivon-node-wasm"].memory is a size such as "2GiB"'))
    const storageBytes = bytesOf(options.storage)
    if (storageBytes === undefined) findings.push(problem('orivon.json', 'plugins["orivon-node-wasm"].storage is a size such as "2GiB"'))
    const asked = capabilities(wanted, { udp: options.udp, memoryBytes: memoryBytes ?? 0, storageBytes: storageBytes ?? 0, concurrentSockets: limits.concurrentSockets })
    return {
      imports,
      manifest: { crossOriginIsolated: true, capabilities: asked },
      findings,
      build: async () => (findings.some((one) => one.level === 'problem') ? { findings: [] } : buildSite({ dir, env, options, start, wanted, address: app.address, scratch: app.scratch }))
    }
  }
}
