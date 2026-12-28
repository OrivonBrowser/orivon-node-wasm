#!/usr/bin/env python3
# run.py [--rounds 9] [--engines ours,jitless,native] [--program node|d8] [--dir <folder with out/Release>] [--flags '<for ours>'] [--also <name>=<dir>[,<flags>]] [--save <file>] [program...]
# Each of programs/ in a process of its own, after it has run for a while: the middle of nine runs and, in brackets, the fastest, which a loaded machine disturbs least, in milliseconds, how many times native it is, the first thirty runs together (how fast it gets fast), and the machine's load beside each row.
# --also puts another build or other flags in the same table, its runs taken in turn with the others', so that the load of the machine falls on both.
import argparse, json, os, statistics, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.environ['NW_ROOT']
a = argparse.ArgumentParser(); a.add_argument('--rounds', type=int, default=9); a.add_argument('--turns', type=int, default=1); a.add_argument('--engines', default='ours,jitless,native'); a.add_argument('--program', default='node')
a.add_argument('--dir', default=os.environ.get('SRC', root + '/src')); a.add_argument('--flags', default=''); a.add_argument('--also', action='append', default=[]); a.add_argument('--save'); a.add_argument('names', nargs='*')
o = a.parse_args(); names = o.names or sorted(f[:-3] for f in os.listdir(here + '/programs')); host = os.environ.get('NW_HOST', root + '/host')
def ours(d, flags):
    return [root + '/bin/node24', '--experimental-wasm-exnref', '--max-old-space-size=4096', host + '/scripts/wasix-run.mjs', '--unmarked', '--dir', '/', '--cwd', here, '--env', f'NODE_ICU_DATA={d}/out/Release/icudt.dat', f'{d}/out/Release/{o.program}', *flags]
engines = {'ours': ours(o.dir, o.flags.replace("," , " ").split()), 'jitless': ours(o.dir, ['--jitless']), 'native': [f'{root}/native/out/Release/{o.program}'], 'native-jitless': [f'{root}/native/out/Release/{o.program}', '--jitless']}
chosen = o.engines.split(',')
for x in o.also:
    k, _, rest = x.partition('='); d, _, flags = rest.partition(','); engines[k] = ours(d or o.dir, flags.replace("," , " ").split()); chosen.append(k)
# As root the measured process goes before everything else on the machine.
first = ['nice', '-n', '-20'] if os.geteuid() == 0 else []
print('| Program | ' + ' | '.join(chosen) + ' | ours / native | first 30 runs: ' + ', '.join(chosen) + ' | load |'); print('|---' * (len(chosen) + 4) + '|'); out = {}; bad = 0
for n in names:
    got = {k: {'times': [], 'first': []} for k in chosen}; answers = {}
    for turn in range(o.turns):
        for k in chosen if turn % 2 == 0 else reversed(chosen):
            p = subprocess.run(first + ['timeout', '-k', '5', '120'] + engines[k] + [here + '/speed.js'] + (['--'] if o.program == 'd8' else []) + [here + '/programs', n, str(o.rounds)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL, cwd=here)
            try: r = json.loads(p.stdout.decode().strip().split('\n')[-1])
            except ValueError: print(f'{n} {k}: rc {p.returncode} {(p.stdout + p.stderr).decode()[-600:]}', file=sys.stderr); bad = 1; continue
            answers[k] = r['answer']; got[k]['times'] += r['times']; got[k]['first'].append(r['early'])
    if len(set(answers.values())) > 1: print(f'{n}: the answers differ: {answers}', file=sys.stderr); bad = 1
    m = {k: statistics.median(v['times']) if v['times'] else float('nan') for k, v in got.items()}; f = {k: statistics.median(v['first']) if v['first'] else float('nan') for k, v in got.items()}
    ratio = f"{m['ours'] / m['native']:.1f}" if 'ours' in m and 'native' in m else ''
    print(f'| {n} | ' + ' | '.join(f'{m[k]:.2f} ({min(got[k]["times"], default=0):.2f})' for k in chosen) + f' | {ratio} | ' + ', '.join(f'{f[k]:.0f}' for k in chosen) + f' | {os.getloadavg()[0]:.0f} |', flush=True); out[n] = {'median': m, 'fastest': {k: min(v['times'], default=None) for k, v in got.items()}, 'first30': f}
if o.save: json.dump(out, open(o.save, 'w'), indent=1)
sys.exit(bad)
