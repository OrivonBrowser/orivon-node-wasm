// fit.mjs <folder of modules>...: what each function is charged for the engine's stack against what its frame takes: by the native d8 of this computer in both tiers, and by each engine of NW_ARM64,
// commands with `;` between them (`qemu-aarch64 -L <root> node;...`), read by code-arm64.cjs. MAX: modules of so many bytes alone. N: how many lines. OUT: a file for all numbers.
import { createHash } from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path';
import { engine, parse } from './frames.mjs';
const LARGEST = +(process.env.MAX || 1e6), known = new Set, modules = [];
for (const folder of process.argv.slice(2)) for (const name of readdirSync(folder).sort()) { const file = path.resolve(folder, name), bytes = readFileSync(file), sum = createHash('sha1').update(bytes).digest('hex');
  if (known.has(sum) || bytes.length > LARGEST) continue; known.add(sum);
  let m; try { m = parse(bytes); } catch (e) { console.log('parse', file, String(e)); continue; }
  if (m.funcs.some((f) => f.charge || f.sub)) modules.push({ file, funcs: m.funcs, frames: {} }); }
// Parameters that are not in registers lie on the stack beside the frame: [general registers, those of floating point and vectors].
const onStack = (types, [general, floating]) => { let g = 0, f = 0, bytes = 0; for (const t of types) { if ('fdv'.includes(t)) { if (++f > floating) bytes += t === 'v' ? 16 : 8; } else if (++g > general) bytes += 8; } return bytes; };
const X64 = [5, 6], ARM64 = [6, 8], ways = [];
const TIERS = { tf: ['--no-liftoff', '--no-wasm-inlining'], lo: ['--liftoff-only'] };
for (const [tier, flags] of Object.entries(TIERS)) { ways.push(['x64 ' + tier, X64]); for (const m of modules) { const of = engine(m.file, flags); m.frames['x64 ' + tier] = new Map(Object.entries(of).map(([i, f]) => [+i, f.sub + 32])); } }
const scratch = mkdtempSync(path.join(tmpdir(), 'frames-')), list = path.join(scratch, 'list'), out = path.join(scratch, 'out'); writeFileSync(list, JSON.stringify(modules.map((m) => m.file)));
for (const [n, command] of (process.env.NW_ARM64 || '').split(';').filter(Boolean).entries()) for (const [tier, flags] of Object.entries(TIERS)) { const way = `arm64.${n} ${tier}`, [program, ...first] = command.trim().split(/\s+/); ways.push([way, ARM64]);
  const r = spawnSync(program, [...first, '--perf-basic-prof', '--no-wasm-code-gc', '--no-wasm-lazy-compilation', '--max-old-space-size=8000', ...flags, path.join(import.meta.dirname, 'code-arm64.cjs'), list, out], { encoding: 'utf8' });
  if (r.status !== 0) { console.log(way, r.status ?? r.signal, r.stderr.slice(0, 300)); process.exit(1); } if (r.stdout) console.log(r.stdout.slice(0, 1000));
  const of = new Map(JSON.parse(readFileSync(out))); for (const m of modules) m.frames[way] = new Map(of.get(m.file)); }
rmSync(scratch, { recursive: true });
const all = []; for (const m of modules) for (const f of m.funcs) { // Direct code is charged by its frame in memory, of which the engine's is at most four times.
  const charge = +(f.charge.split(',')[0] || 4 * f.sub || 0), takes = Object.fromEntries(ways.map(([way, registers]) => [way, (m.frames[way].get(f.index) ?? NaN) + onStack(f.types, registers)]));
  if (!Object.values(takes).some(Number.isNaN)) all.push({ file: m.file, ...f, charge, takes, most: Math.max(...Object.values(takes)) }); }
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(all));
const charged = all.filter((f) => f.charge >= 80), at = (list, part) => list[Math.min(list.length - 1, Math.floor(list.length * part))]?.toFixed(2);
console.log(modules.length, 'modules', all.length, 'functions', charged.length, 'charged; under:', charged.filter((f) => f.most > f.charge).length);
for (const [way] of ways) { const used = charged.map((f) => f.takes[way] / f.charge).sort((a, b) => a - b); console.log(way, 'of the charge: median', at(used, .5), 'p90', at(used, .9), 'p99', at(used, .99), 'most', at(used, 1), 'under', used.filter((u) => u > 1).length); }
for (const f of charged.sort((a, b) => b.most / b.charge - a.most / a.charge).slice(0, +(process.env.N || 10))) console.log((f.most / f.charge).toFixed(2), `${f.file} #${f.index} p${f.params} i${f.i32} l${f.i64} f${f.f} v${f.v} len ${f.len} charge ${f.charge}`, JSON.stringify(f.takes));
