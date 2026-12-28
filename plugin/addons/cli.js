#!/usr/bin/env node
// orivon-node-wasm rebuild [--verbose] [package...] | rebuild [--verbose] <package> --source <folder> | rebuild [--verbose] <package> --rust <folder> [-- <argument of cargo>...]
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { rebuild } from './rebuild.js'

const own = process.argv.indexOf('--')
const [command, ...rest] = process.argv.slice(2, own === -1 ? undefined : own)
/** What cargo is told besides: the features a crate is built with. */
const cargo = own === -1 ? [] : process.argv.slice(own + 1)
const verbose = rest.includes('--verbose')
/** The folder that is given after `option`. */
const folderAfter = (option) => { const at = rest.indexOf(option); return at === -1 ? undefined : resolve(rest.splice(at, 2)[1] ?? '') }
const [rust, from] = ['--rust', '--source'].map(folderAfter)
const names = rest.filter((arg) => !arg.startsWith('--'))
if (command !== 'rebuild' || (rust !== undefined && (names.length !== 1 || from !== undefined || !existsSync(join(rust, 'Cargo.toml')))) || (from !== undefined && (names.length !== 1 || !existsSync(join(from, 'package.json'))))) {
  console.error('usage: orivon-node-wasm rebuild [--verbose] [package...]\nCompiles the native add-ons of node_modules for the Node.js of the site, with the orivon-wasix kit on PATH.\n'
    + '   or: orivon-node-wasm rebuild <package> --source <folder>\nThe same for a package that brings no source to npm: from a checkout of it, the folder of its package.json.\n'
    + '   or: orivon-node-wasm rebuild <package> --rust <folder> [-- <argument of cargo>...]\nThe same for a package whose add-on is written in Rust with napi-rs, from its source: the folder that has its Cargo.toml.')
  process.exit(64)
}
// Node's headers, the names its program gives an add-on, and npm with its node-gyp.
const program = process.env.ORIVON_NODE_PROGRAM ?? fileURLToPath(new URL('../program', import.meta.url))
const gyp = join(program, 'npm/node_modules/node-gyp/bin/node-gyp.js')
for (const needed of [join(program, 'include/node/node_api.h'), join(program, 'symbols.txt'), gyp]) {
  if (!existsSync(needed)) { console.error(`${needed} is not there: this copy of orivon-node-wasm cannot build add-ons`); process.exit(1) }
}
const prepared = join(program, 'runnable.mjs')
const { runnable } = existsSync(prepared) ? await import(pathToFileURL(prepared).href) : {}
process.exit(rebuild(process.cwd(), names, { program, gyp, verbose, rust, from, cargo, runnable }))
