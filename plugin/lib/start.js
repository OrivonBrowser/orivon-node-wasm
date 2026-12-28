// What a project starts with, as on a computer: `npm start` where package.json has the script, else its `main` file, else
// server.js or index.js, else `npm run dev`. `orivon.start` in package.json, or the plugin's option `start`, says another command.
import { readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { commandOf } from './bin.js'
import { problem } from './findings.js'

export const NPM = '/usr/lib/node_modules/npm/bin/npm-cli.js'
const NPX = '/usr/lib/node_modules/npm/bin/npx-cli.js'
const APP = '/orivon/app'
const PATH = `${APP}/node_modules/.bin:/usr/bin:/bin`

const isFile = (path) => { try { return statSync(path).isFile() } catch { return false } }

/** The words of a command line, quotes taken off; undefined where it needs a shell (an operator, a variable, a pattern, an open quote). */
export function words (line) {
  const out = []
  let word
  let quote = ''
  for (let at = 0; at < line.length; at++) {
    const c = line[at]
    if (quote !== '') {
      if (c === quote) quote = ''
      else if (quote === '"' && c === '\\' && '"\\$'.includes(line[at + 1])) word += line[++at]
      else if (quote === '"' && (c === '$' || c === '`')) return undefined
      else word += c
    } else if (c === '"' || c === "'") { quote = c; word ??= '' }
    else if (/\s/.test(c)) { if (word !== undefined) out.push(word); word = undefined }
    else if ('&|;<>()$`*?[~#'.includes(c)) return undefined
    else if (c === '\\' && at + 1 < line.length) word = (word ?? '') + line[++at]
    else word = (word ?? '') + c
  }
  if (quote !== '') return undefined
  if (word !== undefined) out.push(word)
  return out
}

/** `A=1 program args` as `{ program, args, env }`; undefined where it needs a shell or names nothing. */
export function commandLine (line) {
  const list = words(line)
  if (list === undefined) return undefined
  const env = {}
  let at = 0
  if (list[at] === 'cross-env') at++
  for (; /^[A-Za-z_]\w*=/.test(list[at] ?? ''); at++) env[list[at].slice(0, list[at].indexOf('='))] = list[at].slice(list[at].indexOf('=') + 1)
  return at === list.length ? undefined : { program: list[at], args: list.slice(at + 1), env }
}

/** The index in `args` of the file `node` would run: the first word that is no flag and no flag's value. */
export function scriptAt (args) {
  const valued = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '--env-file', '--env-file-if-exists', '--title', '-C', '--conditions', '--watch-path'])
  for (let at = 0; at < args.length; at++) {
    if (args[at] === '--') return at + 1
    // `-e code` and the like name no file.
    if (/^(?:-e|-p|-pe|--eval|--print|--run)$/.test(args[at])) return -1
    if (!args[at].startsWith('-')) return at
    if (valued.has(args[at])) at++
  }
  return -1
}

/** The file `name` names as Node's loader finds it from the project's folder, with `/`; undefined when there is none. */
function fileNamed (dir, name) {
  const base = posix.normalize(name.replaceAll('\\', '/'))
  if (base.startsWith('..') || posix.isAbsolute(base)) return undefined
  return [base, `${base}.js`, `${base}.json`, `${base}.cjs`, `${base}.mjs`, posix.join(base, 'index.js')].find((path) => isFile(join(dir, path)))
}

const isNode = (name) => name === 'node' || name === 'nodejs'

