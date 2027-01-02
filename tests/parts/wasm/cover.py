#!/usr/bin/env python3
# cover.py: writes COVER.tsv, a line for each instruction of ops.mjs: its test, or why it has none.
import re, os
here = os.path.dirname(os.path.abspath(__file__)); n = m = 0; out = ['instruction\ttest\tnote']
FLAG = 'behind a flag that this V8 has off: '
for name, code, sig, group in re.findall(r"\['([^']+)', (0x[0-9a-f]+), '([^']*)', '([^']+)'", open(here + '/ops.mjs').read()):
    c = int(code, 16); t = why = ''
    if 'f16' in name: why = FLAG + 'fp16'
    elif group.startswith('relaxed'): t, why = 'tests/compilers/relaxed-simd.js', 'only where one answer is allowed'
    elif group.startswith(('simd_1', 'simd_const', 'simd_mask')): t = 'simd-lane.js'
    elif group == 'simd_mvp_0_operand': t = 'simd-float.js' if re.search(r'^f|f32x4|f64x2', name) else 'simd-int.js'
    elif group in ('load_mem', 'store_mem') or group.startswith('simd_mem'): t = 'mem-32.js, mem-32b.js, mem-64.js'
    elif re.search(r'atomic\.(wait|notify)', name): t = 'threads.js'
    elif group == 'atomic': t = 'atomics.js, mem-atomic.js, threads.js'
    elif group == 'atomic_gc' or name.endswith('_shared'): why = FLAG + 'shared objects'
    elif group == 'atomic_0_operand': t, why = '', 'its effect cannot be asked by one program'
    elif group == 'wasmfx': t, why = 'tests/compilers/continuations.js', FLAG + 'wasmfx'
    elif group == 'numeric_wide': why = FLAG + 'wide arithmetic'
    elif name.startswith('string'): why = FLAG + 'stringref'
    elif 'desc' in name or 'cast_nop' in name: why = FLAG + 'custom descriptors, or for tests alone'
    elif group == 'gc': t = 'gc.js'
    elif re.match(r'(table|memory|data|elem)\.', name): t = 'bulk.js'
    elif group == 'control' or name in ('select', 'call_ref', 'return_call_ref', 'return_call', 'return_call_indirect', 'ref.as_non_null'): t, why = ('control.js, tail-ring.js', '') if name != 'nop_for_testing' else ('', 'for tests alone')
    elif group == 'misc': t = 'wrappers-*.js, control.js, gc.js'
    elif re.search(r'\.(trunc|reint|wrap|conv|ext|dem|prom)', name): t = 'num-convert.js'
    else: t = 'num-%s.js' % name.split('.')[0]
    if name in ('nop',): t, why = '', 'does nothing'
    n += 1; m += bool(t); out.append(f'{name}\t{t}\t{why}')
open(here + '/COVER.tsv', 'w').write('\n'.join(out) + '\n'); print(f'{m} of {n} have a test')
