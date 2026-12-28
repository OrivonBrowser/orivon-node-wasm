// The programs of make-js.mjs and rare-js.mjs with interrupts asked for at any statement: the next check of the stack collects, or takes code that is done, or gives code up, wherever that check lies: a function's entry, a loop, a builtin.
import { program as short } from './make-js.mjs'; import { rare } from './rare-js.mjs';
const parses = (t) => { try { new Function(t.replace(/%(?=[A-Z]\w*\()/g, '$')); return true; } catch { return false; } };
export const program = (seed) => {
  let s = (seed * 2654435761) >>> 0; const R = (n) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0; return (s >>> 8) % n; };
  let lines = short(seed, false, seed % 8 === 0, seed % 3 === 0, seed % 2 ? (m) => rare(m, true) : null).split('\n');
  // Most places allow a statement; where one does not, the program no longer parses and the place is left as it was.
  for (let n = 3 + R(10); n--; ) { const at = R(lines.length + 1), what = ['%ScheduleGCInStackCheck();', '%ScheduleGCInStackCheck();', "if ((GCS = (GCS + 1) % 7) === 0) %ScheduleGCInStackCheck();", "gc({ type: 'minor' });"][R(4)]; const made = [...lines.slice(0, at), what, ...lines.slice(at)]; if (parses(made.join('\n'))) lines = made; }
  return 'var GCS = 0;\n' + lines.join('\n'); };
