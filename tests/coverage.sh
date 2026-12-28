#!/bin/bash
# coverage.sh <folder>...: joins what programs built with NW_COUNT=1 wrote (deps/v8/src/diagnostics/nw-count.h) and names every builtin, Maglev node and backend instruction that nothing emitted or ran.
#   NW_COUNT=1 NW_CLUSTER=1 scripts/configure.sh; NW_COUNT_DIR=<folder of the build> scripts/build.sh d8
#   tests/coverage-run.sh /count; tests/coverage.sh $W/root/count <folder of the build>: mksnapshot counts there what it emitted for the builtins.
# The folder must be one that the test user may write (chmod 1777). coverage.tsv in the first folder has every line: kind, name, emitted, ran.
# "Linux too" behind a name: the same tests on this computer's own d8 (native/coverage.tsv.gz, x64) never ran it either, so no test reaches it, whatever the port does. Backend instructions differ by processor.
# A name that has a reason in native/coverage-reasons.tsv is counted and not printed; --all prints it too.
# Folders of several machines: name them all. On the WASIX host the folder is one on the disk the programs see.
exec python3 - "$(dirname "$0")/native" "$@" <<'P'
import collections, glob, gzip, os, re, sys
native = sys.argv.pop(1)
known = os.path.join(native, 'coverage.tsv.gz')
reasons = [l.rstrip('\n').split('\t') for l in open(os.path.join(native, 'coverage-reasons.tsv')) if not l.startswith('#')]
def reason(kind, name):
    return next((r[2] for r in reasons if r[0] == kind and re.fullmatch(r[1], name)), None)
linux = {tuple(l.split('\t')[:2]): int(l.split('\t')[3]) for l in gzip.open(known, 'rt')} if os.path.exists(known) else {}
every = '--all' in sys.argv
sys.argv = [a for a in sys.argv if a != '--all']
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
    why = collections.Counter(reason(kind, n) or 'NO REASON' for n in unrun + never)
    print('  not run, by the reason of native/coverage-reasons.tsv: ' + ', '.join('%d %s' % (c, w) for w, c in why.most_common()))
    late = [n for n, v in rows if v[1] and reason(kind, n)]
    if late:
        print('  has a reason and ran, so take it out there: ' + ' '.join(late))
    for title, names in (('emitted, never run', unrun), ('never emitted', never)):
        for name in names:
            if reason(kind, name) and not every:
                continue
            print('  %s  %s  %s%s' % (kind, title, name, '  Linux too' if linux.get((kind, name)) == 0 else ''))
print('%d files' % files)
P
