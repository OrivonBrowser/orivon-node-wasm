#!/usr/bin/env python3
"""port-list.py <old v8> <new v8> [<port v8>] [--diff] [--check <file>]: what V8's compilers gained, lost or changed between two versions, and which of the port's own
files (src/**/wasm/) name it. One line for each: kind, state (new, gone, changed), name, then the port's files or "-".
--diff also prints what changed in each changed one. --check fails on a name that <file> (patches/v8/OPERATIONS.md) does not hold in backquotes. <new v8> is V8 without the port."""
import difflib, os, re, sys

known = None
if '--check' in sys.argv:
    i = sys.argv.index('--check'); known = set(re.findall(r'`(\w+)`', open(sys.argv[i + 1]).read())); del sys.argv[i:i + 2]
args = [a for a in sys.argv[1:] if not a.startswith('--')]
diff = '--diff' in sys.argv
if len(args) < 2: sys.exit(__doc__)
old, new = args[0], args[1]
port = args[2] if len(args) > 2 else new

def read(root, f):
    try: s = open(os.path.join(root, 'src', f), errors='replace').read()
    except FileNotFoundError: return ''
    s = re.sub(r'/\*.*?\*/', ' ', s, flags=re.S)
    return re.sub(r'//[^\n]*', '', s)

def squash(s): return re.sub(r'\s+', ' ', s).strip()

def block(s, i):
    """The text from the first brace at or after i to its closing one."""
    a = s.find('{', i); d = 0
    for j in range(a, len(s)):
        if s[j] == '{': d += 1
        elif s[j] == '}':
            d -= 1
            if d == 0: return s[i:j + 1]
    return s[i:]

def classes(s, pattern):
    out = {}
    for m in re.finditer(pattern, s, flags=re.M):
        end = re.search(r'[;{]', s[m.end():])
        if end and end.group() == '{': out[m.group(1)] = squash(block(s, m.start()))
    return out

def entries(s, pattern=r'\bV\(\s*(\w+)((?:[^()]|\([^()]*\))*)\)'):
    """V(Name, ...) of the list macros alone."""
    out = {}
    for m in re.finditer(r'^#define (\w+LIST\w*)\([^)]*\)((?:[^\n]*\\\n)*[^\n]*)', s, flags=re.M):
        for e in re.finditer(pattern, m.group(2)): out.setdefault(e.group(1), squash(e.group(2).replace('\\', ' ')))
    return out

def methods(s, cls):
    """What a machine-dependent class has to define: the declarations inside it."""
    m = re.search(r'^class (?:V8_\w+(?:\([^)]*\))? )?%s\b[^;{]*\{' % cls, s, flags=re.M)
    if not m: return {}
    b = block(s, m.start()); out = {}
    for d in re.finditer(r'^  (?:[\w:<>,*&\[\] ]|\n {4,})+?[ *&](\w+)(?<!DCHECK)(?<!UNREACHABLE)\((?:[^()]|\([^()]*\))*\)[^;{]*[;{]', b, flags=re.M):
        out[d.group(1)] = out.get(d.group(1), '') + ' ' + squash(d.group())
    return out

def builtins(s):
    out = {}
    for m in re.finditer(r'\b(ASM|TFJ|TFJ_TSA|TFC|TFC_TSA|TFS|TFH|TFH_TSA|BCH|BCH_TSA|CPP)\(\s*(\w+)((?:[^()]|\([^()]*\))*)\)', s):
        out[m.group(2)] = m.group(1) + squash(m.group(3).replace('\\', ' '))
    return out

def kinds(root):
    r = lambda f: read(root, f)
    inl = r('codegen/interface-descriptors-inl.h')
    ops = r('compiler/turboshaft/operations.h')
    codes = {}
    for f in ('compiler/backend/instruction-codes.h',): codes.update(entries(r(f)))
    return {
        'maglev-node': classes(r('maglev/maglev-ir.h'), r'^class (\w+)\b(?=[^;{]*:)'),
        'maglev-list': entries(r('maglev/maglev-ir.h')),
        'maglev-assembler': methods(r('maglev/maglev-assembler.h'), 'MaglevAssembler'),
        'turboshaft-op': classes(ops, r'^struct (\w+Op)\b'),
        'turboshaft-list': entries(ops),
        'machine-opcode': entries(r('compiler/opcodes.h')),
        'machine-operator': {**entries(r('compiler/machine-operator.cc')), **methods(r('compiler/machine-operator.h'), 'MachineOperatorBuilder')},
        'instruction-code': codes,
        'instruction-selector': methods(r('compiler/backend/instruction-selector.h'), 'InstructionSelector'),
        'code-generator': methods(r('compiler/backend/code-generator.h'), 'CodeGenerator'),
        'descriptor': classes(r('codegen/interface-descriptors.h'), r'^class (?:V8_\w+ )?(\w+Descriptor)\b'),
        'descriptor-inl': {m.group(1): squash(block(inl, m.start())) for m in re.finditer(r'^\w[\w :]*? (\w+Descriptor::\w+)\(', inl, flags=re.M)},
        'builtin': builtins(r('builtins/builtins-definitions.h')),
        'liftoff': methods(r('wasm/baseline/liftoff-assembler.h'), 'LiftoffAssembler'),
        'baseline-assembler': methods(r('baseline/baseline-assembler.h'), 'BaselineAssembler'),
        'regexp': methods(r('regexp/regexp-macro-assembler.h'), 'RegExpMacroAssembler'),
        'external-reference': entries(r('codegen/external-reference.h')),
        'root': entries(r('roots/roots.h')),
        'reloc': {m: '' for m in re.findall(r'^    ([A-Z][A-Z0-9_]+)\b', r('codegen/reloc-info.h'), flags=re.M)},
    }

files = {}
for d, _, fs in os.walk(os.path.join(port, 'src')):
    if os.path.basename(d) != 'wasm' or d.endswith('src/wasm') or d.endswith('test/wasm'): continue
    for f in fs:
        if f.endswith(('.h', '.cc')): files[f] = set(re.findall(r'\w+', open(os.path.join(d, f), errors='replace').read()))

def names(kind, n):
    n = n.split('::')[0]; out = {n}
    if kind.startswith('turboshaft') and n.endswith('Op'): out |= {n[:-2], 'k' + n[:-2], 'Visit' + n[:-2]}
    if kind in ('machine-opcode', 'machine-operator'): out |= {'k' + n, 'Visit' + n}
    return out

a, b = kinds(old), kinds(new); missing = []
for kind in b:
    if not a[kind] or not b[kind]: print(f'{kind}\tEMPTY\told {len(a[kind])} new {len(b[kind])}: the reader above no longer fits V8'); continue
    for n in sorted(set(a[kind]) | set(b[kind])):
        state = 'new' if n not in a[kind] else 'gone' if n not in b[kind] else 'changed' if a[kind][n] != b[kind][n] else None
        if not state: continue
        if known is not None:
            if n.split('::')[0] not in known: missing.append(f'{kind}\t{state}\t{n}')
            continue
        where = sorted(f for f, words in files.items() if words & names(kind, n))
        print(f'{kind}\t{state}\t{n}\t{" ".join(where) or "-"}')
        if diff and state == 'changed':
            w = lambda s: re.sub(r'([;{}])', r'\1\n', s).split('\n')
            for l in difflib.unified_diff(w(a[kind][n]), w(b[kind][n]), lineterm='', n=0):
                if not l.startswith(('---', '+++', '@@')): print('    ' + l.strip()[:220])
if missing: sys.exit('no line for:\n' + '\n'.join(missing))
if known is not None: print('every new, gone and changed name has a line')
