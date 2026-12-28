#!/usr/bin/env python3
# gen-aes-perm.py <deps/openssl/openssl>: writes crypto/aes/aes_wasm_perm.h, the 16-byte tables of the AES of one block, which i8x16.swizzle reads from registers.
# Mike Hamburg's method and three things of his are taken from crypto/aes/asm/vpaes-x86_64.pl: the two tables of the inversion, the change of basis before it and the
# S-box after it. Every other table is one of these followed by a linear map, worked out here; all are checked on all 256 bytes against the definition of AES.
import re, sys
root = sys.argv[1]
src = open(root + '/crypto/aes/asm/vpaes-x86_64.pl').read()
def take(label):  # two tables of 16 bytes
    part = src[src.index('\n.Lk_%s:' % label):]
    quads = [int(x, 16) for x in re.findall(r'0x([0-9A-Fa-f]{16})', part)[:4]]
    b = b''.join(q.to_bytes(8, 'little') for q in quads)
    return list(b[:16]), list(b[16:])

def gmul(a, b):
    r = 0
    while b:
        if b & 1: r ^= a
        a = (a << 1) ^ (0x11b if a & 0x80 else 0); b >>= 1
    return r
def affine(a):  # the linear part of the S-box
    r = 0
    for s in range(5): r ^= ((a << s) | (a >> (8 - s))) & 0xff
    return r
inverse = [next((y for y in range(256) if gmul(x, y) == 1), 0) for x in range(256)]
sbox = [affine(i) ^ 0x63 for i in inverse]
unaffine = [0] * 256
for v in range(256): unaffine[affine(v)] = v

def swizzle(t, i): return t[i] if i < 16 else 0
def basis(pair, x): return swizzle(pair[0], x & 15) ^ swizzle(pair[1], x >> 4)
inv, inva = take('inv')
def invert(x):
    i, k = x >> 4, x & 15; ak = swizzle(inva, k); j = i ^ k
    iak, jak = swizzle(inv, i) ^ ak, swizzle(inv, j) ^ ak
    return swizzle(inv, iak) ^ j, swizzle(inv, jak) ^ i
def read(pair, io, jo): return swizzle(pair[0], io) ^ swizzle(pair[1], jo)
def then(f, pair): return [f(v) for v in pair[0]], [f(v) for v in pair[1]]
def linear(f): return [f(v) for v in range(16)], [f(v << 4) for v in range(16)]

ipt = take('ipt'); sbo = take('sbo')
B = lambda x: basis(ipt, x)
unB = [0] * 256
for v in range(256): unB[B(v)] = v
D = lambda x: B(unaffine[x])
unD = [0] * 256
for v in range(256): unD[D(v)] = v
isbo = then(lambda v: unaffine[v], sbo)
T = [('ENC_IN', ipt, 'standard bytes to the basis the inversion wants'), ('ENC_BACK', linear(lambda v: unB[v]), 'and back'),
     ('SBOX', sbo, 'the S-box without its constant 0x63, as standard bytes'), ('SBOX1', then(B, sbo), 'the same in the basis'), ('SBOX2', then(lambda v: B(gmul(v, 2)), sbo), 'and twice that'),
     ('DEC_IN', linear(D), 'the inverse of the affine step of the S-box, in the basis'), ('DEC_BACK', linear(lambda v: unD[v]), 'and back'),
     ('ISBOX', isbo, 'the inverse S-box, as standard bytes')] + [
     ('ISBOX%X' % m, then(lambda v, m=m: D(gmul(v, m)), isbo), 'times %d, as DEC_IN has it' % m) for m in (14, 11, 13, 9)]
by = {n: p for n, p, _ in T}
for x in range(256):
    assert basis(by['ENC_BACK'], B(x)) == x and basis(by['DEC_IN'], x) == D(x) and basis(by['DEC_BACK'], D(x)) == x
    io, jo = invert(B(x)); s = sbox[x]
    assert read(by['SBOX'], io, jo) ^ 0x63 == s and read(by['SBOX1'], io, jo) == B(s ^ 0x63) and read(by['SBOX2'], io, jo) == B(gmul(s ^ 0x63, 2))
    io, jo = invert(D(s) ^ D(0x63))
    assert read(by['ISBOX'], io, jo) == x and all(read(by['ISBOX%X' % m], io, jo) == D(gmul(x, m)) for m in (14, 11, 13, 9))

def const(t): return '{' + ', '.join('0x%02x' % v for v in t[:8]) + ', \\\n        ' + ', '.join('0x%02x' % v for v in t[8:]) + '}'
def shuffle(f): return [f(i) for i in range(16)]
row = lambda i, n: 4 * (i // 4) + (i + n) % 4                       # byte n further down the same column
shift = lambda i, back=1: (i + 4 * back * (i % 4)) % 16             # where ShiftRows takes byte i from
out = ['/*', ' * Tables of 16 bytes for aes_wasm.c, which holds them in registers while it reads them. Written by gen-aes-perm.py,', ' * from those of asm/vpaes-x86_64.pl (Mike Hamburg, public domain; Copyright 2011-2025 The OpenSSL Project Authors, Apache License 2.0). Do not edit.', ' */', '',
       '/* The inverse of a nibble, and that times the constant of the field; 0x80 stands for the inverse of 0, and reads as 0. */', '#define PERM_INV    \\\n    ' + const(inv), '#define PERM_INVA    \\\n    ' + const(inva), '']
for name, pair, about in T:
    out += ['/* %s%s */' % (about[0].upper() + about[1:], '.')]
    out += ['#define PERM_%s    \\\n    %s, \\\n    %s' % (name, const(pair[0]), const(pair[1])), '']
for name, back in (('SHIFT', 1), ('INV_SHIFT', -1)):
    out += ['/* Byte r + n of each column in the place of byte r, then %s. */' % ('ShiftRows' if back == 1 else 'InvShiftRows')]
    # The turn within a column comes last, so the place it reads is found first.
    out += ['#define PERM_%s%d    \\\n    %s' % (name, n, const(shuffle(lambda i: row(shift(i, back), n)))) for n in range(4)] + ['']
out += ['/* The same turns alone. */'] + ['#define PERM_TURN%d    \\\n    %s' % (n, const(shuffle(lambda i: row(i, n)))) for n in (1, 2)]
open(root + '/crypto/aes/aes_wasm_perm.h', 'w').write('\n'.join(out) + '\n')
