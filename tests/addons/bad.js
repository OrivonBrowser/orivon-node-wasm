// Loads each add-on of bad.c, and files that are no add-on, in a program of its own: each ends with an error that names what is wrong, none hangs, and one that only fails to load leaves the program running.
// node bad.js <folder of the .node files>
'use strict'
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const folder = path.resolve(process.argv[2])
const made = path.join(require('node:os').tmpdir(), 'nw-bad-addons')
fs.mkdirSync(made, { recursive: true })

const number = (value) => { const out = []; do { out.push((value & 0x7f) | (value > 0x7f ? 0x80 : 0)); value = Math.floor(value / 128) } while (value > 0); return out }
/** A module that is only a `dylink.0` section: how much memory and how many table slots it asks for. */
const asks = (memory, table) => {
  const body = [...number(memory), 0, ...number(table), 0]
  const section = [8, ...Buffer.from('dylink.0'), 1, body.length, ...body]
  return Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 0, section.length, ...section])
}
const files = {
  empty: Buffer.alloc(0),
  text: Buffer.from('this is no add-on, but it is long enough to have a header of the size that is read first\n'),
  cut: fs.readFileSync(path.join(folder, 'crash.node')).subarray(0, 700),
  program: Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]),
  huge: asks(0xfff00000, 0),
  slots: asks(0, 0x7fffffff),
  nothing: asks(0, 0)
}
for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(path.join(made, `${name}.node`), bytes)

let wrong = 0
const check = (name, file, wanted) => {
  const code = `let addon; try { addon = require(${JSON.stringify(file)}) } catch (error) { console.log('refused: ' + error.message); setTimeout(() => console.log('goes on'), 10) } if (addon) { console.log('loaded'); addon.go(); console.log('came back') }`
  const { status, signal, stdout, stderr, error } = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 60000 })
  const said = `${stdout}${stderr}`
  const problems = [
    ...(error === undefined ? [] : [`did not end: ${error.code}`]),
    ...(wanted.refused === undefined ? [] : [/refused: .*/.exec(stdout)?.[0]?.includes(path.basename(file)) ? '' : 'the error does not name the file', wanted.refused.test(stdout) ? '' : 'another error', /goes on/.test(stdout) && status === 0 ? '' : 'the program did not go on']),
    ...(wanted.signal === undefined || wanted.signal === signal ? [] : [`it ended by ${signal ?? status}`]),
    ...(wanted.ends === undefined ? [] : [wanted.ends.test(said) ? '' : 'another error', status === 0 ? 'it ended well' : '', /came back/.test(stdout) ? 'it came back' : ''])
  ].filter((one) => one !== '')
  if (problems.length > 0) wrong++
  console.log(`${problems.length === 0 ? 'ok  ' : 'FAIL'} ${name}${problems.length === 0 ? '' : `: ${problems.join(', ')} (${status ?? signal})\n${said.slice(0, 1500)}`}`)
}

const refused = {
  empty: /file too short/, text: /invalid ELF header/, cut: /./, program: /not a dynamic library/i, huge: /Cannot allocate memory/, slots: /./, nothing: /did not self-register/
}
for (const [name, why] of Object.entries(refused)) check(name, path.join(made, `${name}.node`), { refused: why })
for (const [name, why] of Object.entries({ datum: /undefined symbol: no_such_datum/, type: /napi_create_function/, constructor: /./ })) check(name, path.join(folder, `${name}.node`), { refused: why })
for (const [name, why] of Object.entries({ crash: /crash\.node/, lacks: /no_such_function/, module: /some_host\.open_everything/ })) check(name, path.join(folder, `${name}.node`), { ends: why })
// Of these two Linux says no more than the signal either.
for (const [name, signal] of Object.entries({ abort: 'SIGABRT', deep: 'SIGSEGV' })) check(name, path.join(folder, `${name}.node`), { signal })
console.log(wrong === 0 ? 'all as they should be' : `${wrong} wrong`)
process.exitCode = wrong === 0 ? 0 : 1
