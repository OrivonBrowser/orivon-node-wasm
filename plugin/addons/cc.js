#!/usr/bin/env node
// The compiler of add-ons: orivon-cc (`cc.js`) or orivon-c++ (`cc.js --c++`) building what this program loads. node-gyp, cmake-js and a makefile are
// given it as CC and CXX, with a package's own build files as they are.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { hidden } from './hide.js'

const LIBRARIES = ['c++', 'c++abi', 'unwind', 'clang_rt.builtins-wasm32']
/** Goes up when `libraries` makes something else of them. */
const MADE = 5
/** What a makefile asks for that is another processor's or another file format's: options of a processor, guards of the machine's stack, what the linker here does not know. */
const LEFT_OUT = /^(-m(?!llvm$|thread-model$|exec-model|(no-)?(simd128|tail-call|extended-const|nontrapping-fptoint|sign-ext|bulk-memory|multivalue|reference-types)$).+|-f(no-)?stack-(protector|clash-protection)\S*|-fcf-protection\S*|-rdynamic|-static-libstdc\+\+|-static-libgcc|-Wl,-Bsymbolic\S*|-Wl,--version-script\S*|-Wl,--exclude-libs\S*|-Wl,--(start|end)-group|-Wl,-z,.*|-Wl,-O\d|-Wl,--build-id\S*|-Wl,--icf=\S*|-fuse-ld=\S*)$/

let given = process.argv.slice(2)
const cpp = given[0] === '--c++'
if (cpp) given = given.slice(1)
const env = { ...process.env, ORIVON_BUILD: 'pic' }
const tool = cpp ? 'orivon-c++' : 'orivon-cc'

/** The folder of the kit's libraries for position independent code, as the compiler itself names it. */
function sysroot () {
  const at = mkdtempSync(join(tmpdir(), 'orivon-addon-'))
  writeFileSync(join(at, 'a.c'), '#include <stdlib.h>\n')
  const made = spawnSync('orivon-cc', ['-c', join(at, 'a.c'), '-o', join(at, 'a.o'), '-MD', '-MF', join(at, 'a.d')], { env, encoding: 'utf8' })
  const read = made.status === 0 ? readFileSync(join(at, 'a.d'), 'utf8') : ''
  rmSync(at, { recursive: true, force: true })
  if (made.status !== 0) fail(made)
  return /(\S+)\/include\/stdlib\.h/.exec(read)[1]
}

function fail (made) {
  if (made.error?.code === 'ENOENT') process.stderr.write('orivon-cc is not on PATH: an add-on is compiled with the orivon-wasix kit\n')
  else process.stderr.write(made.stderr ?? '')
  process.exit(1)
}

/** What the kit on PATH says of itself, where it is. */
function kitVersion () {
  const bin = (env.PATH ?? '').split(delimiter).find((folder) => existsSync(join(folder, 'orivon-cc')))
  if (bin === undefined) fail({ error: { code: 'ENOENT' } })
  try { return readFileSync(join(dirname(realpathSync(join(bin, 'orivon-cc'))), '../VERSION'), 'utf8') } catch { return '' }
}

/** Where the libraries are kept. What lies there is linked into every add-on, so a folder that somebody else can write to is refused. */
function cache () {
  const own = process.env.XDG_CACHE_HOME
  const all = process.env.ORIVON_ADDON_CACHE ?? join(own !== undefined && isAbsolute(own) ? own : join(homedir(), '.cache'), 'orivon-addon-libraries')
  // One folder for each kit, and for each way they were made here.
  const to = join(all, createHash('sha256').update(`${MADE} ${kitVersion()}`).digest('hex').slice(0, 16))
  for (const folder of [all, to]) {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    const found = lstatSync(folder)
    // Windows has neither: its folders below the user's own are the user's.
    const ours = process.getuid === undefined || (found.uid === process.getuid() && (found.mode & 0o022) === 0)
    if (found.isDirectory() && ours) continue
    process.stderr.write(`${folder}: the libraries of add-ons are kept in a folder of your own that nobody else may write to; name one in ORIVON_ADDON_CACHE\n`)
    process.exit(1)
  }
  return to
}

/** C++'s own libraries and what support.c says, for the add-on alone: the program has a C library to share, and none of C++. */
function libraries () {
  const to = cache()
  const files = LIBRARIES.map((name) => join(to, `lib${name}-addon.a`))
  const support = join(to, 'libsupport-addon.a')
  if ([support, ...files].every((file) => existsSync(file))) return [support, ...files]
  const from = join(sysroot(), 'lib/wasm32-wasi')
  LIBRARIES.forEach((name, index) => {
    // Written whole and then named: a build makes several add-ons at a time.
    const part = `${files[index]}.${process.pid}`
    writeFileSync(part, hidden(readFileSync(join(from, `lib${name}.a`))))
    renameSync(part, files[index])
  })
  const [object, part] = ['o', 'a'].map((kind) => `${support}.${process.pid}.${kind}`)
  const made = spawnSync('orivon-cc', ['-c', '-O2', '-fvisibility=hidden', fileURLToPath(new URL('./support.c', import.meta.url)), '-o', object], { env, encoding: 'utf8' })
  if (made.status !== 0 || spawnSync('orivon-ar', ['rcs', part, object], { env }).status !== 0) fail(made)
  rmSync(object)
  renameSync(part, support)
  return [support, ...files]
}

const args = given.filter((arg) => !LEFT_OUT.test(arg))
const links = !args.some((arg) => /^(-c|-E|-S|-MM?|-fsyntax-only|--version|-v|-dump\w+|-print-.*)$/.test(arg))
if (cpp) args.unshift('-fvisibility-inlines-hidden')
// node-addon-api leaves its workers and thread-safe functions out for WebAssembly without threads.
args.unshift('-DNAPI_HAS_THREADS=1')
if (process.env.ORIVON_ADDON_NODE_API !== undefined) args.unshift(`-I${process.env.ORIVON_ADDON_NODE_API}`)
// Headers of Linux that the C library lacks, or that stand before its own, and what this package needs said (known.js).
args.push('-isystem', fileURLToPath(new URL('./include', import.meta.url)), ...JSON.parse(process.env.ORIVON_ADDON_OPTIONS ?? '[]'))
// An add-on that is linked as a program would have a stack, a table and a main of its own.
// What a debugger reads is most of a file whose makefile asks for it, and every visitor would load it; the names in a stack trace stay.
if (links) args.push(...(args.includes('-shared') ? ['-Wl,-Bsymbolic', '-Wl,--strip-debug', '-Wl,--start-group', ...libraries(), '-Wl,--end-group'] : []))
const made = spawnSync(tool, args, { env, stdio: 'inherit' })
if (made.error !== undefined) fail(made)
process.exit(made.status ?? 1)
