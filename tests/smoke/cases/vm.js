const vm = require('vm'); console.log(vm.runInNewContext('a + 1', { a: 2 }))
try { vm.runInNewContext('while (true);', {}, { timeout: 100 }) } catch (e) { console.log(e.code) }
