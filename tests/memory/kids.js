// node kids.js <n>: starts n programs that do nothing, says when all are up, and does nothing itself.
'use strict'
const { spawn } = require('node:child_process')
const count = Number(process.argv[2])
async function main () {
  const began = Date.now()
  for (let at = 0; at < count; at++) {
    const child = spawn(process.execPath, ['-e', 'process.stdout.write(String(process.memoryUsage().rss >> 20)); setInterval(() => {}, 1e6)'], { stdio: ['ignore', 'pipe', 'inherit'] })
    const said = await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('error', reject); child.once('exit', (code) => reject(new Error(`ended ${code}`))) })
    if (at === 0) console.log(`the first says it holds ${said} MB`)
  }
  console.log(`all up ${Date.now() - began} ms`)
}
main()
setInterval(() => {}, 1e6)
