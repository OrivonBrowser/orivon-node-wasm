// An add-on written in Rust with napi-rs: a package of npm brings only what was compiled of it, so its source is a folder that the developer names. cargo builds it, with the kit's Rust
// compiler for this system and the compiler of add-ons (../cc.js) as its linker.
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, delimiter, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isKnown, mended } from '../known.js'

const TARGET = 'wasm32-wasmer-wasi-dl'
const here = (name) => fileURLToPath(new URL(name, import.meta.url))
const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`

/** The kit's folder, by the compiler on PATH. */
function kitOf (path) {
  const bin = path.split(delimiter).find((folder) => existsSync(join(folder, 'orivon-cc')))
  return bin === undefined ? undefined : dirname(dirname(realpathSync(join(bin, 'orivon-cc'))))
}

/** What the generated JavaScript of napi-rs looks for where a processor is none it knows: a file of this name beside it, and in newer versions the module that it would load. A
 * package with a loader of its own (lightningcss) makes a name of the system and the processor, as napi-rs does for those it knows, with
 * the C library that it takes the site's system for: `gnu`, or `musl` as /usr/bin/ldd says in a site. The same bytes twice are packed once. */
export function filesOfRust (name) {
  const [module, loader] = [`${name}.wasm32-wasi.wasm`, `${name}.wasi.cjs`]
  return { module, loader, named: ['gnu', 'musl'].map((libc) => `${name}.linux-wasm32-${libc}.node`), text: `// Node.js loads it as an add-on: orivon-node-wasm rebuild compiled it for this system.\nconst addon = { exports: {} }\nprocess.dlopen(addon, require('node:path').join(__dirname, ${JSON.stringify(module)}))\nmodule.exports = addon.exports\n` }
}

/** The toolchain whose cargo this computer uses by itself. A crate may name another in a file of its own, for a compiler that is not used here: rustup would fetch it for its cargo alone. */
function toolchainOf (env) {
  const said = env.RUSTUP_TOOLCHAIN === undefined ? spawnSync('rustup', ['default'], { env, encoding: 'utf8' }) : undefined
  return said?.status === 0 && said.stdout.trim() !== '' ? { RUSTUP_TOOLCHAIN: said.stdout.trim().split(/\s/)[0] } : {}
}

/** The top of the checkout that `folder` lies in, or the folder itself. */
function checkoutOf (folder) {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, '.git'))) return at
    if (dirname(at) === at) return folder
  }
}

/** Where the crate at `source` is compiled from: a copy of its checkout below `scratch` for a package that known.js has a rule for, changed by it, with the times of what is as it was, so that cargo compiles nothing twice. */
function sourceFor (name, source, scratch) {
  if (!isKnown(name)) return source
  const top = checkoutOf(source)
  const to = join(scratch, 'source')
  rmSync(to, { recursive: true, force: true })
  cpSync(top, to, { recursive: true, preserveTimestamps: true, filter: (path) => !['.git', 'node_modules', 'target'].includes(basename(path)) || path === top })
  for (const entry of readdirSync(to, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    const text = mended(name, relative(to, path).replaceAll('\\', '/'), () => readFileSync(path, 'utf8'))
    if (text !== undefined) writeFileSync(path, text)
  }
  return join(to, relative(top, source))
}

/** The library cargo made last in `folder`. */
function newest (folder) {
  const made = readdirSync(folder).filter((name) => name.endsWith('.so')).map((name) => join(folder, name))
  return made.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]
}

/**
 * Builds the crate at `source`, whose package is `manifest`, into `to`, for the package that lies in `installed`; `run(command, args, env, cwd)` answers whether that went well, and `output()` what was said. `scratch` is a folder of this build's own.
 */
export function buildRust (source, to, manifest, { installed, env, scratch, extra = [], run, node = process.execPath }) {
  const kit = kitOf(env.PATH)
  if (kit === undefined) throw new Error('orivon-cc is not on PATH')
  const rustc = join(kit, 'toolchain/rust/bin/rustc')
  if (!existsSync(rustc)) throw new Error('the Rust compiler is not there yet')
  mkdirSync(scratch, { recursive: true })
  const linker = join(scratch, 'link')
  writeFileSync(linker, `#!/bin/sh\nexec ${quote(node)} ${quote(here('./link.js'))} "$@"\n`, { mode: 0o755 })
  // Under the name of the library that napi-rs links for WebAssembly.
  const object = join(scratch, 'emnapi.o')
  const own = { ...env, NODE_OPTIONS: '' }
  const archive = join(scratch, 'libemnapi-basic-napi-rs.a')
  if (!run(env.CC, ['-c', '-O2', here('./emnapi.c'), '-o', object], own) || !run('orivon-ar', ['rcs', archive, object], own)) return
  const name = TARGET.replaceAll('-', '_')
  const flags = ['-Zunstable-options', '-Clink-self-contained=no', '-Clinker-flavor=wasm-lld-cc', `-Clinker=${linker}`, '-Ctarget-feature=-crt-static', '--cfg=napi_wasi_no_heap_sync', '--cfg=getrandom_backend="custom"', `-Lnative=${scratch}`]
  const target = join(source, 'target/orivon')
  const cargo = {
    ...own,
    ...toolchainOf(own),
    RUSTC: rustc,
    RUSTDOC: join(kit, 'toolchain/rust/bin/rustdoc'),
    CARGO_BUILD_TARGET: TARGET,
    CARGO_TARGET_DIR: target,
    CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f'),
    EMNAPI_LINK_DIR: scratch,
    ORIVON_ADDON_RUST: archive,
    // Crates with C in them (the crate cc); what they build to run here is this computer's.
    [`CC_${name}`]: env.CC,
    [`CXX_${name}`]: env.CXX,
    [`AR_${name}`]: 'orivon-ar',
    [`RANLIB_${name}`]: 'orivon-ranlib',
    [`CFLAGS_${name}`]: '-O2',
    [`CXXFLAGS_${name}`]: '-O2',
    CRATE_CC_NO_DEFAULTS: '1'
  }
  for (const variable of ['CC', 'CXX', 'AR', 'RANLIB', 'NM', 'CMAKE_TOOLCHAIN_FILE', 'RUSTFLAGS']) delete cargo[variable]
  if (!run('cargo', ['build', '--release', '--lib', ...extra], cargo, sourceFor(manifest.name, source, scratch))) return
  const made = newest(join(target, TARGET, 'release'))
  if (made === undefined) return
  mkdirSync(to, { recursive: true })
  // napi-rs writes the names of its files into the JavaScript it generates, and package.json may say another.
  const written = readdirSync(installed).filter((file) => file.endsWith('.js')).map((file) => /['"]\.\/([\w.-]+)\.wasi\.cjs['"]/.exec(readFileSync(join(installed, file), 'utf8'))?.[1]).find((name) => name !== undefined)
  const files = filesOfRust(written ?? manifest.napi?.binaryName ?? manifest.napi?.name ?? manifest.name.replace(/^.*\//, ''))
  const generated = written !== undefined
  for (const name of generated ? [files.module] : files.named) writeFileSync(join(to, name), readFileSync(made), { mode: 0o755 })
  if (generated) writeFileSync(join(to, files.loader), files.text)
}
