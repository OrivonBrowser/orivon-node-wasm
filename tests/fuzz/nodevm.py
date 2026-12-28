#!/usr/bin/env python3
"""nodevm.py <from> <count> [<batch>]: the programs of make-nodevm.mjs in node: this computer's (NW_NATIVE_NODE, else node24) and ours (NW_NODE, a command) with the collector as usual, with many small collections and
with marking that goes on step by step. One line for each difference, as run.mjs; exit 1 when there is one."""
import json, os, re, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__)); start, count, batch = int(sys.argv[1]), int(sys.argv[2]), int((sys.argv[3:] or [50])[0])
native, ours = os.environ.get('NW_NATIVE_NODE', 'node24'), os.environ['NW_NODE']
SIDES = {'native': (native, []), 'plain': (ours, []), 'scav': (ours, ['--stress-scavenge=30']), 'mark': (ours, ['--stress-incremental-marking', '--stress-marking=40', '--stress-compaction'])}
LINE = re.compile(r'^(\d+) ([0-9a-f]+|STACK|NEVER) \d+$'); compared = dict.fromkeys(SIDES, 0); left_out = dict(compared); different = 0
def side(name, programs):
    program, flags = SIDES[name]; got = {}; left = programs
    while left:
        with tempfile.NamedTemporaryFile('w', suffix='.json') as f:
            json.dump(left, f); f.flush()
            p = subprocess.run(['timeout', '-k', '5', '900', program, '--expose-gc', '--experimental-vm-modules', *flags, here + '/node-programs.cjs', f.name], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, errors='replace')
        n = 0
        for m in filter(None, map(LINE.match, p.stdout.split('\n'))): got[int(m[1])] = m[2]; n += 1
        if n < len(left): got[left[n][0]] = 'CRASH'; print('#', name, left[n][0], 'rc', p.returncode, p.stderr[:600].replace('\n', ' | '), flush=True); n += 1
        left = left[n:]
    return got
for at in range(start, start + count, batch):
    make = "(async () => { const { program } = await import('%s/make-nodevm.mjs'); console.log(JSON.stringify(Array.from({ length: %d }, (_, i) => [%d + i, program(%d + i)]))); })()" % (here, min(batch, start + count - at), at, at)
    programs = json.loads(subprocess.run(['node24', '-e', make], check=True, stdout=subprocess.PIPE).stdout); all_of = {name: side(name, programs) for name in SIDES}
    for name in list(SIDES)[1:]:
        for seed, _ in programs:
            a, b = all_of['native'][seed], all_of[name][seed]
            if 'STACK' in (a, b) or a in ('CRASH', 'NEVER'): left_out[name] += 1; continue
            compared[name] += 1
            if a != b: different += 1; print('nodevm\tnative/%s\t%d\t%s\t%s' % (name, seed, a, b), flush=True)
    print('; '.join('# nodevm native/%s: %d compared, %d left out' % (n, compared[n], left_out[n]) for n in list(SIDES)[1:]) + '; seeds %d to %d, %d differ' % (start, at + len(programs) - 1, different), flush=True)
sys.exit(different > 0)
