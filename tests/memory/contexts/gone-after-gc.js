// What jest's --detect-leaks asks: a context that nobody holds is gone some turns after gc().
const vm = require('vm'); let r = new WeakRef(vm.createContext({}));
setImmediate(async () => { gc(); for (let i = 0; i < 10; i++) await new Promise((ok) => setImmediate(ok)); console.log('held:', r.deref() !== undefined); });
