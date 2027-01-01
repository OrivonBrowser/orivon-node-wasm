// The inspector as d8 --enable-inspector gives it: send() and receive() on one thread, handleInspectorMessage() while paused.
var _id = 0, _replies = {}, _scripts = {}, _pauses = [], _onPause = null, _paused = null;
function receive(text) {
  const m = JSON.parse(text);
  if (m.id) _replies[m.id] = m.error ? { error: m.error.message } : m.result;
  else if (m.method === 'Debugger.paused') _paused = m.params;
  else if (m.method === 'Debugger.scriptParsed' && m.params.url) _scripts[m.params.scriptId] = m.params.url;
}
function post(method, params) { const id = ++_id; send(JSON.stringify({ id, method, params })); const r = _replies[id]; delete _replies[id]; return r; }
function handleInspectorMessage() {
  const p = _paused; _paused = null;
  if (!p) { post('Debugger.resume'); return; }
  let action;
  try { action = _onPause ? _onPause(p) : 'resume'; } catch (e) { print('handler threw: ' + e.message); action = 'resume'; }
  if (action === 'none') return;
  const r = post('Debugger.' + (action || 'resume'), {});
  if (r && r.error) { print(action + ': ' + r.error); post('Debugger.resume'); }
}
const at = (f, n) => f.functionName + '@' + (_scripts[f.location.scriptId] || f.url || '?').replace(/^.*\//, '') + ':' + f.location.lineNumber + ':' + f.location.columnNumber;
const where = (p, n = 1) => p.callFrames.slice(0, n).map((f) => at(f)).join(' < ');
function shown(r) {
  if (!r) return 'no reply';
  if (r.type === 'number' || r.type === 'bigint') return r.unserializableValue ?? r.description;
  if (r.type === 'string') return JSON.stringify(r.value);
  if (r.type === 'boolean' || r.type === 'undefined') return String(r.value);
  if (r.subtype === 'null') return 'null';
  return r.description;
}
function evalOn(frame, expression) { const r = post('Debugger.evaluateOnCallFrame', { callFrameId: frame.callFrameId, expression, silent: true }); return r.error ?? (r.exceptionDetails ? 'throws ' + r.result.description.split('\n')[0] : shown(r.result)); }
// Source that the debugger knows by a name.
function define(name, source) { return (0, eval)(source + '\n//# sourceURL=' + name); }
