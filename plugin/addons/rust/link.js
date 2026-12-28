#!/usr/bin/env node
// The linker of an add-on in Rust: what rustc says to clang, given to the compiler of add-ons (cc.js).
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Of a program that stands alone in a page, for which napi-rs has a loader: the shape of its memory and table, a start of its own, the names that loader calls, its Node-API (emnapi.c is here in its place). */
const LEFT_OUT = /^(--target=.*|-lemnapi.*|-Wl,(-z|stack-size=.*|--stack-first|--shared-memory|--(import|export)-memory|--max-memory=.*|--import-undefined|--export-table|--growable-table|--no-entry|--no-check-features|--entry.*|--export(-if-defined)?=(malloc|free|emnapi_\w+|napi_(prepare_wasm|wasm)\w*|napi_register_wasm_v1|__indirect_function_table|_initialize)|-zstack-size=.*)|--import-undefined|--import-memory|--export-table|--no-check-features|--max-memory=.*|-z ?stack-size=.*|--export(-if-defined)?=(malloc|free|emnapi_\w+|napi_(prepare_wasm|wasm)\w*|napi_register_wasm_v1)|.*\/crt1-(reactor|command)\.o)$/

const expanded = process.argv.slice(2).flatMap((arg) => (arg.startsWith('@') ? readFileSync(arg.slice(1), 'utf8').split('\n').filter(Boolean).map((line) => line.replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1')) : [arg]))
if (process.env.ORIVON_ADDON_LINK_LOG !== undefined) writeFileSync(process.env.ORIVON_ADDON_LINK_LOG, expanded.join('\n'))
const kept = expanded.filter((arg) => !LEFT_OUT.test(arg))
// An option of the linker's own that a build script passed on as it is.
const args = kept.map((arg) => (/^--(?!target)/.test(arg) ? `-Wl,${arg}` : arg))
const at = mkdtempSync(join(tmpdir(), 'orivon-rust-'))
try {
  // napi-rs has each item it exports tell the module's own list of it before main; its build for WebAssembly leaves that to the loader, which calls every function of such a name; `register_module` is the one that a crate has which registers all by hand.
  const inputs = args.filter((arg) => /\.(o|rlib|a)$/.test(arg) && !arg.startsWith('-'))
  const listed = spawnSync('orivon-nm', ['--defined-only', '-j', ...inputs], { encoding: 'utf8', maxBuffer: 1 << 30 })
  const register = [...new Set((listed.stdout ?? '').split('\n').filter((name) => /^(__napi_register__\w+|register_module)$/.test(name)))]
  if (register.length > 0) {
    const file = join(at, 'register.c')
    writeFileSync(file, `#ifdef __cplusplus\nextern "C" {\n#endif\n${register.map((name) => `extern void ${name}(void);`).join('\n')}\n#ifdef __cplusplus\n}\n#endif\n__attribute__((constructor)) static void all(void) {\n${register.map((name) => `\t${name}();`).join('\n')}\n}\n`)
    args.push(file)
  }
  // Where no build script of napi-rs named it: the linker takes of it what is asked for.
  if (process.env.ORIVON_ADDON_RUST !== undefined) args.push(process.env.ORIVON_ADDON_RUST)
  if (!args.includes('-shared')) args.unshift('-shared')
  const made = spawnSync(process.execPath, [fileURLToPath(new URL('../cc.js', import.meta.url)), '--c++', '-Wno-unused-command-line-argument', '-O2', ...args], { stdio: 'inherit' })
  process.exitCode = made.status ?? 1
} finally {
  rmSync(at, { recursive: true, force: true })
}
