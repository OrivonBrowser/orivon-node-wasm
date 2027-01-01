# What a program keeps in the C++ heap

A collection that begins with callers on the stack frees nothing of V8's C++ heap here ([how it works](../../../docs/how-it-works.md)). These programs make such things and drop them, and the event loop turns between.

| Program | Right is |
|---|---|
| `turning.js` | `done` after 30,000 contexts, `used` never over 200 MB. Without `1680` it ends out of memory at 18,000 to 28,000 |
| `one-by-one.js 16000` | `done`, no `WRONG`: two contexts a turn, one in four kept for a while |
| `kinds.js <kind> [count] [a turn]` | One line: the largest heap, and heap, external memory and rss after each tenth, to lay beside Linux. 25 kinds; the names are in the file |
| `gone-after-gc.js` (`--expose-gc`) | `held: false`, as `jest --detect-leaks` asks |
| `dropped-with-weakmap.js` | `chain 3000 rounds 200`: what a `WeakMap` holds for a key in a dropped context |
| `with-buffers.js 5 40 40 600` | `done`: contexts that hold buffers beside a heap that lives (`1705`); so with `--max-old-space-size=14` and `0 30 300` |
| `alive.js 15000 5000 5` with `--max-old-space-size=2200` | `grow full` and the full collections of the turns: 9 with `1705`; without `1680` it ends out of memory |