/** Whether `name` is a command of `node_modules/.bin` that is a script of Node's. */
function isCommand (dir, name) {
  if (!/^[\w.-]+$/.test(name)) return false
  const bin = join(dir, 'node_modules/.bin')
  try { return /^#![^\n]*\bnode\b/.test(readFileSync(join(bin, commandOf(join(bin, name)) ?? name), 'latin1').slice(0, 200)) } catch { return false }
}

/** Whether the project tells npm how to run its scripts: then npm runs them. */
function npmIsTold (dir) {
  try { return /^\s*(?:node-options|script-shell|ignore-scripts|shell-emulator)\b/m.test(readFileSync(join(dir, '.npmrc'), 'utf8')) } catch { return false }
}

/**
 * `{ args, env, from, script, line }`: the arguments `node` is started with. A script of package.json that is one `node` command, or
 * one command of `node_modules/.bin` that is a script of Node's (`next start`, `vite`), and has none before or after it is started without
 * npm and a shell in between, with the variables npm gives it: npm takes as long to load as many a server. Any other is npm's to
 * run. `line` is the script that is started that way.
 */
export function findStart (dir, packageJson, option) {
  const findings = []
  const direct = (args, env, from) => {
    const at = scriptAt(args)
    if (at === -1) return { args, env, from, findings }
    const file = fileNamed(dir, args[at] ?? '')
    if (file === undefined) return { findings: [problem('package.json', `${from} names ${args[at]}, which is no file of the project`)] }
    return { args: args.map((one, i) => (i === at ? `${APP}/${file}` : one)), env, script: file, from, findings }
  }
  const scripts = packageJson?.scripts ?? {}
  const command = (program, args, env, from) => ({ args: [`${APP}/node_modules/.bin/${program}`, ...args], env: { PATH, ...env }, from, findings })
  /** The script `name` started without npm; undefined where npm has to run it. */
  const alone = (name, more, from) => {
    const line = scripts[name]
    const parsed = typeof line === 'string' ? commandLine(line) : undefined
    if (parsed === undefined || scripts[`pre${name}`] !== undefined || scripts[`post${name}`] !== undefined || npmIsTold(dir)) return undefined
    const args = [...parsed.args, ...more]
    const env = {
      npm_command: 'run', npm_execpath: NPM, npm_node_execpath: '/usr/bin/node', npm_lifecycle_event: name, npm_lifecycle_script: line,
      npm_package_json: `${APP}/package.json`, npm_package_name: packageJson.name ?? '', npm_package_version: packageJson.version ?? '',
      npm_config_local_prefix: APP, INIT_CWD: APP, PATH, ...parsed.env
    }
    if (isNode(parsed.program)) return parsed.args.length === 0 ? undefined : { ...direct(args, env, from), line: [line, ...more].join(' ') }
    return isCommand(dir, parsed.program) ? { ...command(parsed.program, args, env, from), line: [line, ...more].join(' ') } : undefined
  }
  const own = option ?? packageJson?.orivon?.start
  if (own !== undefined) {
    const from = option === undefined ? 'orivon.start' : 'the option start'
    if (typeof own !== 'string' || own.trim() === '') return { findings: [problem(option === undefined ? 'package.json' : 'orivon.json', `${from} must be one command line, such as "server.js" or "npm run dev"`)] }
    const parsed = commandLine(own)
    if (parsed !== undefined) {
      const { program, args, env } = parsed
      if (isNode(program)) return direct(args, env, from)
      if (program === 'npm') {
        const [name, ...more] = args[0] === 'run' || args[0] === 'run-script' ? args.slice(1) : args[0] === 'start' ? args : []
        // npm keeps the arguments before a `--` for itself.
        const found = name === undefined || (more.length > 0 && more[0] !== '--') ? undefined : alone(name, more.slice(1), from)
        if (found !== undefined) return found.args === undefined ? found : { ...found, env: { ...env, ...found.env } }
        return { args: [NPM, ...args], env, from, findings }
      }
      if (program === 'npx') {
        if (isCommand(dir, args[0] ?? '') && !npmIsTold(dir)) return { ...command(args[0], args.slice(1), env, from), line: args.join(' ') }
        return { args: [NPX, ...args], env, from, findings }
      }
      if (program.startsWith('-') || fileNamed(dir, program) !== undefined || /[/\\]|\.[cm]?[jt]s$/.test(program)) return direct([program, ...args], env, from)
      if (isCommand(dir, program) && !npmIsTold(dir)) return { ...command(program, args, env, from), line: own }
    }
    return { args: [NPM, 'exec', '-c', own], env: {}, from, findings }
  }
  if (typeof scripts.start === 'string') return alone('start', [], 'scripts.start') ?? { args: [NPM, 'start'], env: {}, from: 'scripts.start', findings }
  for (const name of [packageJson?.main, 'server.js', 'index.js']) {
    if (typeof name !== 'string') continue
    const file = fileNamed(dir, name)
    if (file !== undefined) return { args: [`${APP}/${file}`], env: {}, script: file, from: name, findings }
  }
  if (typeof scripts.dev === 'string') return alone('dev', [], 'scripts.dev') ?? { args: [NPM, 'run', 'dev'], env: {}, from: 'scripts.dev', findings }
  return { findings: [problem('package.json', 'no file to start: write a "start" script, or "main"')] }
}

/** The ports tools listen on where their command line names none, by the word that starts them. */
const TOOLS = [
  [/\bvite\s+preview\b/, 4173], [/\bvite(?!\s+(?:build|preview|optimize))(?:\s|$)/, 5173], [/\bnext\s+(?:dev|start)\b/, 3000], [/\bfastify\s+start\b/, 3000], [/\bnest\s+start\b/, 3000], [/\bnuxt\s+(?:dev|preview)\b/, 3000],
  [/\bastro\s+(?:dev|preview)\b/, 4321], [/\breact-router\s+dev\b/, 5173], [/\bremix\s+vite:dev\b/, 5173], [/\bwebpack(?:-dev-server|\s+serve)\b/, 8080],
  [/\bng\s+serve\b/, 4200], [/\bparcel\b(?!\s+build)/, 1234], [/\bstorybook\s+dev\b/, 6006], [/\b(?:http-server|live-server)\b/, 8080], [/(?:^|\s)serve(?:\s|$)/, 3000], [/\bjson-server\b/, 3000]
]

/** The command lines a start runs, through `npm run x`, `npm start` and `node --run x` of the same package.json. */
export function linesOf (start, packageJson) {
  const scripts = packageJson?.scripts ?? {}
  const lines = [start.line ?? start.args?.join(' ').replace(/^\S*npm-cli\.js/, 'npm').replace(/^npm exec -c /, '') ?? '']
  const taken = new Set()
  for (let at = 0; at < lines.length; at++) {
    for (const [, name] of `${lines[at]}`.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:run(?:-script)?\s+)?([\w:.-]+)|--run[ =]([\w:.-]+)/g)) {
      if (name === undefined || taken.has(name)) continue
      taken.add(name)
      for (const each of [`pre${name}`, name, `post${name}`]) if (typeof scripts[each] === 'string') lines.push(scripts[each])
    }
  }
  return lines
}

/** The ports those lines say: written in them, or the usual ones of the tools they start. */
export function portsOf (lines) {
  const ports = new Set()
  for (const line of lines) {
    const written = [...line.matchAll(/(?:^|\s)(?:-p|-l|--port|--listen)[ =](\d{2,5})\b|\bPORT=(\d{2,5})\b/g)].map((match) => Number(match[1] ?? match[2]))
    for (const port of written) ports.add(port)
    if (written.length > 0) continue
    // The name of a script (`npm run serve`) is no tool.
    const tools = line.replace(/\b(?:npm|pnpm|yarn|bun)\s+(?:run(?:-script)?\s+)?[\w:.-]+/g, '')
    const found = TOOLS.find(([tool]) => tool.test(tools))
    if (found !== undefined) ports.add(found[1])
  }
  return [...ports]
}

