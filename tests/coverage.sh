#!/bin/bash
# coverage.sh <folder>...: joins what programs built with NW_COUNT=1 wrote (deps/v8/src/diagnostics/nw-count.h) and names every builtin, Maglev node and backend instruction that nothing emitted or ran.
#   NW_COUNT=1 NW_COUNT_DIR=<folder> scripts/configure.sh; NW_COUNT_DIR=<folder> scripts/build.sh d8; NW_COUNT_DIR=<folder> tests/run.sh mjsunit 1 1 --variants all; tests/coverage.sh <folder>
# The folder must be one that the test user may write (chmod 1777). coverage.tsv in the first folder has every line: kind, name, emitted, ran.
# "Linux too" behind a name: the same tests on this computer's own d8 (native/coverage.tsv.gz, x64) never ran it either, so no test reaches it, whatever the port does. Backend instructions differ by processor.
# Folders of several machines: name them all. On the WASIX host the folder is one on the disk the programs see.
exec python3 - "$(dirname "$0")/native/coverage.tsv.gz" "$@" <<'P'
import collections, glob, gzip, os, sys
known = sys.argv.pop(1)
linux = {tuple(l.split('\t')[:2]): int(l.split('\t')[3]) for l in gzip.open(known, 'rt')} if os.path.exists(known) else {}
if len(sys.argv) < 2:
    sys.exit('coverage.sh <folder>...')
sums, files = collections.OrderedDict(), 0
for folder in sys.argv[1:]:
    for path in [os.path.join(folder, 'names.tsv')] + sorted(glob.glob(os.path.join(glob.escape(folder), 'count.*.tsv'))) + sorted(glob.glob(os.path.join(glob.escape(folder), 'joined*.tsv'))):
        if not os.path.exists(path):
            continue
        files += not path.endswith('names.tsv')
        for line in open(path):
            kind, name, emitted, ran = line.rstrip('\n').split('\t')
            row = sums.setdefault((kind, name), [0, 0])
            row[0] += int(emitted); row[1] += int(ran)
if not files:
    sys.exit('no count.*.tsv: was the program built with NW_COUNT=1, and may the test user write the folder?')
with open(os.path.join(sys.argv[1], 'coverage.tsv'), 'w') as f:
    f.writelines('%s\t%s\t%d\t%d\n' % (k + tuple(v)) for k, v in sums.items())
for kind in ('builtin', 'maglev', 'backend', 'simd'): # simd: each vector operation, which the wasm backend has under a few names
    rows = [(n, v) for (k, n), v in sums.items() if k == kind]
    if not rows:
        continue
    never = [n for n, v in rows if not v[0] and not v[1]] # The builtins are emitted as mksnapshot runs: name the folder of the build too.
    unrun = [n for n, v in rows if v[0] and not v[1]]
    print('%s: %d, %d ran, %d emitted and never run, %d never emitted' % (kind, len(rows), sum(v[1] > 0 for _, v in rows), len(unrun), len(never)))
    for title, names in (('emitted, never run', unrun), ('never emitted', never)):
        for name in names:
            print('  %s  %s  %s%s' % (kind, title, name, '  Linux too' if linux.get((kind, name)) == 0 else ''))
print('%d files' % files)
P
