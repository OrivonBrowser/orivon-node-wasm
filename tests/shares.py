#!/usr/bin/env python3
"""shares.py [seconds a start costs on the host] [times slower]: writes shares.tsv from what the native programs took, so that a share ends in about a minute on four cores. Once a suite has run on the WebAssembly
program, give what was measured: the time of one test that does nothing, and how much longer the work itself takes."""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import run

start, slower = float(sys.argv[1]) if len(sys.argv) > 1 else 1.5, float(sys.argv[2]) if len(sys.argv) > 2 else 5
lines = ['# suite\ttests\tnative seconds (default variant, one after another)\tshares native\tshares wasm (%.1f s a start, %.0f times slower)\n' % (start, slower)]
for suite in run.SUITES:
    rows = [(k, v) for k, v in run.read_record(suite).items() if k[1].split('+')[0].split('#')[0] == 'default']
    if not rows:
        continue
    ran = [v[1] / 1000 for _, v in rows if v[0] != 'SKIP' or v[1]]
    # Tests of ports and of time run one after another.
    cores = 1 if suite == 'uv' else 4
    lines.append('%s\t%d\t%d\t%d\t%d\n' % (suite, len(rows), sum(ran), math.ceil(sum(ran) / cores / 60), math.ceil((sum(ran) * slower + len(ran) * start) / cores / 60)))
with open(os.path.join(HERE, 'shares.tsv'), 'w') as f:
    f.write(''.join(lines).replace('\\\t', '\t'))
print(''.join(lines), end='')
