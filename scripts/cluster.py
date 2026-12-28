#!/usr/bin/env python3
"""cluster.py <node tree> [--size N]: makes a configured build compile V8 in clusters, one file that includes several, as V8's own build does (gni/cluster_build.gni). Most of what a compiler does for a V8
source is reading its headers, so this takes a fraction of the time. Run it after each configure. A cluster of the compiler's takes up to 4 GB: two jobs on a computer of 16.

It rewrites the .ninja files of out/Release for V8's sources and tests. The files that BUILD.gn keeps out of clusters stay apart.
A cluster that does not compile: name one of its files with --apart, and tell why in APART below."""
import argparse
import collections
import glob
import os
import re

# Beside what BUILD.gn names. Paths from deps/v8.
APART = set()
TARGETS = ('v8_base_without_compiler', 'v8_compiler', 'v8_compiler_for_mksnapshot_source_set', 'v8_initializers', 'torque_generated_initializers', 'torque_generated_definitions',
           'cppgc_base', 'v8_cctest', 'v8_unittests', 'node_cctest')
# V8 does not cluster these.
WHOLE = ('src/inspector/', 'src/torque/', 'src/base/', 'src/libplatform/', 'src/libsampler/', 'third_party/')
SMALL = ('src/compiler/turboshaft', 'src/maglev')

parser = argparse.ArgumentParser()
parser.add_argument('tree')
parser.add_argument('--size', type=int, default=12)
parser.add_argument('--apart', action='append', default=[])
options = parser.parse_args()
out = os.path.join(options.tree, 'out', 'Release')
v8 = os.path.join(options.tree, 'deps', 'v8')
apart = APART | set(options.apart)
for folder in ('', 'test/cctest', 'test/unittests'):
    with open(os.path.join(v8, folder, 'BUILD.gn')) as f:
        text = f.read()
    for block in re.findall(r'exclude_from\w*cluster\s*=\s*\[(.*?)\n\s*\]', text, re.S):
        apart |= {os.path.normpath(os.path.join(folder, name)) for name in re.findall(r'"([^"]+)"', block)}

EDGE = re.compile(r'^build (obj/\S+\.o): cxx (\S+\.cc)((?: \|\|? .*)?)$')
for target in TARGETS:
    for path in glob.glob(os.path.join(out, 'obj', '**', target + '.ninja'), recursive=True):
        with open(path) as f:
            lines = re.sub(r'\$\n\s*', '', f.read()).split('\n')
        groups, objects = collections.defaultdict(list), {}
        for number, line in enumerate(lines):
            m = EDGE.match(line)
            if not m or 'clustered/' in line:
                continue
            object_file, source, rest = m.groups()
            own = os.path.relpath(os.path.join(out, source), v8)
            if own in apart or own.startswith(WHOLE):
                continue
            # What is indented under the edge would be its own flags.
            if number + 1 < len(lines) and lines[number + 1].startswith(' '):
                continue
            folder = os.path.dirname(own) + ('/tsa' if own.endswith('-tsa.cc') else '')
            groups[folder, rest].append((number, object_file, source))
        replaced, added, dropped = {}, [], set()
        for (folder, rest), files in sorted(groups.items()):
            size = 5 if folder.startswith(SMALL) else options.size
            for i in range(0, len(files), size):
                part = files[i:i + size]
                if len(part) < 2:
                    continue
                name = 'gen/clustered/%s.%s.%d.cc' % (target, re.sub(r'[^\w]+', '-', folder).strip('-'), i // size)
                os.makedirs(os.path.join(out, 'gen', 'clustered'), exist_ok=True)
                text = ''.join('#include "%s"\n' % os.path.relpath(os.path.join(out, source), os.path.join(out, 'gen', 'clustered')) for _, _, source in part)
                full = os.path.join(out, name)
                if not os.path.exists(full) or open(full).read() != text:
                    with open(full, 'w') as f:
                        f.write(text)
                object_file = 'obj/' + name[4:-3] + '.o'
                added.append('build %s: cxx %s%s' % (object_file, name, rest))
                for at, (number, old, _) in enumerate(part):
                    dropped.add(number)
                    replaced[old] = object_file if at == 0 else None
        if not added:
            continue
        done = []
        for number, line in enumerate(lines):
            if number in dropped:
                continue
            if line.startswith('build ') and '.o' in line:
                line = ' '.join(w for w in (replaced.get(w, w) for w in line.split(' ')) if w is not None)
            done.append(line)
        first = next(i for i, l in enumerate(done) if l.startswith('build ') and ': cxx ' in l) if any(': cxx ' in l for l in done) else next(i for i, l in enumerate(done) if l.startswith('build ') and 'alink' in l or 'link' in l)
        done[first:first] = added
        with open(path, 'w') as f:
            f.write('\n'.join(done))
        print('%s: %d files in %d clusters' % (target, len(dropped), len(added)))

# mksnapshot has the compiler's sources built once more, with nothing told differently: its library takes the objects of the first.
TWIN, FIRST = 'v8_compiler_for_mksnapshot_source_set', 'v8_compiler'
for path in glob.glob(os.path.join(out, 'obj', '**', TWIN + '.ninja'), recursive=True):
    with open(path) as f:
        lines = re.sub(r'\$\n\s*', '', f.read()).split('\n')
    with open(os.path.join(os.path.dirname(path), FIRST + '.ninja')) as f:
        first = re.sub(r'\$\n\s*', '', f.read())
    built = set(re.findall(r'^build (\S+\.o): cxx ', first, re.M))
    told = [[re.search(r'^%s = (.*)$' % name, text, re.M).group(1).split() for name in ('defines', 'cflags', 'cflags_cc')] for text in (first, '\n'.join(lines))]
    if told[0] != told[1]:
        continue
    shared, done = {}, []
    for line in lines:
        m = EDGE.match(line)
        twin = m and m.group(1).replace(TWIN, FIRST)
        if twin in built:
            shared[m.group(1)] = twin
        else:
            done.append(line)
    if shared:
        with open(path, 'w') as f:
            f.write('\n'.join(' '.join(shared.get(w, w) for w in line.split(' ')) for line in done))
        print('%s: %d objects shared with %s' % (TWIN, len(shared), FIRST))
