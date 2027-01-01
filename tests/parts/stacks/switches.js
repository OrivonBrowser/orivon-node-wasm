// Flags: --expose-gc --wasm-wasmfx --allow-natives-syntax
// Tiers: default wasmturbo tiers direct
// `switch`, which goes from one continuation straight to another: two of them hand on a number, a reference and a float, collect and recurse in JavaScript on their way, from different depths; one of them returns, throws or traps, and the one
// that resumed the first sees that. And the traps: a continuation used twice, one that is null, a switch with nobody that handles it, one that suspends where a call of JavaScript lies between.
const leb = n => { const r = []; do { r.push(n & 127 | (n > 127 ? 128 : 0)); n >>>= 7; } while (n); return r; }, vec = items => [...leb(items.length), ...items.flat()], str = t => vec([...t].map(c => [c.charCodeAt(0)])), section = (i, b) => [i, ...leb(b.length), ...b], f = (locals, ...code) => { const b = [...vec(locals), ...code.flat(9), 0x0b]; return [...leb(b.length), ...b]; };
const I = 0x7f, D = 0x7c, R = 0x6f, get = i => [0x20, i], set = i => [0x21, i], call = i => [0x10, i], CT = [0x63, 1];
// rec { 0: (i32, ref, f64, cont 1) -> i32, 1: cont 0 }; 2: (i32, ref, f64) -> i32; 3: () -> i32 (the tag); 4: (i32) -> i32; 5: () -> ()
// Import 0 step(i32, ref, f64) -> i32: 0 goes on, 1 returns, 2 traps, 3 suspends. 1 member. 2 ring: resumes one that is given another; 3 again: resumes one and the same twice.
const member = f([[1, R], [1, D], [1, I]], [0x03, I], get(0), get(1), get(2), call(0), [0x22, 6], [0x04, 0x40], get(6), 0x41, 1, 0x46, [0x04, 0x40], get(0), 0x0f, 0x0b, get(6), 0x41, 2, 0x46, [0x04, 0x40], 0x00, 0x0b, 0xe2, 1, 0x0b,
    get(0), 0x41, 1, 0x6a, get(1), get(2), 0x44, 0, 0, 0, 0, 0, 0, 0xe0, 0x3f, 0xa0, get(3), 0xe6, 1, 0, set(3), set(2), set(1), set(0), 0x0c, 0, 0x0b);
const two = handler => new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, vec([[0x4e, 2, 0x60, 4, I, R, D, ...CT, 1, I, 0x5d, 0], [0x60, 3, I, R, D, 1, I], [0x60, 0, 1, I], [0x60, 1, I, 1, I], [0x60, 0, 0]])), ...section(2, vec([[...str('m'), ...str('step'), 0, 2]])),
  ...section(3, vec([[0], [2], [2]])), ...section(13, vec([[0, 3], [0, 5]])), ...section(6, vec([[...CT, 1, 0xd0, 1, 0x0b]])), ...section(7, vec([[...str('ring'), 0, 2], [...str('again'), 0, 3]])), ...section(9, vec([[3, 0, 1, 1]])), ...section(10, vec([member,
    // ring: the first member, given the second, which has nobody before it: it is given the first by the switch itself.
    f([[1, ...CT]], 0xd2, 1, 0xe0, 1, set(3), get(0), get(1), get(2), get(3), 0xd2, 1, 0xe0, 1, 0xe3, 1, ...handler),
    // again: resumes one and the same twice.
    f([[1, ...CT]], 0xd2, 1, 0xe0, 1, set(3), get(0), get(1), get(2), 0xd0, 1, get(3), 0xe3, 1, ...handler, 0x1a, get(0), get(1), get(2), 0xd0, 1, get(3), 0xe3, 1, ...handler)]))]);
const down = (n, g) => n ? down(n - 1, g) : g(), over = () => { try { (function e() { e(); })(); } catch (e) { return e.name; } };
const o = { o: 1 }; let trail, left, last, depth;
const step = (n, r, d) => { trail += `${n}${r === o ? '' : '!'}/${d} `; if (n % 7 === 3) gc({ type: 'minor' }); if (n % 50 === 9) gc(); if (n % 40 === 11) trail += over() + ' '; if (n % 5 === 2) down(depth, () => new Error('x').stack.length); if (left-- > 0) return 0; if (last === 4) throw new TypeError('thrown'); return last; };
for (const [name, handler] of [['handled', [1, 1, 0]], ['not handled', [0]]]) { const e = new WebAssembly.Instance(new WebAssembly.Module(two(handler)), { m: { step } }).exports;
  for (const which of ['ring', 'again']) for (const n of [0, 1, 2, 60, 500]) for (last of [1, 2, 3, 4]) for (depth of [0, 700]) { trail = ''; left = n; let r; const go = () => { try { r = e[which](5, o, 0.25); } catch (x) { r = `${x.name}: ${x.message}`; } }; down(depth, go); let h = 0; for (const c of trail) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; print(name, which, n, last, depth, r, trail.length, h, trail.slice(0, 50)); } }
