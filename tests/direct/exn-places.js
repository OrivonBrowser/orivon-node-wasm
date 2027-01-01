// Where a function with exceptions stood, as a trace says: in a body, in a handler, in the body of one that a handler has, and at a trap. The older form and the finished one, the bytes of
// { call(x) { call(1) throw(5) } catch { call; throw(6) } } catch { call; { call(2) unreachable } catch {} }
const tag = new WebAssembly.Tag({ parameters: ['i32'] }), place = (e) => /wasm-function\[\d+\]:(0x[0-9a-f]+)/.exec(e.stack)[1];
for (const [form, hex] of Object.entries({older:'0061736d01000000010a0260017f0060017f017f020e02016d01770000016d017404000003020101070501016600010a2c012a00067f20001000067f410110004105080007001000410608000b07001000067f410210000007000b0b0b',newer:'0061736d01000000010a0260017f0060017f017f020e02016d01770000016d017404000003020101070501016600010a4a014800027f027f1f7f0100000020001000027f027f1f7f0100000041011000410508000b0c010b1000410608000b0b0c010b1000027f027f1f7f0100000041021000000b0c010b0b0b0b'})) {
  const at = [], f = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(hex.match(/../g), (x) => parseInt(x, 16))), { m: { t: tag, w: () => at.push(place(new Error())) } }).exports.f;
  try { f(1); } catch (e) { print(form, at.join(), place(e), e.message); }
}
