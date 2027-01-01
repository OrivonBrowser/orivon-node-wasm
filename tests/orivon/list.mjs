// What e2e-node-compilers.test.ts of the browser runs in a site's tab: the tests of ../compilers, ../direct, ../smoke and ../parts, each with its flags and the file that holds the right answer.
//   node24 list.mjs <file.json> [--only <text>] [--most-tiers <n>: of a test of ../parts, its last tier and others in turn] [--tests <another folder tests/>] [--v8 <deps/v8 of a tree>] [compilers|direct|smoke|parts|parts/<component>]...
// The answers are those beside the tests, written by native programs; of ../smoke Node.js 24 of this computer is asked now, as ../smoke/run.sh does.
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const argv = process.argv.slice(2), o = { only: '', 'most-tiers': 99, turn: 0, tests: path.dirname(import.meta.dirname), v8: `${process.env.NW_SRC ?? process.env.SRC ?? ''}/deps/v8` }, given = [];
while (argv.length) { const a = argv.shift(); if (a.startsWith('--')) o[a.slice(2)] = argv.shift(); else given.push(a); }
const [out, ...wanted] = given; if (!wanted.length) wanted.push('compilers', 'direct', 'smoke', 'parts');
const files = {}, runs = [], words = (text = '') => text.split(/\s+/).filter(Boolean), at = (...p) => path.join(o.tests, ...p), read = (f) => fs.readFileSync(f, 'utf8');
const ship = (from, to) => { const bytes = fs.readFileSync(from), text = bytes.toString(); files[to] = Buffer.from(text).equals(bytes) ? text : { base64: bytes.toString('base64') }; return to; };
const HOME = '/orivon/app', list = (dir, end) => fs.existsSync(at(dir)) ? fs.readdirSync(at(dir)).filter((f) => f.endsWith(end)).sort() : [];
const add = (run) => { if (`${run.part}/${run.test}`.includes(o.only)) runs.push(run); };
if (wanted.includes('compilers')) for (const f of list('compilers', '.js')) { const n = f.slice(0, -3), text = read(at('compilers', f));
  const flags = /^\/\/ Flags: (.*)/.exec(text)?.[1]; ship(at('compilers', f), `compilers/${f}`);
  add({ part: 'compilers', test: n, tier: flags ?? 'default', program: 'd8', args: [...words(flags), `${HOME}/compilers/${f}`], cwd: 'compilers', expected: ship(at('compilers', `${n}.txt`), `compilers/${n}.txt`), limit: 600 }); }
for (const f of list('parts/wasm', '.mjs')) ship(at('parts/wasm', f), `parts/wasm/${f}`); // direct/node/exn-ends and parts/names import them, whichever part runs.
if (wanted.includes('direct')) { const flags = '--expose-gc --allow-natives-syntax --trace-wasm-direct';
  for (const f of ['test/mjsunit/wasm/wasm-module-builder.js', 'test/mjsunit/mjsunit.js']) ship(path.join(o.v8, f), `v8/${f}`);
  for (const f of list('direct', '.js')) { const n = f.slice(0, -3); ship(at('direct', f), `direct/${f}`);
    for (const way of ['', '--wasm-direct-eager', '--no-wasm-direct']) add({ part: 'direct', test: n, tier: way || 'default', program: 'd8', args: [...words(flags), ...words(way), `${HOME}/direct/${f}`], cwd: 'v8', cut: [`${HOME}/direct/`],
      expected: ship(at('direct', `${n}.txt`), `direct/${n}.txt`), limit: 600, both: true, direct: way === '' ? 'any' : way === '--wasm-direct-eager' ? 'some' : 'none' }); }
  for (const f of list('direct/node', '.cjs')) { ship(at('direct/node', f), `direct/node/${f}`); files[`direct/node/${f}.txt`] = spawnSync(process.execPath, [at('direct/node', f)], { encoding: 'utf8' }).stdout;
    for (const way of ['--wasm-direct-eager', '--no-wasm-direct']) add({ part: 'direct', test: `node/${f}`, tier: way, program: 'node', args: [way, `${HOME}/direct/node/${f}`], cwd: 'direct', expected: `direct/node/${f}.txt`, limit: 600, both: true }); } }
if (wanted.includes('smoke')) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nw-smoke-')); fs.cpSync(at('smoke/cases'), path.join(dir, 'cases'), { recursive: true });
  for (const f of list('smoke/cases', '.js')) { const n = f.slice(0, -3); ship(at('smoke/cases', f), `smoke/cases/${f}`); if (n === 'fork-child') continue;
    const r = spawnSync('/bin/bash', ['-c', `exec timeout -k 5 60 "$0" ${path.join(dir, 'cases', f)} 2>&1 < /dev/null`, process.execPath], { cwd: dir, encoding: 'utf8' }); files[`smoke/${n}.txt`] = `${r.stdout}status ${r.status}\n`;
    add({ part: 'smoke', test: n, tier: 'default', program: 'node', args: [`cases/${f}`], cwd: 'smoke', expected: `smoke/${n}.txt`, limit: 300, both: true, status: true, env: { PATH: '/usr/bin' } }); }
  fs.rmSync(dir, { recursive: true }); }
if (wanted.some((w) => w.startsWith('parts'))) { const text = read(at('parts/run.mjs')), from = text.indexOf('env = process.env;') + 18; // Its flags for each tier, from its own words.
  const { TIERS, JS } = Function(`${text.slice(from, text.indexOf('\nconst o = {', from)).replace(/^export /gm, '')}\nreturn { TIERS, JS }`)();
  const said = (text, name) => new RegExp(`^// ${name}: (.*)$`, 'm').exec(text.slice(0, 2000))?.[1].trim();
  for (const part of fs.readdirSync(at('parts')).filter((d) => fs.statSync(at('parts', d)).isDirectory()).sort()) { if (!wanted.includes('parts') && !wanted.includes(`parts/${part}`)) continue;
    const own = at('parts', part, 'tiers.txt'), ofPart = fs.existsSync(own) ? words(read(own).replaceAll(',', ' ')) : JS;
    for (const f of fs.readdirSync(at('parts', part))) if (fs.statSync(at('parts', part, f)).isFile()) ship(at('parts', part, f), `parts/${part}/${f}`);
    for (const f of list(`parts/${part}`, '.js')) { const n = f.slice(0, -3), text = read(at('parts', part, f)); if (!files[`parts/${part}/${n}.txt`] && files[`parts/${part}/${n}.txt`] !== '') { console.error(`parts/${part}/${n} has no .txt`); continue; }
      const all = said(text, 'Tiers')?.split(/[\s,]+/) ?? ofPart, others = all.slice(0, -1), some = others.length < o['most-tiers'] ? all : [...Array.from({ length: o['most-tiers'] - 1 }, () => others[o.turn++ % others.length]), all.at(-1)];
      for (const tier of some) if (TIERS[tier] === undefined) throw new Error(`${part}/${n} names a tier that run.mjs does not know: ${tier}`); else add({ part: `parts/${part}`, test: n, tier, program: 'd8', args: [...words(TIERS[tier]), ...words(said(text, 'Flags')), `${HOME}/parts/${part}/${f}`], cwd: 'parts', expected: `parts/${part}/${n}.txt`, limit: +(said(text, 'Limit') ?? 120) * 2 }); } } }
fs.writeFileSync(out, JSON.stringify({ files, runs })); console.log(`${runs.length} runs, ${Object.keys(files).length} files, ${fs.statSync(out).size} bytes`);
