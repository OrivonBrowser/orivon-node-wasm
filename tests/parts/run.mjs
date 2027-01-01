// The parts of V8's compilers, each asked what it does: every test here in every compiler that its component names, on one engine, held to what native V8 prints.
//   node24 run.mjs [--engine tab|host|checks|native] [--tiers a,b] [--jobs 2] [--only <text>] [--results <file.tsv>] [<component>...]
//   node24 run.mjs --record [<component>...]     writes <name>.txt with the native d8, which must print the same in each of the tiers
// A test is <component>/<name>.js for d8. Its first lines may say `// Flags: ...`, `// Tiers: ...` (names of TIERS below, else those of tiers.txt of its folder, else JS) and `// Limit: <seconds>`.
// NW_D8 and NW_D8_CHECKS are commands that run our d8 on the Node host (engines host, checks), NW_NATIVE_D8 the native one; engine tab takes NW_PROGRAMS/d8, and CHROME names Orivon's Electron.
// NW_TAB_COUNT=<folder below the disk>: where a d8 that counts (NW_COUNT=1) writes. One line a test and tier that is not right; the last line counts all. Exit 1 when one is not right.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync, spawn, spawnSync } from 'node:child_process';
const here = import.meta.dirname, env = process.env;
export const TIERS = {
  jitless: '--jitless', ignition: '--no-sparkplug --no-maglev --no-turbofan', sparkplug: '--always-sparkplug --no-maglev --no-turbofan', maglev: '--jit-fuzzing --no-turbofan', turbofan: '--jit-fuzzing --no-maglev',
  tiers: '--jit-fuzzing', default: '', turbolev: '--turbolev --jit-fuzzing', osr: '--jit-fuzzing --always-osr', threads: '--jit-fuzzing --concurrent-recompilation',
  alwaysturbofan: '--no-maglev --invocation-count-for-turbofan=4 --minimum-invocations-after-ic-update=2 --no-lazy-feedback-allocation', alwaysturbolev: '--turbolev --no-maglev --invocation-count-for-turbofan=4 --minimum-invocations-after-ic-update=2 --no-lazy-feedback-allocation', deoptmaglev: '--jit-fuzzing --no-turbofan --deopt-every-n-times=61', deoptturbofan: '--jit-fuzzing --no-maglev --deopt-every-n-times=499',
  regexpint: '--regexp-interpret-all --no-regexp-results-cache', regexpjit: '--regexp-jit-all --no-regexp-results-cache', regexpbig: '--no-regexp-optimization --no-regexp-results-cache', regexptier: '--regexp-tier-up-ticks=1 --no-regexp-results-cache',
  liftoff: '--liftoff-only', wasmturbo: '--no-liftoff --no-wasm-lazy-compilation', wasmtier: '--wasm-tiering-budget=50', direct: '--wasm-direct-eager', nodirect: '--no-wasm-direct', nodirectturbo: '--no-wasm-direct --no-liftoff --no-wasm-lazy-compilation' };
const JS = ['ignition', 'sparkplug', 'maglev', 'turbofan', 'turbolev', 'default'];
// The native d8 has no direct code: there these are V8's own optimizing compiler.
const NATIVE = { direct: TIERS.wasmturbo, nodirect: '', nodirectturbo: TIERS.wasmturbo };
const o = { engine: 'tab', jobs: '2', only: '', tiers: '', results: '' }, wanted = [];
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a === '--record') o.record = true; else if (a.startsWith('--')) o[a.slice(2)] = process.argv[++i]; else wanted.push(a.replace(/\/$/, '')); }
const read = (file) => fs.readFileSync(file, 'utf8'), said = (text, name) => new RegExp(`^// ${name}: (.*)$`, 'm').exec(text.slice(0, 2000))?.[1].trim();
const tests = [];
for (const part of fs.readdirSync(here).filter((d) => fs.statSync(path.join(here, d)).isDirectory()).sort()) {
  if (wanted.length && !wanted.includes(part)) continue;
  const own = path.join(here, part, 'tiers.txt'), ofPart = fs.existsSync(own) ? read(own).trim().split(/[\s,]+/) : JS;
  for (const file of fs.readdirSync(path.join(here, part)).filter((f) => f.endsWith('.js')).sort()) {
    if (!`${part}/${file}`.includes(o.only)) continue; const text = read(path.join(here, part, file));
    tests.push({ part, name: `${part}/${file.slice(0, -3)}`, file: path.join(here, part, file), flags: said(text, 'Flags') ?? '', tiers: o.tiers ? o.tiers.split(',') : said(text, 'Tiers')?.split(/[\s,]+/) ?? ofPart, limit: +(said(text, 'Limit') ?? 120) }); } }
