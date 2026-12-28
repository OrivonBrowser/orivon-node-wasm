#!/usr/bin/env python3
"""parts.py <program.wasm> [<the linker's map>]: where a program's bytes are: by section, and with the map by library, code and data apart."""
import collections, re, sys
NAMES = 'custom type import function table memory global export start element code data data_count tag'.split()
b = open(sys.argv[1], 'rb').read()
def leb(at):
    v = s = 0
    while True:
        c = b[at]; at += 1; v |= (c & 127) << s; s += 7
        if c < 128: return v, at
at, rows = 8, []
while at < len(b):
    id, start = b[at], at; size, at = leb(at + 1); name = NAMES[id]; count = ''
    if id == 0: n, p = leb(at); name = 'custom ' + b[p:p + n].decode()
    elif id != 8: count = leb(at)[0]
    at += size; rows.append((name, at - start, count))
for name, size, count in rows: print(f'{name:28} {size:12,} {count:>10,}' if count != '' else f'{name:28} {size:12,}')
print(f'{"the whole":28} {len(b):12,}')
if len(sys.argv) > 2:
    # addr off size out/in/symbol: a line of an input section names its archive and object in front of ":(section)".
    of = collections.defaultdict(lambda: collections.Counter()); kind = None
    for line in open(sys.argv[2], errors='replace'):
        m = re.match(r'\s*\S+\s+(\S+)\s+(\S+)(\s+)(.*)', line)
        if not m or m[1] == 'Off': continue
        size, deep, what = int(m[2], 16), len(m[3]), m[4]
        if deep == 1: kind = what
        s = re.match(r'(.*):\((.*)\)$', what)
        if not s or deep != 9: continue
        a = re.search(r'([^/]*\.a)\(|([^/(]*)/([^/]*\.o)$', s[1]); lib = (a[1] or f'{a[2]}/*.o') if a else s[1][-40:]
        group = 'code' if kind == 'CODE' else 'data' if kind and (kind.startswith('.') or kind == 'DATA') else 'other'
        of[lib][group] += size
    print(f'\n{"library":44} {"code":>12} {"data":>12}')
    for lib, n in sorted(of.items(), key=lambda x: -sum(x[1].values()))[:45]: print(f'{lib:44} {n["code"]:12,} {n["data"]:12,}')
