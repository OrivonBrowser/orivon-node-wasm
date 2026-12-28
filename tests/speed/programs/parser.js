// A tokenizer, a recursive descent parser and an evaluator: what a template engine, a bundler or a query language does.
const source = Array.from({ length: 200 }, (_, i) => `let v${i} = (a + ${i} * 3) / (b - ${i % 7 + 1}) + max(${i}, c, v${i ? i - 1 : 0}) - "x${i}".length;`).join('\n');
class Lexer {
  constructor(t) { this.t = t; this.i = 0; this.kind = ''; this.text = ''; this.next(); }
  next() {
    const t = this.t; let i = this.i, c = t.charCodeAt(i); while (c === 32 || c === 10) c = t.charCodeAt(++i);
    const at = i;
    if (i >= t.length) this.kind = 'end';
    else if (c >= 97 && c <= 122) { do c = t.charCodeAt(++i); while (c >= 97 && c <= 122 || c >= 48 && c <= 57); this.kind = 'name'; }
    else if (c >= 48 && c <= 57) { do c = t.charCodeAt(++i); while (c >= 48 && c <= 57); this.kind = 'number'; }
    else if (c === 34) { do c = t.charCodeAt(++i); while (c !== 34); i++; this.kind = 'string'; }
    else { i++; this.kind = 'mark'; }
    this.text = t.slice(at, i); this.i = i;
  }
  take(x) { if (this.text !== x) throw new SyntaxError(`${x} wanted, ${this.text} found`); this.next(); }
}
const level = { '+': 1, '-': 1, '*': 2, '/': 2 };
class Parser {
  constructor(t) { this.l = new Lexer(t); }
  program() { const out = []; while (this.l.kind !== 'end') { this.l.take('let'); const name = this.l.text; this.l.next(); this.l.take('='); out.push({ type: 'let', name, value: this.binary(0) }); this.l.take(';'); } return out; }
  binary(min) { let left = this.postfix(); for (;;) { const op = this.l.text, p = this.l.kind === 'mark' ? level[op] : undefined; if (p === undefined || p <= min) return left; this.l.next(); left = { type: 'binary', op, left, right: this.binary(p) }; } }
  postfix() { let e = this.primary(); while (this.l.text === '.') { this.l.next(); e = { type: 'member', of: e, name: this.l.text }; this.l.next(); } return e; }
  primary() {
    const { kind, text } = this.l; this.l.next();
    if (kind === 'number') return { type: 'number', value: +text }; if (kind === 'string') return { type: 'string', value: text.slice(1, -1) };
    if (text === '(') { const e = this.binary(0); this.l.take(')'); return e; }
    if (this.l.text === '(') { this.l.next(); const args = []; while (this.l.text !== ')') { args.push(this.binary(0)); if (this.l.text === ',') this.l.next(); } this.l.next(); return { type: 'call', name: text, args }; }
    return { type: 'name', name: text };
  }
}
const evaluate = (n, env) => {
  switch (n.type) {
    case 'let': return env[n.name] = evaluate(n.value, env);
    case 'binary': { const a = evaluate(n.left, env), b = evaluate(n.right, env); return n.op === '+' ? a + b : n.op === '-' ? a - b : n.op === '*' ? a * b : a / b; }
    case 'member': return evaluate(n.of, env)[n.name];
    case 'number': case 'string': return n.value;
    case 'name': return env[n.name] ?? 0;
    case 'call': return Math[n.name](...n.args.map(a => evaluate(a, env)));
  }
};
globalThis.run = () => { let s = 0; for (let k = 0; k < 6; k++) { const env = { a: 1, b: 100.5, c: 3 }; for (const n of new Parser(source).program()) s += evaluate(n, env); } return Math.round(s); };