const words = (text) => text.split(/\s+/).filter(Boolean), out = fs.mkdtempSync(path.join(os.tmpdir(), 'nw-parts-'));
process.on('exit', () => fs.rmSync(out, { recursive: true, force: true }));
const native = (t, tier) => { const r = spawnSync(env.NW_NATIVE_D8, [...words(NATIVE[tier] ?? TIERS[tier]), ...words(t.flags), t.file], { encoding: 'utf8', timeout: t.limit * 1000, maxBuffer: 1 << 28, env: { ...env, TZ: 'UTC' } }); return { code: r.status ?? r.signal, out: r.stdout, err: r.stderr }; };
if (o.record) { let bad = 0;
  for (const t of tests) { let first; for (const tier of t.tiers) { const r = native(t, tier); first ??= r; if (r.code !== 0 || r.out !== first.out) { bad++; console.log(`NOT RECORDED ${t.name}: the native d8 in ${tier} ends with ${r.code}${r.out === first.out ? '' : ' and prints something else than in ' + t.tiers[0]}: ${(r.err || r.out).slice(0, 300)}`); first = undefined; break; } }
    if (first) fs.writeFileSync(t.file.replace(/js$/, 'txt'), first.out); }
  console.log(`${tests.length - bad} of ${tests.length} recorded`); process.exit(bad ? 1 : 0); }
// One tab, many programs, one after another: ../tab-engine/serve.mjs, which answers a line for each. A page that died or a program out of time gets a new one.
class Tab { constructor (n) { this.n = n; }
  begin () { const files = ['1', '2'].map((d) => path.join(out, `${this.n}.${d}`)); this.fds = files.map((f) => fs.openSync(f, 'a+')); this.files = files;
    this.child = spawn(env.NW_NODE24 ?? process.execPath, [path.join(here, '../tab-engine/serve.mjs'), 'serve', page, disk, path.join(disk, 'usr/bin/d8'), '/usr/bin/d8'], { stdio: ['pipe', ...this.fds, 'pipe'], detached: true });
    this.text = ''; this.child.stdio[3].on('data', (d) => { this.text += d; for (let i; (i = this.text.indexOf('\n')) >= 0;) { this.told?.(this.text.slice(0, i)); this.text = this.text.slice(i + 1); } });
    this.child.on('exit', () => this.told?.('gone')); this.child.stdin.on('error', () => {}); return this.line(120); }
  line (seconds) { return new Promise((done) => { const late = setTimeout(() => { this.told = undefined; done('late'); }, seconds * 1000); this.told = (l) => { clearTimeout(late); this.told = undefined; done(l); }; }); }
  end () { if (!this.child) return; const c = this.child; this.child = undefined; c.removeAllListeners('exit'); try { process.kill(-c.pid, 'SIGKILL'); } catch {} for (const f of this.fds) fs.closeSync(f); }
  async run (args, limit) { if (!this.child && await this.begin() !== 'ready') { const err = read(this.files[1]); this.end(); throw new Error(`the tab did not start: ${err.slice(-600)}`); }
    for (const f of this.fds) fs.ftruncateSync(f, 0); const answer = this.line(limit);
    const given = ['PATH=/usr/bin:/bin', 'HOME=/tmp', 'TZ=UTC', ...(env.NW_TAB_COUNT ? [`NW_COUNT_DIR=${env.NW_TAB_COUNT}`] : [])];
    this.child.stdin.write(JSON.stringify({ args, env: given, cwd: '/tmp' }) + '\n'); const said = await answer, r = { code: /^\d+$/.test(said) ? +said : said, out: read(this.files[0]), err: read(this.files[1]) };
    if (said === 'late' || said === 'gone' || ++this.count >= 60) { this.count = 0; this.end(); } return r; } count = 0; }
