// Flags: --expose-gc --allow-natives-syntax --wasm-wrapper-tiering-budget=5
// Limit: 240
// wrappers.mjs, the calls named odd.
import('./wrappers.mjs').then(({ askWrappers }) => askWrappers({ mode: 'odd' }));
