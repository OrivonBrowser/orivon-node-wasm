// The same as modules.js, but each module is run in a second thread, which got it by postMessage, before, while or after the main thread runs it (by its number): a line has the answer of each thread.
const pack = readbuffer(arguments[0]), view = new DataView(pack), only = arguments[1] === undefined ? undefined : +arguments[1];
function side() {
const SETS = [['0', '1', '-1', '2147483647', '7'], ['-1', '65535', '65536', '-2147483648', '3'], ['4294967295', '9223372036854775807', '8', '0', '-9223372036854775808'], [null, '5', null, '1', '64']];
const tell = (v) => v === null ? 'null' : Array.isArray(v) ? '[' + v.map(tell).join() + ']' : typeof v === 'number' ? Object.is(v, -0) ? '-0' : String(v) : typeof v === 'bigint' ? v + 'n' : typeof v === 'object' || typeof v === 'function' ? typeof v : typeof v + ':' + String(v);
const why = (e) => e instanceof WebAssembly.Exception ? 'exception' : `${e?.name}: ${String(e?.message).replace(/ @\+\d+/, '').replace('operation does not support unaligned accesses', 'memory access out of bounds').replace(/offset \d{10,}/, 'offset far')}`;
let limits = 0; const deep = (e) => { if (e instanceof RangeError || /too large/.test(e?.message)) limits++; };
function run(bytes, log) {
  let m = bytes; if (!(m instanceof WebAssembly.Module)) try { m = new WebAssembly.Module(bytes); } catch (e) { log('module ' + why(e)); return; }
  const env = {}; for (const i of WebAssembly.Module.imports(m)) (env[i.module] ??= {})[i.name] = i.kind === 'function' ? (...a) => { log('import ' + i.name + ' ' + a.map(tell).join()); return '3'; } : i.kind === 'global' ? 1 : undefined;
  let x; try { x = new WebAssembly.Instance(m, env).exports; } catch (e) { deep(e); log('instance ' + why(e)); return; }
  const names = Object.keys(x), globals = names.filter((n) => x[n] instanceof WebAssembly.Global), read = (g) => { try { return tell(g.value); } catch (e) { return why(e); } };
  const fuel = globals.filter((n) => { try { return x[n].value === 1000; } catch { return false; } }).at(-1), fill = () => { if (fuel !== undefined) try { x[fuel].value = 1000; } catch {} };
  for (let round = 0; round < 3; round++) for (const n of names) if (typeof x[n] === 'function') for (let k = 0; k < SETS.length; k++) { const f = x[n]; if (k && !f.length) break; fill(); let r; try { r = tell(f(...Array.from({ length: f.length }, (_, i) => SETS[k][(i + round) % 5]))); } catch (e) { r = why(e); deep(e); } log(`${n}(${k}) ${r}`); }
  for (const n of globals) log(`global ${n} ${read(x[n])}`);
  for (const n of names) { const v = x[n]; if (v instanceof WebAssembly.Table) { const l = []; for (let i = 0, e = Number(v.length); i < Math.min(e, 50); i++) { let t; try { t = tell(v.get(i)); } catch { try { t = tell(v.get(BigInt(i))); } catch (e) { t = why(e); } } l.push(t); } log(`table ${n} ${v.length} ${l.join()}`); }
    if (v instanceof WebAssembly.Memory) { if (v.buffer.byteLength > 1 << 29) { limits++; continue; } const w = new Int32Array(v.buffer); let h = 0; for (let i = 0; i < w.length; i++) { const y = w[i]; if (y) h = Math.imul(h ^ y ^ i, 0x01000193); } log(`memory ${n} ${w.length} ${h >>> 0}`); } }
}

const hash = (m, told) => { let h = 0x811c9dc5, lines = 0; limits = 0; run(m, (t) => { lines++; if (told) print(t); for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193); h = Math.imul(h ^ 10, 0x01000193); }); return limits ? 'STACK' : (h >>> 0).toString(16); };
globalThis.hash = hash; globalThis.onmessage = ({ data }) => postMessage(hash(data)); }
side(); const w = new Worker(side, { type: 'function' });
for (let at = 0; at < pack.byteLength;) { const id = view.getUint32(at, true), n = view.getUint32(at + 4, true), bytes = new Uint8Array(pack, at + 8, n); at += 8 + n; if (only !== undefined && id !== only) continue;
  let m, a, b; try { m = new WebAssembly.Module(bytes); } catch { print(`${id} no 0`); continue; }
  if (id % 3 === 0) { a = hash(m, only !== undefined); w.postMessage(m); b = w.getMessage(); } else if (id % 3 === 1) { w.postMessage(m); a = hash(m); b = w.getMessage(); } else { w.postMessage(m); b = w.getMessage(); a = hash(m); }
  print(`${id} ${a === 'STACK' || b === 'STACK' ? 'STACK' : a + (a === b ? '' : 'x' + b)} 0`); }
w.terminate();
