// The part of d8 that programs.js uses, for node.
const vm = require('node:vm'), fs = require('node:fs'), realms = [];
globalThis.read = (f) => fs.readFileSync(f, 'utf8'); const lines = []; globalThis.print = (s) => { lines.push(s); if (lines.length > 200) flush(); }; const flush = () => { fs.writeSync(1, lines.join('\n') + '\n'); lines.length = 0; };
globalThis.Realm = { create() { const c = vm.createContext(); vm.runInContext('delete globalThis.console', c); return realms.push(c) - 1; }, eval: (r, t) => vm.runInContext(t, realms[r]), dispose(r) { realms[r] = null; } };
process.on('unhandledRejection', () => {}); process.on('exit', flush);
vm.runInThisContext(`(function () { ${read(require('node:path').join(__dirname, 'programs.js'))}\n})`).apply(null, process.argv.slice(2));
