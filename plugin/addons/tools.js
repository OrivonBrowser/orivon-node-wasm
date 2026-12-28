// What a package's own install script meets when it is run for the site's Node.js: a compiler, node-gyp and pkg-config for this system, and no downloads.
// A script that would fetch machine code of this computer's processor goes on to its way of building from source, as on any system nobody built it for.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { availableParallelism, homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LDD } from '../lib/program.js'

const here = (name) => fileURLToPath(new URL(name, import.meta.url))
const define = (text, name) => new RegExp(`^#define ${name}\\s+(\\d+)`, 'm').exec(text)?.[1]
/** The numbers of a version, where the header has them all. */
const dotted = (text, names) => { const parts = names.map((name) => define(text, name)); return parts.includes(undefined) ? undefined : parts.join('.') }

/** What `process.versions` says in the program whose headers lie in `headers`. */
export function versionsOf (headers) {
  const read = (name) => { try { return readFileSync(join(headers, 'include/node', name), 'utf8') } catch { return '' } }
  const [node, v8] = [read('node_version.h'), read('v8-version.h')]
  const openssl = Number(/"openssl_version": (\d+)/.exec(read('config.gypi'))?.[1] ?? 0)
  const said = {
    node: dotted(node, ['NODE_MAJOR_VERSION', 'NODE_MINOR_VERSION', 'NODE_PATCH_VERSION']),
    modules: [...node.matchAll(/^#define NODE_MODULE_VERSION (\d+)/gm)].at(-1)?.[1],
    napi: define(node, 'NODE_API_SUPPORTED_VERSION_MAX'),
    v8: dotted(v8, ['V8_MAJOR_VERSION', 'V8_MINOR_VERSION', 'V8_BUILD_NUMBER', 'V8_PATCH_LEVEL']),
    ...(openssl === 0 ? {} : { openssl: [openssl >>> 28, (openssl >>> 20) & 0xff, (openssl >>> 4) & 0xffff].join('.') })
  }
  return Object.fromEntries(Object.entries(said).filter(([, value]) => value !== undefined))
}

const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`
/** Text of a shell script that starts a program with what the script is given after `before`. */
const start = (before) => `#!/bin/sh\nexec ${before.map(quote).join(' ')} "$@"\n`
const NOTHING_TO_FETCH = '#!/bin/sh\necho "$(basename "$0"): nobody publishes a build for linux-wasm32; it is compiled" >&2\nexit 1\n'

/** cmake-ts and cmake-js keep the headers of each Node.js they fetched in the home folder, and there is none of this one to fetch: they find it there. */
function headersOfOthers (home, program, { node }) {
  for (const path of [`.cmake-ts/node/linux/wasm32/v${node}`, `.cmake-js/node-wasm32/v${node}`]) {
    const at = join(home, path)
    mkdirSync(dirname(at), { recursive: true })
    rmSync(at, { recursive: true, force: true })
    symlinkSync(program, at, 'junction')
  }
}

/** Writes the tools into `to` and answers the environment a build runs in. `built` is a file that names each start of node-gyp. */
export function toolsFor (to, { env, program, gyp, node = process.execPath }) {
  rmSync(to, { recursive: true, force: true })
  const [bin, compilers] = [join(to, 'bin'), join(to, 'compilers')]
  mkdirSync(bin, { recursive: true })
  mkdirSync(compilers, { recursive: true })
  const write = (path, text) => writeFileSync(path, text, { mode: 0o755 })
  const [cc, cxx, built] = [join(compilers, 'cc'), join(compilers, 'c++'), join(to, 'built')]
  write(cc, start([node, here('./cc.js')]))
  write(cxx, start([node, here('./cc.js'), '--c++']))
  write(join(bin, 'node'), start([node]))
  const options = ['--release', '--arch=wasm32', `--nodedir=${program}`]
  write(join(bin, 'node-gyp'), `#!/bin/sh\necho built >> ${quote(built)}\nexec ${[node, gyp].map(quote).join(' ')} "$@" ${options.map(quote).join(' ')}\n`)
  // Its argument is the command it builds with where it finds no build.
  write(join(bin, 'node-gyp-build'), '#!/bin/sh\nif [ $# -gt 0 ]; then exec sh -c "$*"; fi\nexec node-gyp rebuild\n')
  write(join(bin, 'node-gyp-build-optional'), '#!/bin/sh\nnode-gyp-build "$@" || true\n')
  write(join(bin, 'node-pre-gyp'), start([node, here('./pre-gyp.cjs')]))
  for (const name of ['prebuild-install', 'install-from-cache', 'download-prebuilds']) write(join(bin, name), NOTHING_TO_FETCH)
  // The kit's starts this computer's own by its name, which is this file's too.
  write(join(bin, 'pkg-config'), `#!/bin/sh\nPATH=${quote(env.PATH)}\nexec orivon-pkg-config "$@"\n`)
  // OpenSSL is the program's, as for an add-on that node-gyp builds: to CMake it is a library with nothing in it, whose names are found as the add-on loads.
  const empty = join(to, 'nothing.a')
  writeFileSync(empty, '!<arch>\n')
  // CMake reads its version from opensslv.h, which in Node.js's headers only names the file for each processor.
  const [ssl, included] = [join(to, 'openssl'), join(program, 'include/node/openssl')]
  mkdirSync(join(ssl, 'openssl'), { recursive: true })
  const version = join(included, 'archs/linux-x86_64/no-asm/include/openssl/opensslv.h')
  for (const name of existsSync(version) ? readdirSync(included) : []) symlinkSync(name === 'opensslv.h' ? version : join(included, name), join(ssl, 'openssl', name))
  // The package node-api-headers, which cmake-js puts before Node.js's own, names what an add-on starts by as for a program without this system.
  const nodeApi = join(to, 'node-api')
  mkdirSync(nodeApi)
  for (const name of ['node_api.h', 'node_api_types.h', 'js_native_api.h', 'js_native_api_types.h']) symlinkSync(join(program, 'include/node', name), join(nodeApi, name))
  const versions = versionsOf(program)
  const ldd = join(to, 'ldd')
  writeFileSync(ldd, LDD.bytes)
  // The program itself, whose beginning says that no loader of a C library starts it.
  const exe = join(to, 'exe')
  writeFileSync(exe, '\0asm\x01\0\0\0')
  headersOfOthers(env.HOME ?? homedir(), program, versions)
  const guise = here('./guise.cjs')
  return {
    built,
    env: {
      ...env,
      PATH: [bin, env.PATH].join(delimiter),
      CC: cc,
      CXX: cxx,
      AR: 'orivon-ar',
      RANLIB: 'orivon-ranlib',
      NM: 'orivon-nm',
      // What a build makes to run here, while it builds, is for this computer.
      CC_host: env.CC_host ?? 'cc',
      CXX_host: env.CXX_host ?? 'c++',
      AR_host: env.AR_host ?? 'ar',
      LINK_host: env.LINK_host ?? 'c++',
      PKG_CONFIG: join(bin, 'pkg-config'),
      GYP_DEFINES: `${env.GYP_DEFINES ?? ''} OS=linux`.trim(),
      CMAKE_TOOLCHAIN_FILE: here('./addon.cmake'),
      ORIVON_ADDON_CC: cc,
      ORIVON_ADDON_CXX: cxx,
      ORIVON_ADDON_HEADERS: program,
      ORIVON_ADDON_NODE_API: nodeApi,
      ORIVON_ADDON_EMPTY: empty,
      ORIVON_ADDON_OPENSSL: ssl,
      ORIVON_ADDON_FOR: JSON.stringify({ arch: 'wasm32', platform: 'linux', versions, files: { [LDD.path]: ldd, '/proc/self/exe': exe } }),
      NODE_OPTIONS: [env.NODE_OPTIONS, `--require=${/[\s"]/.test(guise) ? JSON.stringify(guise) : guise}`].filter(Boolean).join(' '),
      npm_config_arch: 'wasm32',
      npm_config_platform: 'linux',
      npm_config_nodedir: program,
      npm_config_node_gyp: gyp,
      npm_config_build_from_source: 'true',
      JOBS: env.JOBS ?? String(availableParallelism())
    }
  }
}

