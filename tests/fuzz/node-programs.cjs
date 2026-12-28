// `NEVER` for a program that waits for what does not come.
// programs.js for the programs of make-nodevm.mjs, which wait: each runs in a context of its own, one after the other. node [flags] --experimental-vm-modules node-programs.cjs <file.json> [show]
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'); const text = fs.readFileSync(path.join(__dirname, 'programs.js'), 'utf8'), prelude = /const PRELUDE = `([^]*?)\n`;/.exec(text)[1], hash = eval(/const hash = (.*);/.exec(text)[1]);
const print = (s) => fs.writeSync(1, s + '\n'); process.on('unhandledRejection', () => {}); process.removeAllListeners('warning'); process.on('warning', () => {});
(async () => { const at = process.argv.indexOf('--') < 0 ? 2 : process.argv.indexOf('--') + 1, full = process.argv.includes('show');
  for (const [seed, t] of JSON.parse(fs.readFileSync(process.argv[at], 'utf8'))) { const c = vm.createContext({ HOST: { vm, gc: globalThis.gc, setTimeout } }); let end = '';
    vm.runInContext(`const FULL = ${full};` + eval('`' + prelude + '`'), c); let clock; try { const never = new Promise((y) => { clock = setTimeout(y, 200000, 'NEVER'); }); if (await Promise.race([never, vm.runInContext(`(async () => { ${t}\n})()`, c, { importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER })]) === 'NEVER') { print(`${seed} NEVER 0`); continue; } } catch (e) { end = 'ended by ' + e; } finally { clearTimeout(clock); }
    const log = JSON.parse(vm.runInContext('log.push(folded + " " + count); JSON.stringify(log)', c)); log.push(end); if (full) for (const l of log) print(l); print(`${seed} ${vm.runInContext('stack', c) ? 'STACK' : hash(log)} ${log.length}`); }
  print('END'); })();
