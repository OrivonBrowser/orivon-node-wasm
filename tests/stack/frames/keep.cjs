// node --require keep.cjs <orivon-shim>/scripts/wasix-run.mjs ...: writes each module that the program makes to the folder that /tmp/made-modules names in a line (a guest's thread has no environment).
const fs = require('node:fs'), { threadId } = require('node:worker_threads')
let folder = ''; try { folder = fs.readFileSync('/tmp/made-modules', 'utf8').trim() } catch {}
if (folder) {
  const Module = WebAssembly.Module; let count = 0
  const keep = (given) => { const bytes = ArrayBuffer.isView(given) ? new Uint8Array(given.buffer, given.byteOffset, given.byteLength) : new Uint8Array(given)
    if (bytes.length < 3e6) fs.writeFileSync(`${folder}/${process.pid}-${threadId}-${String(count++).padStart(6, '0')}.wasm`, Uint8Array.from(bytes)) }
  WebAssembly.Module = new Proxy(Module, { construct (target, args, made) { keep(args[0]); return Reflect.construct(target, args, made === WebAssembly.Module ? target : made) } })
  for (const name of ['compile', 'instantiate']) { const own = WebAssembly[name]; WebAssembly[name] = function (given, ...rest) { if (!(given instanceof Module)) keep(given); return own.call(WebAssembly, given, ...rest) } }
}
