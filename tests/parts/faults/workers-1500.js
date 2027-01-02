// 1,500 Workers one after another.
// Tiers: default
// Limit: 300
let made = 0; try { for (; made < 1500; made++) { const w = new Worker('postMessage(1)', { type: 'string' }); if (w.getMessage() !== 1) break; w.terminateAndWait(); } } catch (e) { print(String(e)); } print(made);
