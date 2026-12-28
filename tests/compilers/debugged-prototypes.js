// Flags: --enable-inspector --wasm-custom-descriptors --wasm-js-interop
// A module that sets up the prototypes of its objects as it starts, under a debugger: code made for debugging alone hands the whole set-up to one builtin. Also run it with --no-wasm-direct.
function receive() {}
send(JSON.stringify({ id: 1, method: "Debugger.enable", params: {} }));
const hex = "0061736d010000000120075e6f015e70015e780160046300630163026f0060016f017f6000016f600000023c0301700161036f00127761736d3a6a732d70726f746f74797065730c636f6e666967757265416c6c000301630c636f6e7374727563746f7273036f00030403040506080103090d02056f0123000b0100030201010c01010a2a03040041070b0400d06f0b1e0041004101fb0a000041004103fb0a010141004117fb090200230110000b0b1a0101170101044d61646500020005736576656e010473697a657f001c046e616d650115030105736576656e02046d616b6503057374617274";
const bytes = new Uint8Array(hex.match(/../g).map((x) => parseInt(x, 16)));
for (let i = 0; i < 3; i++) {
  const proto = { i }, constructors = {};
  new WebAssembly.Instance(new WebAssembly.Module(bytes, { builtins: ["js-prototypes"] }), { p: { a: proto }, c: { constructors } });
  print(Object.getOwnPropertyNames(proto).join(), proto.seven(), proto.size, Object.keys(constructors).join(), typeof constructors.Made, Object.getOwnPropertyNames(constructors.Made ?? {}).join());
}
try { new WebAssembly.Instance(new WebAssembly.Module(bytes, { builtins: ["js-prototypes"] }), { p: { a: {} }, c: { constructors: null } }); print("no error"); } catch (e) { print(e.name, e.message); }
