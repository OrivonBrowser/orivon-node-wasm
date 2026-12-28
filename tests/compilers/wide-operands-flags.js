// Flags: --allow-natives-syntax --expose-gc --stack-size=900 --function-context-cells --function-context-cells-max-size=1000000 --private-field-bytecodes --for-of-optimization --array-destructure-bytecode
// wide-operands.js with the bytecodes that V8 makes under a flag only: context cells, the step of a loop over an iterator in one, and an array taken apart in one.
// TurboFan has no ForOfNext and no ArrayDestructure yet: it ends the process.
globalThis.TIERS = ["interpreter", "baseline", "maglev"];
import("./wide-operands.js").catch((e) => print("threw", e, e.stack));
