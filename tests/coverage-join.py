#!/usr/bin/env python3
"""coverage-join.py <folder>: adds the count.*.tsv that programs built with NW_COUNT=1 wrote into one joined.<number>.tsv and takes them away: a whole suite writes tens of thousands.
It may run while the tests do: a file has its name only once it is whole."""
import collections
import glob
import os
import sys
import time

folder = sys.argv[1]
paths = glob.glob(os.path.join(glob.escape(folder), 'count.*.tsv'))
sums = collections.OrderedDict()
for path in paths:
    with open(path) as f:
        for line in f:
            kind, name, emitted, ran = line.rstrip('\n').split('\t')
            row = sums.setdefault((kind, name), [0, 0])
            row[0] += int(emitted)
            row[1] += int(ran)
if paths:
    to = os.path.join(folder, 'joined.%d.tsv' % time.time_ns())
    with open(to + '.part', 'w') as f:
        f.writelines('%s\t%s\t%d\t%d\n' % (k + tuple(v)) for k, v in sums.items())
    os.rename(to + '.part', to)
    for path in paths:
        os.unlink(path)
print('%d files joined' % len(paths))
