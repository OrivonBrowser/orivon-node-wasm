// standin: args
// standin: print say something
// standin: echo
// standin: exit 3
const readline = require('node:readline')
const name = process.argv[process.argv.indexOf('--name') + 1]
console.log(`hello from ${name}`)
console.log('say something')
readline.createInterface({ input: process.stdin }).once('line', (line) => { console.log(`read: ${line}`); process.exit(3) })
