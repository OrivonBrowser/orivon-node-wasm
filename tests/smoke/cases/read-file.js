const fs = require('fs')
fs.writeFileSync('/tmp/smoke.txt', 'hello\n'); fs.appendFileSync('/tmp/smoke.txt', 'again\n')
console.log(fs.readFileSync('/tmp/smoke.txt', 'utf8'), fs.statSync('/tmp/smoke.txt').size, fs.existsSync('/tmp/none'))
fs.promises.readFile('/tmp/smoke.txt').then((b) => { console.log('later', b.length); fs.unlinkSync('/tmp/smoke.txt') })
try { fs.readFileSync('/tmp/none') } catch (e) { console.log(e.code, e.syscall, e.message) }
