#!/usr/bin/env python3
# branches.py <file.wat from wasm-dis> <function>...: every place where a function of a WebAssembly program may take a time or an address that its data
# decide: the condition of each branch, if, select and table, with the locals it reads, and each address that is not a local plus a constant.
# It lists; whether a value is secret is for the reader. `-q` gives counts alone.
import re, sys
quiet = '-q' in sys.argv; args = [a for a in sys.argv[1:] if a != '-q']
text = open(args[0]).read(); want = args[1:]
def tree(s, i):  # one parenthesis, as [head words..., children lists]
    out = []; i += 1; n = len(s)
    while True:
        while s[i] in ' \n': i += 1
        if s.startswith(';;', i): i = s.index('\n', i); continue
        if s[i] == ')': return out, i + 1
        if s[i] == '(':
            if s.startswith('(;', i): i = s.index(';)', i) + 2; continue
            t, i = tree(s, i); out.append(t)
        else:
            if s[i] == '"': j = s.index('"', i + 1) + 1
            else:
                j = i
                while s[j] not in ' \n()': j += 1
            out.append(s[i:j]); i = j
def show(t, depth=0):
    if isinstance(t, str): return t
    if t[0] == 'local.get': return t[1]
    if t[0].endswith('.const'): return t[1]
    if depth > 7: return '(...)'
    return '(' + ' '.join(show(x, depth + 1) for x in t) + ')'
sys.setrecursionlimit(100000)
for name in want:
    m = re.search(r'^ \(func \$' + re.escape(name) + r'[ \n)]', text, re.M)
    if not m: print('no function', name); continue
    t, _ = tree(text, m.start() + 1)
    found = []; ops = {}
    def walk(x):
        if isinstance(x, str) or not x or not isinstance(x[0], str): return
        h = x[0]; ops[h] = ops.get(h, 0) + 1; kids = [k for k in x[1:] if isinstance(k, list)]
        if h in ('br_if', 'br_table'): found.append((h, show(kids[-1])))
        elif h == 'if': found.append((h, show(next(k for k in kids if k[0] not in ('result',)))))
        elif h == 'select': found.append((h, show(kids[-1])))
        elif h in ('call', 'call_indirect'): found.append((h, x[1] if h == 'call' else show(kids[-1])))
        elif '.div' in h or '.rem' in h: found.append((h, show(kids[1])))
        elif '.load' in h or '.store' in h:
            a = kids[0]
            if not (a[0] == 'local.get' or a[0] in ('i32.const', 'global.get') or a[0] == 'local.tee'): found.append((h.split('.')[1] + '@', show(a)))
        for k in kids: walk(k)
    walk(t)
    kinds = {}
    for k, _ in found: kinds[k] = kinds.get(k, 0) + 1
    print('==', name, len(ops) and sum(ops.values()), 'instructions', kinds)
    if not quiet:
        seen = {}
        for f in found: seen[f] = seen.get(f, 0) + 1
        for (k, c), n in seen.items(): print('  %-9s x%-3d %s' % (k, n, c[:420]))
