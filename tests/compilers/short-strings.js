// Flags: --allow-natives-syntax --expose-externalize-string --no-liftoff --no-wasm-lazy-compilation
// The string builtins of WebAssembly on strings whose characters lie outside of the heap: a short one has no room for their address, so the optimized code has to ask the builtin. Also run it with --no-wasm-direct: else the engine takes these functions.
const leb = (n) => [n], vec = (list) => [list.length, ...list.flat()], section = (id, body) => [id, body.length, ...body], text = (s) => [s.length, ...[...s].map((c) => c.charCodeAt(0))];
const bytes = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0,
  ...section(1, vec([[0x60, 2, 0x6f, 0x7f, 1, 0x7f]])),
  ...section(2, vec([[...text("wasm:js-string"), ...text("codePointAt"), 0, 0], [...text("wasm:js-string"), ...text("charCodeAt"), 0, 0]])),
  ...section(3, vec([[0], [0]])), ...section(7, vec([[...text("point"), 0, 2], [...text("unit"), 0, 3]])),
  ...section(10, vec([[8, 0, 0x20, 0, 0x20, 1, 0x10, 0, 0x0b], [8, 0, 0x20, 0, 0x20, 1, 0x10, 1, 0x0b]]))]);
const { point, unit } = new WebAssembly.Instance(new WebAssembly.Module(bytes, { builtins: ["js-string"] }), {}).exports;
for (const at of ["ab", "abc", "abcd", "abcde", "a".repeat(40), "\u{1f600}", "x\u{1f600}", "\u1234\ud83d", "\u{1f600}".repeat(20)]) {
  let s = at;
  try { s = createExternalizableString(s); externalizeString(s); } catch {}
  const out = []; for (let i = 0; i <= Math.min(s.length, 4); i++) for (const f of [point, unit]) try { out.push(f(s, i)); } catch (e) { out.push(e.name); }
  print(at.length, s === at, out.join());
}
