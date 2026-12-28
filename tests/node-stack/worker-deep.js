// A Worker whose recursion fills its stack in memory gets a RangeError and goes on, while collections and exceptions come at any depth. In a tab the C library once said that the stack was shorter than it is, and V8
// ended the whole program ("Check failed: IsOnCentralStack()"). Prints the same with every Node.js: node tests/node-stack/worker-deep.js
'use strict'
const { Worker, isMainThread, parentPort } = require('node:worker_threads')
if (isMainThread) {
  const worker = new Worker(__filename)
  worker.on('message', (line) => { console.log(line) })
  worker.on('exit', (code) => { console.log('exit', code) })
} else {
  let depth
  const kinds = {
    plain: function plain (held) { depth++; const mine = [held, depth]; plain(mine); return mine[1] },
    join: function join () { depth++; return [{ toString: join }].join() },
    json: function json () { depth++; return JSON.stringify({ toJSON: json }) },
    getter: function getter () { depth++; return { get x () { return getter() } }.x },
    sort: function sort () { depth++; return [2, 1].sort(sort) },
    caught: function caught () { depth++; try { caught() } catch (error) { new Error('on the way back'); throw error } }
  }
  for (const [name, run] of Object.entries(kinds)) {
    const said = []
    for (let round = 0; round < 3; round++) { depth = 0; try { run(1); said.push('nothing') } catch (error) { said.push(`${error.name} ${depth > 500 ? 'deep' : depth}`) } }
    parentPort.postMessage(`${name}: ${said.join(', ')}`)
  }
}
