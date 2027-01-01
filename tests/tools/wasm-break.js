// Flags: --enable-inspector
// Breakpoints in WebAssembly of a module large enough to go to the engine nearly as it came (patch 1080): set after the code ran, before it was compiled, and by stepping in; with coverage of what ran.
load('lib.js');
const leb = (n) => { const o = []; do { let b = n & 127; n >>>= 7; o.push(n ? b | 128 : b); } while (n); return o; };
const sec = (id, body) => [id, ...leb(body.length), ...body];
function module(salt) {
  // 0: add3(x) = x + salt + 1 + 1 + 1;  1: run(n) = sum of add3(i) for i < n;  2..: padding, each 300 constant additions.
  const funcs = [], body = (locals, code) => [...leb(locals.length + code.length + 1), ...locals, ...code, 0x0b];
  funcs.push(body([0], [0x20, 0, 0x41, salt, 0x6a, 0x41, 1, 0x6a, 0x41, 1, 0x6a]));
  funcs.push(body([1, 2, 0x7f], [0x03, 0x40, 0x20, 1, 0x20, 2, 0x10, 0, 0x6a, 0x21, 1, 0x20, 2, 0x41, 1, 0x6a, 0x22, 2, 0x20, 0, 0x48, 0x0d, 0, 0x0b, 0x20, 1]));
  for (let f = 0; f < 20; f++) { const c = [0x20, 0]; for (let i = 0; i < 100; i++) c.push(0x41, i & 63, 0x6a); funcs.push(body([0], c)); }
  const n = funcs.length;
  return new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...sec(1, [1, 0x60, 1, 0x7f, 1, 0x7f]), ...sec(3, [n, ...new Array(n).fill(0)]),
    ...sec(7, [2, 3, 114, 117, 110, 0, 1, 3, 112, 97, 100, 0, 2]), ...sec(10, [...leb(n), ...funcs.flat()])]);
}
let hits = 0, seen = [];
_onPause = (p) => { hits++; if (seen.length < 6) { const f = p.callFrames[0]; const s = f.scopeChain.find((c) => c.type === 'local'); let v = '';
  if (s) v = post('Runtime.getProperties', { objectId: s.object.objectId, ownProperties: true }).result.map((q) => q.name + '=' + (q.value.description ?? q.value.value)).join(' ');
  seen.push(p.callFrames.slice(0, 2).map((c) => c.functionName + ':' + c.location.columnNumber).join(' < ') + ' ' + v); } return 'resume'; };
function report(label, r) { print(label + ' -> ' + r + ', ' + hits + ' hits'); for (const s of seen) print('  ' + s); hits = 0; seen = []; }
function scriptOf(name) { const ids = Object.keys(_scripts).filter((i) => _scripts[i].startsWith('wasm://')); return ids[ids.length - 1]; }
function breakIn(column) { const r = post('Debugger.setBreakpoint', { location: { scriptId: scriptOf(), lineNumber: 0, columnNumber: column } }); if (r.error) print('  break: ' + r.error); return r; }
// The offset in the module of the first instruction of add3, after its local declarations.
function codeStart(bytes) { for (let i = 8; i < bytes.length;) { const id = bytes[i++]; let len = 0, s = 0, b; do { b = bytes[i++]; len |= (b & 127) << s; s += 7; } while (b & 128); if (id === 10) { let j = i; while (bytes[j++] & 128); while (bytes[j++] & 128); return j + 1; } i += len; } }

for (const when of ['compiled before the debugger', 'compiled after the debugger']) {
  const bytes = module(when === 'compiled before the debugger' ? 2 : 3), at3 = codeStart(bytes);
  if (when === 'compiled after the debugger') post('Debugger.enable');
  const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes)), { run, pad } = inst.exports;
  let r; for (let i = 0; i < 2000; i++) r = run(50);
  print(when + ': run ' + r + ' pad ' + pad(1));
  post('Debugger.enable');
  print('script ' + (scriptOf() ? 'known' : 'unknown'));
  const bp = breakIn(at3); report('break at add3, run(5)', run(5));
  if (bp.breakpointId) post('Debugger.removeBreakpoint', { breakpointId: bp.breakpointId });
  report('removed, run(500)', run(500));
  const bp2 = breakIn(at3 + 2); report('break again, run(3)', run(3));
  if (bp2.breakpointId) post('Debugger.removeBreakpoint', { breakpointId: bp2.breakpointId });
  let n = 0; const h = _onPause; _onPause = (p) => { hits++; if (seen.length < 30) seen.push(p.callFrames.slice(0, 2).map((c) => c.functionName + ':' + c.location.columnNumber).join(' < ')); return ++n > 25 ? 'resume' : 'stepInto'; };
  (0, eval)('debugger; (function (run) { print("  run(2) = " + run(2)); })')(run); report('stepped', ''); _onPause = h;
  report('left alone, run(500)', run(500));
  post('Debugger.disable');
}
