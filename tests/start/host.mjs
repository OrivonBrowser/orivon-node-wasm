// node tests/start/host.mjs <times> <root>...: what a start costs in the Node host, for each root in turns, so that what else the machine does falls on all
// alike. A root is a folder with usr/bin/node, usr/lib/node/icudt.dat and app/ (the scripts beside this file, and node_modules with express). `native` is
// this machine's Node 24. NW_HOST: the host's checkout, or `<root>=<checkout>` for one root alone. Prints the middle of each number, its least, and the load.
import { spawnSync } from 'node:child_process'
import { basename } from 'node:path'
import { loadavg } from 'node:os'

const [times, ...roots] = process.argv.slice(2)
const native = `${process.env.NW_ROOT}/bin/node24`
const run = (named, args) => {
  const [root, host = process.env.NW_HOST] = named.split('=')
  const command = root === 'native'
    ? [native, args]
    : [native, ['--experimental-wasm-exnref', '--max-old-space-size=4096', `${host}/scripts/wasix-run.mjs`, '--dir', root, '--path', '/usr/bin/node', '--cwd', '/app', '--env', 'NODE_ICU_DATA=/usr/lib/node', '--env', 'HOME=/tmp', '--env', 'N=3', `${root}/usr/bin/node`, ...args]]
  const at = performance.now()
  const { stdout, status } = spawnSync(command[0], command[1], { encoding: 'utf8', timeout: 120_000, env: { ...process.env, N: '3' }, ...(root === 'native' ? { cwd: `${roots.find((each) => each !== 'native').split('=')[0]}/app` } : {}) })
  if (status !== 0) throw new Error(`${root} ${args}: ${status}`)
  return { whole: performance.now() - at, stdout }
}
const seen = new Map()
const note = (root, what, ms) => { const key = `${what}\t${basename(root.split('=')[0])}`; seen.set(key, [...seen.get(key) ?? [], ms]) }
for (let time = 0; time < Number(times); time++) {
  for (const root of time % 2 === 1 ? [...roots].reverse() : roots) {
    note(root, 'node -p 1+1, whole', run(root, ['-p', '1+1']).whole)
    const [children, workers] = run(root, ['child-worker.js']).stdout.split('\n').map((line) => (line.match(/\d+/g) ?? []).map(Number))
    note(root, 'child', children[1]); note(root, 'Worker', workers[1])
    for (const [, what, ms] of run(root, ['server.js']).stdout.matchAll(/([a-z][a-z ]*?) (\d+)(?= |\n)/g)) note(root, what, Number(ms))
  }
}
for (const [key, all] of [...seen].sort()) { const by = all.sort((a, b) => a - b); console.log(`${key}\t${by[by.length >> 1].toFixed(0)}\tleast ${by[0].toFixed(0)}`) }
console.log('load', loadavg().map((load) => load.toFixed(1)).join(' '))
