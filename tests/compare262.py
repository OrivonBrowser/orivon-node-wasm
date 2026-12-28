#!/usr/bin/env python3
"""Holds what batch262.py and run.sh wrote with --results of test262 in one variant to what the native d8 answered in the same variant, with the same flags, and writes down what differs.

tests/compare262.py <variant> --ours <results>... --native <results>... --out <file> [--say <a line for the head>]...

A later file wins over an earlier one for the same test. The head of the file counts; its lines are what differs, by name: from native's answer in that variant, and where that one is not native's of `default`
(tests/native/test262.tsv.gz), which is the other question: whether the answers of `default` hold for the variant."""
import argparse
import collections
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run  # noqa: E402


def read(paths, variant):
    rows = {}
    for path in paths:
        with open(path, encoding='utf-8') as f:
            for line in f:
                p = line.rstrip('\n').split('  ')
                if len(p) >= 5 and p[2].split('+')[0] == variant:
                    rows[p[1], p[2][len(variant):]] = p[3]
    return rows


parser = argparse.ArgumentParser()
parser.add_argument('variant')
parser.add_argument('--ours', nargs='+', required=True)
parser.add_argument('--native', nargs='+', required=True)
parser.add_argument('--out', required=True)
parser.add_argument('--say', action='append', default=[])
o = parser.parse_args()
ours, native = read(o.ours, o.variant), read(o.native, o.variant)
first = {(t, v[len('default'):]): r for (t, v), (r, _) in run.read_record('test262').items()}
alike = [k for k in native if native[k] == 'PASS' and ours.get(k) == 'PASS']
differ = sorted(k for k in set(ours) | set(native) if ours.get(k) != native.get(k))
worse = [k for k in differ if native.get(k) == 'PASS']
moved = sorted(k for k in native if first.get(k) not in (None, 'SKIP', native[k]))
known = sum(first.get(k) == 'SKIP' for k in native)
count = collections.Counter(ours.values())
with open(o.out, 'w', encoding='utf-8') as f:
    for line in ['test262 ' + o.variant, *o.say,
                 '%d of %d pass here as natively; %d tests here (%s), %d natively' % (len(alike), sum(r == 'PASS' for r in native.values()), len(ours), ', '.join('%d %s' % (n, r) for r, n in count.most_common()), len(native)),
                 '%d differ from native in this variant, %d of them pass natively; %d native answers are not those of `default`; %d tests that test262.status leaves out ran on both' % (len(differ), len(worse), len(moved), known)]:
        f.write('# %s\n' % line)
    f.write('# test\tvariant\there\tnative\tnative, default\n')
    for k in sorted(set(differ) | set(moved)):
        f.write('%s\t%s%s\t%s\t%s\t%s\n' % (k[0], o.variant, k[1], ours.get(k, 'not run'), native.get(k, 'not run'), first.get(k, 'none')))
print(open(o.out).read()[:3000])
