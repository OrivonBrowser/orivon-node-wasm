// run.mjs --host <orivon-shim> [--programs <folder with d8 and icudt.dat>] [--node <folder with node.wasm and icudt.dat>] [--v8 <folder with V8's test/mjsunit/wasm/wasm-module-builder.js>] [--jobs 2] [--only <text>] [--arm 1] [--results <file.tsv>]
// The programs on this computer's own processor and system, on the Node host, held to what native V8 printed (the .txt files): the questions of ../parts/threads/arm,
// ../compilers, ../direct and every tier of ../parts. For Windows, macOS and ARM, so it needs node 24 and no shell. A folder of its own is the program's disk, so that no
// path of this computer is in the guest. --node asks the program that ships, the program/ of the npm package, the cases of ../smoke, held to what Node.js 24 printed on Linux (node/*.txt, by record-node.sh).
// Without --programs nothing else is asked. Without --v8 (default: the programs' folder) the tests that load V8's helper are left out, and named. --arm is how much the tests of ../parts/threads/arm ask. Exit 1 when a run is wrong.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
const here = import.meta.dirname, tests = path.join(here, '..');
const o = { host: '', programs: '', node: '', v8: '', jobs: '2', only: '', arm: '1', results: '' };
for (let i = 2; i < process.argv.length; i++) o[process.argv[i].slice(2)] = process.argv[++i];
if (!o.host || (!o.programs && !o.node)) { console.error('usage: run.mjs --host <orivon-shim> [--programs <folder with d8 and icudt.dat>] [--node <folder with node.wasm and icudt.dat>]'); process.exit(64); }
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const words = (text) => (text ?? '').split(/\s+/).filter(Boolean);
const said = (text, name) => new RegExp(`^// ${name}: (.*)$`, 'm').exec(text.slice(0, 2000))?.[1].trim();
// The tiers of ../parts/run.mjs, read from it as ../orivon/list.mjs does.
const runner = read(path.join(tests, 'parts/run.mjs'));
const { TIERS, JS } = Function(`${runner.slice(runner.indexOf('env = process.env;') + 'env = process.env;'.length, runner.indexOf('\nconst o = {')).replace(/^export /gm, '')}\nreturn { TIERS, JS };`)();

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'nw-machine-'));
process.on('exit', () => fs.rmSync(stage, { recursive: true, force: true }));
fs.mkdirSync(path.join(stage, 'p'));
for (const file of o.programs ? ['d8', 'icudt.dat'] : []) fs.copyFileSync(path.join(o.programs, file), path.join(stage, 'p', file));
for (const folder of ['parts', 'compilers', 'direct']) fs.cpSync(path.join(tests, folder), path.join(stage, 't', folder), { recursive: true });

const helper = 'test/mjsunit/wasm/wasm-module-builder.js', v8 = o.v8 || o.programs, helped = fs.existsSync(path.join(v8, helper));
if (helped) fs.cpSync(path.join(v8, helper), path.join(stage, 'v8', helper), { recursive: true });
const runs = [], left = [];
const add = (name, file, flags, more = {}) => runs.push({ name, args: [...flags, `/t/${file}`], limit: 120, ...more });

if (o.node) {
  for (const folder of ['usr/bin', 'usr/lib/node', 'tmp']) fs.mkdirSync(path.join(stage, folder), { recursive: true });
  fs.copyFileSync(path.join(o.node, 'node.wasm'), path.join(stage, 'usr/bin/node'));
  fs.copyFileSync(path.join(o.node, 'icudt.dat'), path.join(stage, 'usr/lib/node/icudt.dat'));
  fs.cpSync(path.join(tests, 'smoke/cases'), path.join(stage, 'w/cases'), { recursive: true });
  for (const file of fs.readdirSync(path.join(here, 'node')).filter((f) => f.endsWith('.txt')).sort()) {
    add(`node/${file.slice(0, -4)}`, '', [], { node: true, args: [`cases/${file.slice(0, -4)}.js`], expected: path.join(here, 'node', file), cwd: '/w' });
  }
}

// The questions of ../parts/threads/arm/run.sh, one for one.
const arm = Number(o.arm);
const share = ['--allow-natives-syntax', '--expose-gc', '--harmony-struct', '--shared-string-table'];
for (const t of ['', '--always-sparkplug --no-maglev --no-turbofan', '--jit-fuzzing --no-turbofan', '--jit-fuzzing --no-maglev', '--liftoff-only', '--no-liftoff --no-wasm-lazy-compilation', '--wasm-direct-eager']) {
  add(`arm/litmus ${t}`, 'parts/threads/arm/litmus.js', words(t), { after: ['--', String(400 * arm)], limit: 600 });
}
for (const t of ['', '--jit-fuzzing --concurrent-recompilation --stress-incremental-marking', '--turbolev --jit-fuzzing --concurrent-recompilation', '--no-liftoff --no-wasm-lazy-compilation', '--wasm-direct-eager']) {
  add(`arm/publish ${t}`, 'parts/threads/arm/publish.js', [...share, ...words(t)], { after: ['--', String(10 * arm)], limit: 600 });
}
for (const t of ['--liftoff-only', '--no-liftoff --no-wasm-lazy-compilation', '--wasm-direct-eager']) add(`arm/grow ${t}`, 'parts/threads/arm/grow.js', words(t), { limit: 600 });

