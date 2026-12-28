# orivon-node-wasm: agent operating instructions

1. **Public.** No private repository, person, plan or name of a work branch in a file or a commit message, and no path of a machine. `scripts/check-public.mjs` finds the common ones.
2. **The judge is Node.js built for Linux.** A test that passes there passes here. An expectation is recorded with `tests/run.sh --record`, never written by hand.
3. **A check is never weakened.** A test nobody can pass in a tab is a line of `tests/limits.tsv` with its reason. Slow and flaky are not reasons.
4. **A patch is made with `scripts/save-patch.sh`** and has its row in `docs/patches.md`: what breaks without it. The whole series applies in the order of its numbers, without fuzz.
5. **Licences stay apart.** What changes V8 goes to `patches/v8/`, which is AGPL-3.0-or-later. Nothing of it is copied into a file that says MIT; `scripts/check-pack.mjs` looks for that.
6. **Guard what a patch adds**: `__wasm__` or V8's `V8_HOST_ARCH_WASM` for what comes from the processor, `__orivon__` for what comes from this system.
7. Change `INTERFACES.md`, `deps.json` and a script in one commit with what depends on them.
8. ASCII prose; docs say how it works now, never how it got here. After a change to docs: `node scripts/check-docs.mjs`.

Before a pull request: `node scripts/check-docs.mjs`, `node scripts/check-pack.mjs`, `node scripts/check-public.mjs`, `node --test plugin/test/*.test.js`, and the suites of `tests/README.md` that the change can reach.
