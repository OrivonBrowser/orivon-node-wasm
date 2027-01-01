// node24 inspect-leave.mjs <port> break|remove: sets a breakpoint that never stops on the return of a hot function while it runs, and leaves (break) or takes the debugger off first (remove).
const [port, how] = process.argv.slice(2); let list; const until = Date.now() + 40000;
while (!list) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { if (Date.now() > until) process.exit(3); await new Promise((r) => setTimeout(r, 300)); } }
const ws = new WebSocket(list[0].webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
let id = 0; const w = new Map(); let script;
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) w.get(m.id)(m.result ?? m.error); else if (m.method === 'Debugger.scriptParsed' && /target\.js$/.test(m.params.url || '')) script = m.params.scriptId; else if (m.method === 'Debugger.paused') { console.log('paused', m.params.callFrames[0].functionName); post('Debugger.resume'); } };
const post = (method, params = {}) => new Promise((r) => { w.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const sleep = (n) => new Promise((r) => setTimeout(r, n));
await post('Debugger.enable'); await post('Runtime.runIfWaitingForDebugger'); await sleep(1500);
if (how !== 'nobreak') console.log(JSON.stringify(await post('Debugger.setBreakpoint', { location: { scriptId: script, lineNumber: 1, columnNumber: 22 }, condition: 'false' })));
await sleep(500);
if (how === 'remove') { console.log(JSON.stringify(await post('Debugger.disable'))); await sleep(300); }
ws.close(); process.exit(0);
