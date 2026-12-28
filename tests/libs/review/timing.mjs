// timing.mjs: the t-test of dudect over timing.c. In Node.js: timing.mjs <program.wasm> <runs> [<op name part>]. In a page: import { measure } from it.
// |t| over 4.5 says that the time depends on the secret; many runs find small differences, and a busy machine hides them.
export async function measure (bytes, runs, only, say) {
  const module = await WebAssembly.compile(bytes), memory = new WebAssembly.Memory({ initial: 200, maximum: 65536, shared: true }), imports = {}
  for (const { module: from, name, kind } of WebAssembly.Module.imports(module)) {
    imports[from] ??= {}
    imports[from][name] = kind === 'memory' ? memory
      : name === 'random_get' ? (at, size) => { new Uint8Array(memory.buffer, at >>> 0, size).fill(7); return 0 }
      : name === 'args_sizes_get' || name === 'environ_sizes_get' ? (a, b) => { const v = new DataView(memory.buffer); v.setUint32(a, 0, true); v.setUint32(b, 0, true); return 0 }
      : name === 'syscall' ? () => -38n : (...a) => name === 'args_get' || name === 'environ_get' || name === 'preempt' ? 0 : 8
  }
  const x = (await WebAssembly.instantiate(module, imports)).exports
  x.__wasm_call_ctors()
  const text = (at) => { let s = ''; for (const m = new Uint8Array(memory.buffer); m[at]; at++) s += String.fromCharCode(m[at]); return s }
  for (let op = 0, at; (at = x.tt_name(op)) !== 0; op++) {
    const name = text(at); if (!name.includes(only)) continue
    const count = Math.ceil(runs / x.tt_batch(op)), times = new Float64Array(count), kinds = new Uint8Array(count), coin = new Uint8Array(count)
    for (let i = 0; i < count; i += 65536) crypto.getRandomValues(coin.subarray(i, Math.min(count, i + 65536)))
    for (let i = 0; i < 3000 / Math.sqrt(x.tt_batch(op)); i++) { x.tt_prepare(op, i & 1); x.tt_run(op) }   // until the engine has done with compiling
    for (let i = 0; i < count; i++) { const random = coin[i] & 1; kinds[i] = random; x.tt_prepare(op, random); const from = performance.now(); x.tt_run(op); times[i] = performance.now() - from }
    // dudect's crops: the slowest measurements are other programs' work, and where they are cut is tried at many places.
    const sorted = times.slice().sort(); let worst = 0, at2 = 0, means = []
    for (let c = 0; c <= 30; c++) {
      const limit = c === 0 ? Infinity : sorted[Math.min(count - 1, Math.floor(count * (1 - Math.pow(0.5, 10 * (c + 1) / 31))))], n = [0, 0], mean = [0, 0], m2 = [0, 0]
      for (let i = 0; i < count; i++) if (times[i] < limit) { const k = kinds[i], d = times[i] - mean[k]; mean[k] += d / ++n[k]; m2[k] += d * (times[i] - mean[k]) }
      if (n[0] < 200 || n[1] < 200) continue
      const t = (mean[0] - mean[1]) / Math.sqrt(m2[0] / (n[0] - 1) / n[0] + m2[1] / (n[1] - 1) / n[1])
      if (Math.abs(t) > Math.abs(worst)) { worst = t; at2 = c; means = mean }
    }
    say(`${name.padEnd(36)} ${String(count * x.tt_batch(op)).padStart(8)} runs  |t| ${Math.abs(worst).toFixed(2).padStart(7)}  ${Math.abs(worst) > 4.5 ? 'DEPENDS ON THE SECRET' : 'no difference found'}  (crop ${at2}, ${means.map((v) => (v * 1000 / x.tt_batch(op)).toFixed(3)).join(' and ')} us fixed and random, median ${(sorted[count >> 1] * 1000 / x.tt_batch(op)).toFixed(3)})`)
  }
}
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('timing.mjs')) {
  const { readFileSync } = await import('node:fs')
  await measure(readFileSync(process.argv[2]), Number(process.argv[3] ?? 1e6), process.argv[4] ?? '', (line) => console.log(line))
}
