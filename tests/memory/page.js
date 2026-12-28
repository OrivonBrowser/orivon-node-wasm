// The page of tab.mjs, bundled with the shim: starts programs and keeps what they say.
import { setProgram } from 'orivon-node-shim/programs'
import { spawn } from 'child_process'

let taken = 0
globalThis.said = ''
globalThis.running = 0
globalThis.takeSaid = () => { const text = globalThis.said.slice(taken); taken = globalThis.said.length; return text }
const ready = fetch('/program.json').then((answer) => answer.json()).then((site) => { setProgram('node', site) })
globalThis.start = async (args) => {
  await ready
  globalThis.running++
  const child = spawn('node', args, { cwd: '/orivon/app', env: { PATH: '/usr/bin:/bin', HOME: '/tmp' } })
  const hear = (part) => { globalThis.said += part }
  child.stdout.on('data', hear)
  child.stderr.on('data', hear)
  child.on('error', (error) => { hear(`${error}\n`) })
  child.on('close', (code, signal) => { globalThis.running--; hear(`ended ${code ?? signal}\n`) })
}
