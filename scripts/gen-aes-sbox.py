#!/usr/bin/env python3
# gen-aes-sbox.py <deps/openssl/openssl>: writes crypto/aes/aes_wasm_sbox.h, the AES S-box and its inverse as gates on bit planes.
# The circuits are not typed in: SubLong and InvSubLong of the same crypto/aes/aes_core.c (byte-parallel C, constant time) are run here on
# symbolic bits, the XORs that result are shared greedily (Paar), and both are checked on all 256 bytes before they are written.
import re, sys, itertools
root = sys.argv[1]
src = open(root + '/crypto/aes/aes_core.c').read()

atoms = []          # ('in', bit) or ('and', set, set)
index = {}
def atom(key):
    if key not in index:
        index[key] = len(atoms); atoms.append(key)
    return index[key]
ZERO = (0, frozenset())
def xor(a, b): return (a[0] ^ b[0], a[1] ^ b[1])
def and_(a, b):
    if a == ZERO or b == ZERO: return ZERO
    if not a[1]: return b
    if not b[1]: return a
    if a[1] == b[1]: core = (0, a[1])
    else:
        x, y = sorted([a[1], b[1]], key=sorted)
        core = (0, frozenset([atom(('and', x, y))]))
    r = core
    if a[0]: r = xor(r, (0, b[1]))
    if b[0]: r = xor(r, (0, a[1]))
    if a[0] and b[0]: r = xor(r, (1, frozenset()))
    return r
def or_(a, b): return xor(xor(a, b), and_(a, b))

class W:  # 64 symbolic bits
    def __init__(s, b): s.b = b
    def __and__(s, o): return W([and_(x, y) for x, y in zip(s.b, o.b)])
    def __or__(s, o): return W([or_(x, y) for x, y in zip(s.b, o.b)])
    def __xor__(s, o): return W([xor(x, y) for x, y in zip(s.b, o.b)])
    def __rshift__(s, n): return W(s.b[n:] + [ZERO] * n)
    def __lshift__(s, n): return W([ZERO] * n + s.b[:64 - n])
def U64(c): return W([((c >> i) & 1, frozenset()) for i in range(64)])

def run(name, inputs):
    body = src[src.index('static void %s(uint64_t *w)\n{' % name):]
    body = body[body.index('{') + 1:body.index('\n}\n')]
    env = {'U64': U64, 'x': inputs}
    for st in body.split(';'):
        st = ' '.join(st.split())
        if not st or st.startswith('uint64_t') or st == 'x = *w' or st == '*w = x': continue
        st = re.sub(r'0x([0-9A-Fa-f]+)', r'0x\1', st)
        exec(st, env)
    return env['x']

def circuit(name):
    atoms.clear(); index.clear()
    # Byte 3 is read out; the others get inputs of their own, which its bits must not depend on.
    inputs = W([(0, frozenset([atom(('in', i))])) for i in range(64)])
    out = run(name, inputs).b[24:32]
    need = set(); stack = [i for c, s in out for i in s]
    while stack:
        i = stack.pop()
        if i in need: continue
        need.add(i)
        if atoms[i][0] == 'and': stack += list(atoms[i][1] | atoms[i][2])
    assert all(24 <= atoms[i][1] < 32 for i in need if atoms[i][0] == 'in'), 'bytes mix'
    # Every XOR that is needed: the operands of the ANDs and the outputs.
    sets = []
    ands = sorted(i for i in need if atoms[i][0] == 'and')
    ops = {i: [len(sets), len(sets) + 1] for i in ands if not sets.extend([set(atoms[i][1]), set(atoms[i][2])])}
    k = 0
    for i in ands:
        ops[i] = [k, k + 1]; k += 2
    outs = []
    for c, s in out:
        outs.append((c, len(sets))); sets.append(set(s))
    gates = {}       # new variable -> (u, v)
    fresh = len(atoms)
    while True:
        count = {}
        for s in sets:
            if len(s) > 1:
                for p in itertools.combinations(sorted(s), 2): count[p] = count.get(p, 0) + 1
        if not count: break
        u, v = max(count, key=lambda p: (count[p], -p[1], -p[0]))
        t = fresh; fresh += 1; gates[t] = (u, v)
        for s in sets:
            if u in s and v in s: s -= {u, v}; s.add(t)
    one = lambda s: next(iter(s))
    lines = []; names = {}; emitted = [0, 0, 0]
    def var(i):
        if i in names: return names[i]
        if i in gates:
            a, b = var(gates[i][0]), var(gates[i][1]); op = 'XOR'; emitted[0] += 1
        elif atoms[i][0] == 'in':
            names[i] = 'i%d' % (atoms[i][1] - 24); return names[i]
        else:
            a, b = var(one(sets[ops[i][0]])), var(one(sets[ops[i][1]])); op = 'AND'; emitted[1] += 1
        names[i] = 't%d' % len(lines); lines.append((names[i], op, a, b)); return names[i]
    results = [(c, var(one(sets[j]))) for c, j in outs]
    # Check on every byte.
    for byte in range(256):
        val = {'i%d' % i: (byte >> i) & 1 for i in range(8)}
        for n, op, a, b in lines: val[n] = val[a] & val[b] if op == 'AND' else val[a] ^ val[b]
        got = sum((val[n] ^ c) << i for i, (c, n) in enumerate(results))
        yield byte, got
    text = ['static inline void %s(v128_t q[8])' % ('aes_wasm_sbox' if name == 'SubLong' else 'aes_wasm_inv_sbox'), '{']
    text += ['    const v128_t i%d = q[%d];' % (i, i) for i in range(8)]
    text += ['    const v128_t %s = wasm_v128_%s(%s, %s);' % (n, op.lower(), a, b) for n, op, a, b in lines]
    text += ['    q[%d] = %s;' % (i, 'wasm_v128_not(%s)' % n if c else n) for i, (c, n) in enumerate(results)]
    text += ['}']
    print('%s: %d XOR, %d AND' % (name, emitted[0], emitted[1]), file=sys.stderr)
    yield None, '\n'.join(text)

def gmul(a, b):
    r = 0
    while b:
        if b & 1: r ^= a
        a = (a << 1) ^ (0x11b if a & 0x80 else 0); b >>= 1
    return r
def affine(a):
    r = 0x63
    for s in range(5): r ^= ((a << s) | (a >> (8 - s))) & 0xff
    return r
sbox = [affine(next((y for y in range(256) if gmul(x, y) == 1), 0)) for x in range(256)]
inv = [sbox.index(i) for i in range(256)]
out = ['/*', ' * The AES S-box and its inverse on bit planes: q[b] holds bit b of 128 bytes. Written by gen-aes-sbox.py from', ' * SubLong and InvSubLong of aes_core.c, under that file\'s licence. Do not edit.', ' */', '']
for name, table in (('SubLong', sbox), ('InvSubLong', inv)):
    for byte, got in circuit(name):
        if byte is None: out += [got, '']
        else: assert got == table[byte], (name, byte, got, table[byte])
open(root + '/crypto/aes/aes_wasm_sbox.h', 'w').write('\n'.join(out))
