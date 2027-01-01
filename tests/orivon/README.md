# Orivon itself

Everything else here stands in for the browser. In this folder a site is installed in the real one, with the broker's files and permissions, and its tab runs `d8` and `node`, which the site ships and starts with `setProgram` and `startProgram`.
The site's page and its specs are the browser's: `test/node-runtime/e2e-node-compilers.test.ts`, `node-compilers-entry.ts`, `node-program/lab.ts`. They are not in its public repository yet, so these scripts cannot run from a checkout alone.

| File | What it is |
|---|---|
| `all.sh <folder>` | All of it, one after another, and how the browser is made ready |
| `list.mjs` | Writes the list the site runs: `../compilers`, `../direct`, `../smoke`, `../parts`, with flags and right answers. The browser's spec takes it as `ORIVON_NODE_TESTS` |
| `lab.sh`, `lab.test.ts` | Holds the browser open, headless, and starts programs in its tab when asked over HTTP. `LAB_SANDBOX=1`: Chromium's sandbox on. **Use it: a person has it, and a tab has less memory there** |
| `batch.mjs` | A list in that tab, twelve at a time; what took the tab with it is run alone in a new one |
| `serve.mjs`, `one.mjs`, `client.mjs` | The same tab as the engine `orivon` of `../run.sh` and `../batch262.py` |
| `engine-probe.sh` | What the engine of the tab gives (trap handler, depth of the stack, memories, names), beside the page that `../tab-engine` opens |
| `visits.sh`, `hot.cjs` | Reloads, closed tabs, two sites at once, a second tab, a browser quit and killed, all while a program compiles; the code it keeps is whole or absent |
| `background.sh`, `background.cjs`, `background.mjs` | Ten minutes in a tab that nobody looks at, in a browser started without a driver |
| `waiting*.js`, `engine-stacks.js` | Thousands of calls that wait for a promise, at once and in rounds; what the stacks of the engine bear |
| `grow.mjs`, `nested-workers.js` | What a tab still maps, and its threads, after many starts; the same leak with no program of ours |