let disk, page;
if (o.engine === 'tab') { disk = env.NW_PARTS_DISK ?? path.join(out, 'disk'); page = path.join(out, 'page'); const p = env.NW_PROGRAMS;
  for (const d of ['usr/bin', 'usr/lib/node', 'tmp', 'dev', 'etc']) fs.mkdirSync(path.join(disk, d), { recursive: true }); const lay = (from, to) => { if (!fs.existsSync(to) || fs.statSync(to).mtimeMs < fs.statSync(from).mtimeMs) fs.copyFileSync(from, to); };
  lay(path.join(p, 'd8'), path.join(disk, 'usr/bin/d8')); lay(path.join(p, 'icudt.dat'), path.join(disk, 'usr/lib/node/icudt.dat'));
  fs.cpSync(here, path.join(disk, here), { recursive: true }); if (env.NW_TAB_COUNT) fs.mkdirSync(path.join(disk, env.NW_TAB_COUNT), { recursive: true });
  execFileSync(process.execPath, [path.join(here, '../tab-engine/serve.mjs'), 'build', page], { stdio: 'inherit' }); }
const engines = { native: async (t, tier) => native(t, tier), tab: (t, tier, tab) => tab.run([...words(TIERS[tier]), ...words(t.flags), t.file], t.limit) };
engines.host = engines.checks = (t, tier) => new Promise((done) => { const p = spawn('/bin/bash', ['-c', `exec timeout -k 5 ${t.limit * (o.engine === 'checks' ? +(env.NW_CHECKS_FACTOR ?? 10) : 2)} ${o.engine === 'checks' ? env.NW_D8_CHECKS : env.NW_D8} ${TIERS[tier]} ${t.flags} ${t.file}`], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...env, TZ: 'UTC' } }); const r = { out: '', err: '' };
  p.stdout.on('data', (d) => { r.out += d; }); p.stderr.on('data', (d) => { r.err += d; }); p.on('close', (code) => done({ ...r, code: code === 124 ? 'late' : code })); });
const todo = tests.flatMap((t) => t.tiers.map((tier) => ({ t, tier }))), rows = []; let next = 0, wrong = 0;
const why = (r, expected) => { if (r.out === expected) return `ends with ${r.code}: ${r.err.trim().split('\n').slice(0, 3).join(' | ').slice(0, 400)}`; const a = r.out.split('\n'), b = expected.split('\n'), i = b.findIndex((l, k) => l !== a[k]); const x = a[i] ?? '', y = b[i] ?? ''; let at = 0; while (at < y.length && x[at] === y[at]) at++; const from = Math.max(0, at - 20); return `ends with ${r.code}; line ${i + 1} (${JSON.stringify(y.slice(0, 20))}), character ${at + 1}: ${JSON.stringify(x.slice(from, from + 120))}, native ${JSON.stringify(y.slice(from, from + 120))}${r.err ? '; ' + r.err.trim().slice(0, 300) : ''}`; };
await Promise.all(Array.from({ length: +o.jobs }, async (_, n) => { const tab = o.engine === 'tab' ? new Tab(n) : undefined;
  while (next < todo.length) { const { t, tier } = todo[next++], from = Date.now(), file = t.file.replace(/js$/, 'txt'); let r = fs.existsSync(file) ? await engines[o.engine](t, tier, tab) : { code: 'no .txt', out: '', err: 'run --record first' };
    if (/unknown flag/.test(r.err)) r = { ...r, code: 'a flag this d8 lacks' }; const expected = fs.existsSync(file) ? read(file) : '', right = r.code === 0 && r.out === expected; if (!right) { wrong++; console.log(`WRONG ${t.name} ${tier}: ${why(r, expected)}`); } rows.push([t.name, tier, right ? 'ok' : `wrong ${r.code}`, Date.now() - from].join('\t')); }
  tab?.end(); }));
if (o.results) fs.writeFileSync(o.results, `# engine ${o.engine}, d8 ${o.engine === 'tab' ? execFileSync('sha256sum', [path.join(env.NW_PROGRAMS, 'd8')], { encoding: 'utf8' }).slice(0, 12) : ''}\n${rows.sort().join('\n')}\n`);
console.log(`${o.engine}: ${tests.length} tests, ${todo.length} runs, ${todo.length - wrong} right, ${wrong} wrong`); process.exit(wrong ? 1 : 0);
