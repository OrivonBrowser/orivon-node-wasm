#!/usr/bin/env node
// check-public.mjs [folder]: does a file name the machine or the account of whoever wrote it? Paths of a home folder, e-mail and IP addresses, keys and tokens. Looks into .gz files too.
// Prints file:line for each and ends with 1 if there is one. What may stay is in ALLOWED, with the reason.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const root = resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)))
const RULES = [
  ['a home folder', /(?:\/home\/|\/Users\/|[A-Za-z]:\\+Users\\+)[A-Za-z][\w.-]*/g],
  ['an e-mail address', /[\w.%+-]+@(?!\d)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[a-z]{2,}\b/g],
  // Four numbers are a version too, and a test262 name: those are followed by a letter or a dash, or stand behind "V8 " or in a "version" of a list.
  ['an IP address', /(?<![\w.\-/])(?!0\.|127\.|255\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|22[4-9]\.|23\d\.)(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w.\-])/g],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['a token', /\b(?:npm_[A-Za-z0-9]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{30,})\b/g]
]
const ALLOWED = [
  // [file, what is found, why]
  [/^LICENSE|^patches\/v8\/0001-/, /@fsf\.org$/, 'the text of the licence'],
  [/^plugin\/test\/|^tests\//, /@(example\.com|somewhere\.org|mail\.org|openssh\.com|git)$/, 'made up for a test, or the name of a cipher'],
  [/^plugin\/test\/unit\.test\.js$|^tests\/check-pack\.test\.mjs$/, /^\/home\/(me|somebody)$/, 'made up for a test'],
  [/^plugin\/test\/programs\/list\.mjs$/, /@/, 'accounts that the programs under test are given'],
  [/^(tests\/(engine\.sh|run\.py|tab-engine\/)|scripts\/check-pack\.mjs)/, /^\/home\/(nwtest|runner)$/, 'the user the tests run as; the builder of the compiler\'s Rust libraries'],
  [/^plugin\/test\/unit\.test\.js$/, /PRIVATE KEY/, 'the head of a key with no key after it, for the test of what stays out of a site'],
  [/^tests\/libs\/keys\.h$/, /PRIVATE KEY/, 'throwaway keys, used by these programs alone'],
  [/^tests\/tools\/\w+\.txt$/, /\.js$/, 'a function and its file, as the debugger\'s test prints a stack: map@s.js'],
  [/^tests\/parts\/names\/maglev-left\.txt$/, /^\d\.\d\.\d\.\d$/, 'numbers in the name of a node of Maglev'],
  [/^scripts\/check-public\.mjs$/, /./, 'the patterns themselves'],
  [/^(deps\.json|packaging\/licences\.json|patches\/v8\/OPERATIONS\.md)$/, /^\d+\.\d+\.\d+\.\d+$/, 'versions of V8'],
  [/^patches\/node\/1250-/, /^7\.24\.5\.1$/, 'a section of the C standard']
]
const SKIP = new Set(['.git', 'node_modules', 'build', 'dist', 'out', 'src'])
const files = (at) => readdirSync(at, { withFileTypes: true }).flatMap((one) => one.isDirectory() ? (at === root && SKIP.has(one.name)) || one.name === 'node_modules' ? [] : files(join(at, one.name)) : one.isFile() ? [join(at, one.name)] : [])

let found = 0
const all = files(root)
for (const path of all) {
  const file = relative(root, path).replaceAll('\\', '/')
  const bytes = readFileSync(path)
  const text = (file.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8')
  text.split('\n').forEach((line, at) => {
    for (const [what, rule] of RULES) for (const [match] of line.matchAll(rule)) {
      if (ALLOWED.some(([where, which]) => where.test(file) && which.test(match))) continue
      found++; console.log(`${file}:${at + 1}: ${what}: ${match}`)
    }
  })
}
console.log(`${all.length} files: ${found} found`)
process.exit(found === 0 ? 0 : 1)
