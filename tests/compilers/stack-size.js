// Flags: --stack-size=65500
// Programs that recurse deep are started with a stack size far over what the thread has: they run, and a recursion without end is a RangeError still.
const down = n => n ? 1 + down(n - 1) : 0, says = g => { try { return g(); } catch (e) { return e.constructor.name; } };
print(says(() => down(5000)), says(() => down(1e8)), says(() => down(5000)), says(() => 'a'.replace(/a/, () => down(1e8))), says(() => JSON.stringify({ toJSON() { return down(1e8); } })));
