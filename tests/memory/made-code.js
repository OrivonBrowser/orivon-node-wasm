// node made-code.js [<count>] [functions|hot|regexps]: makes and drops functions, and says what the program holds after each tenth. What the computer holds for it only shows from outside.
'use strict'
const v8 = require('node:v8')
const count = Number(process.argv[2] ?? 100000); const kind = process.argv[3] ?? 'functions'; const calls = kind === 'functions' ? 3 : kind === 'hot' ? 300 : 20
let sum = 0; let at = 0; const began = Date.now()
function line () {
  const { rss, heapUsed, external } = process.memoryUsage()
  console.log(JSON.stringify({ made: at, ms: Date.now() - began, memory: rss >> 20, heap: heapUsed >> 20, external: external >> 20, code: v8.getHeapCodeStatistics().code_and_metadata_size >> 20 }))
}
function some () {
  for (const end = at + count / 10; at < end; at++) {
    if (kind === 'regexps') { const text = new RegExp(`a(b|c)+${at}[0-9]+x`); for (let call = 0; call < calls; call++) sum += text.test(`zzzabcb${at}99x`) ? 1 : 0; continue }
    const made = new Function('a', 'b', `let s = ${at}; for (let i = 0; i < 10; i++) s += a * b + i; return s`)
    for (let call = 0; call < calls; call++) sum += made(call, 2)
  }
  line()
  if (at < count) { setImmediate(some); return }
  // Each call gives at + 10 * 2 * call + 45.
  const right = kind === 'regexps' ? count * calls : calls * count * (count - 1) / 2 + count * (20 * calls * (calls - 1) / 2 + 45 * calls)
  if (sum !== right) { console.log(`WRONG ${sum} ${right}`); process.exitCode = 1 }
}
line(); some()