for (const file of fs.readdirSync(path.join(tests, 'compilers')).filter((f) => f.endsWith('.js')).sort()) {
  const text = read(path.join(tests, 'compilers', file));
  if (/^load\(/m.test(text)) continue;
  add(`compilers/${file.slice(0, -3)}`, `compilers/${file}`, words(/^.. Flags: (.*)$/.exec(text.split('\n', 1)[0])?.[1]), { expected: path.join(tests, 'compilers', file.replace(/js$/, 'txt')), limit: 300 });
}

for (const file of fs.readdirSync(path.join(tests, 'direct')).filter((f) => f.endsWith('.js')).sort()) {
  if (!helped && read(path.join(tests, 'direct', file)).includes(helper)) { left.push(`direct/${file}`); continue; }
  for (const way of ['', '--wasm-direct-eager', '--wasm-direct-eager --wasm-code-max-whole-joins=20 --wasm-code-part-joins=8', '--no-wasm-direct']) {
    add(`direct/${file.slice(0, -3)} ${way}`, `direct/${file}`, ['--expose-gc', '--allow-natives-syntax', ...words(way)], { expected: path.join(tests, 'direct', file.replace(/js$/, 'txt')), engineStack: '1', limit: 300, cwd: helped ? '/v8' : '/' });
  }
}

for (const part of fs.readdirSync(path.join(tests, 'parts')).sort()) {
  const folder = path.join(tests, 'parts', part);
  if (!fs.statSync(folder).isDirectory()) continue;
  const own = path.join(folder, 'tiers.txt'), ofPart = fs.existsSync(own) ? read(own).trim().split(/[\s,]+/) : JS;
  for (const file of fs.readdirSync(folder).filter((f) => f.endsWith('.js')).sort()) {
    const text = read(path.join(folder, file));
    for (const tier of said(text, 'Tiers')?.split(/[\s,]+/) ?? ofPart) {
      add(`parts/${part}/${file.slice(0, -3)} ${tier}`, `parts/${part}/${file}`, [...words(TIERS[tier]), ...words(said(text, 'Flags'))], { expected: path.join(folder, file.replace(/js$/, 'txt')), limit: Number(said(text, 'Limit') ?? 120) });
    }
  }
}

const todo = runs.filter((r) => r.name.includes(o.only) && (r.node || o.programs));
const one = (run) => new Promise((done) => {
  const args = ['--experimental-wasm-exnref', '--wasm-lazy-validation', '--max-old-space-size=4096', '--no-wasm-code-gc', path.join(o.host, 'scripts/wasix-run.mjs'),
    '--dir', stage, '--cwd', run.cwd ?? '/', '--env', 'TZ=UTC', ...(run.node
      ? ['--path', '/usr/bin/node', '--argv0', '/usr/bin/node', '--env', 'HOME=/tmp', '--env', 'PATH=/usr/bin', path.join(stage, 'usr/bin/node')]
      : ['--unmarked', '--env', 'NODE_ICU_DATA=/p/icudt.dat', ...(run.engineStack ? ['--engine-stack', run.engineStack] : []), path.join(stage, 'p/d8')]), ...run.args, ...(run.after ?? [])];
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '', late = false;
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  const timer = setTimeout(() => { late = true; child.kill('SIGKILL'); }, run.limit * 3000);
  child.on('close', (code, signal) => { clearTimeout(timer); done({ code: late ? 'late' : code ?? signal, out: out.replace(/\r\n/g, '\n'), err }); });
});

// Where two texts differ first: the line, the character, and both from a little before it.
const differs = (got, expected) => {
  const a = got.split('\n'), b = expected.split('\n'), i = b.findIndex((l, k) => l !== a[k]);
  if (i < 0) return '';
  const x = a[i], y = b[i];
  if (x === undefined) return `; line ${i + 1} is missing, native ${JSON.stringify(y.slice(0, 160))}`;
  let at = 0; while (at < y.length && x[at] === y[at]) at++;
  const part = (l) => JSON.stringify(l.slice(Math.max(0, at - 20), at + 100));
  return `; line ${i + 1} (${JSON.stringify(y.slice(0, 20))}), character ${at + 1}: ${part(x)}, native ${part(y)}`;
};

// A row as each run ends, so that a job that is stopped by its time has said what it did.
if (o.results) fs.writeFileSync(o.results, `# ${os.platform()} ${os.arch()}, ${todo.length} runs\n`);
let next = 0, wrong = 0;
await Promise.all(Array.from({ length: Number(o.jobs) }, async () => {
  while (next < todo.length) {
    const run = todo[next++], from = Date.now(), r = await one(run);
    // direct's answers were recorded with the folder stripped from each path, and count the lines that say direct code was made.
    const got = run.name.startsWith('direct/') ? r.out.split('\n').filter((l) => !l.startsWith('[direct code: ')).join('\n').replaceAll('/t/direct/', '') : run.node ? `${r.out}status ${r.code}\n` : r.out;
    const expected = run.expected === undefined ? undefined : read(run.expected);
    const right = (r.code === 0 || run.node) && (expected === undefined || got.trimEnd() === expected.trimEnd());
    if (!right) {
      wrong++;
      console.log(`WRONG ${run.name}: ends with ${r.code}${differs(got, expected ?? got)}; ${r.err.trim().slice(0, 300)}`);
    } else if (run.name.startsWith('arm/')) console.log(`ok ${run.name}: ${got.trim().split('\n').slice(-3).join(' | ').slice(0, 200)}`);
    if (o.results) fs.appendFileSync(o.results, `${run.name}\t${right ? 'ok' : `wrong ${r.code}`}\t${Date.now() - from}\n`);
  }
}));
if (left.length && o.programs) console.log(`left out, without ${helper}: ${left.join(' ')}`);
console.log(`${os.platform()} ${os.arch()}: ${todo.length} runs, ${todo.length - wrong} right, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
