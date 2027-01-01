#!/usr/bin/env python3
"""test262 as food for the compilers. Its programs run each function once or twice, so that a variant like stress_maglev compiles few of them; here the text of each test is the body of a function
that is called --calls times in one realm: it and what it calls get hot, are compiled, deoptimize and are compiled again. Many tests do not hold when they run twice, so nothing is judged by
what test262 says: what each call threw, and what the test printed, has to be the same on both engines.

tests/hot262.py <k> <of> --engine native|wasm --variant v --out <file> [--against <file of the other engine>] [--jobs N] [--only <glob or @file>] [--calls N] [-- <flags>]
Prints each test whose answer is not that of the other file; a line of <file> is the test and what each call did."""
import argparse
import collections
import fnmatch
import json
import os
import select
import subprocess
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, 'suites'))
import run  # noqa: E402
import v8  # noqa: E402

DRIVER = r"""
const list = JSON.parse(read(LIST)), put = print, text = JSON.stringify;
const said = (e) => { try { return Object(e) === e ? String(e.name) + ': ' + String(e.message) : typeof e + ' ' + String(e); } catch (_) { return 'what cannot be said'; } };
let i = 0;
function step() {
  if (i >= list.length) return;
  const files = list[i], realm = Realm.createAllowCrossRealmAccess(), did = [];
  put('\n@@B ' + i);
  Realm.global(realm).quit = () => { throw new Error('quit'); };
  let turns = 0;
  try {
    for (const f of files.slice(0, -1)) Realm.eval(realm, 'load(' + text(f) + ')');
    const test = Realm.eval(realm, '(function () {' + read(files[files.length - 1]) + '\n})');
    for (let n = 0; n < CALLS; n++) {
      try { test.call(Realm.global(realm)); did.push('ended'); } catch (e) { did.push(said(e)); }
    }
  } catch (e) { did.push('never began: ' + said(e)); }
  // What the calls left for later: a few turns are enough for promises, which have no time in them.
  const finish = () => {
    if (turns++ < 3) return setTimeout(finish, 0);
    put('\n@@E ' + i + ' ' + text(did));
    try { Realm.dispose(realm); } catch (_) {}
    i++;
    setTimeout(step, 0);
  };
  setTimeout(finish, 0);
}
step();
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('share', type=int)
    parser.add_argument('of', type=int)
    parser.add_argument('--engine', choices=('wasm', 'native'), default='wasm')
    parser.add_argument('--variant', default='always_turbofan')
    parser.add_argument('--out', required=True)
    parser.add_argument('--against')
    parser.add_argument('--only', action='append', default=[])
    parser.add_argument('--calls', type=int, default=8)
    parser.add_argument('--chunk', type=int, default=200)
    parser.add_argument('--stall', type=float, default=60)
    parser.add_argument('--jobs', type=int, default=int(os.environ.get('JOBS', 3)))
    argv = sys.argv[1:]
    flags = argv[argv.index('--') + 1:] if '--' in argv else []
    o = parser.parse_args(argv[:argv.index('--')] if '--' in argv else argv)
    o.suite, o.flags, o.variants, o.run_skipped = 'test262', flags, o.variant, True
    out_path, against = os.path.abspath(o.out), o.against and os.path.abspath(o.against)
    wasm = o.engine == 'wasm'

    def engine(program):
        r = subprocess.run(['bash', os.path.join(HERE, 'engine.sh'), o.engine, program], stdout=subprocess.PIPE, text=True, check=True)
        return r.stdout.strip().splitlines()[-1]

    def share(names):
        exact = {line.split('\t')[0].strip() for p in o.only if p.startswith('@') for line in open(p[1:])}
        return [n for n in sorted(set(names)) if not o.only or n in exact or any(fnmatch.fnmatchcase(n, p) for p in o.only)][o.share - 1::o.of]

    disk = engine('--files') if wasm else tempfile.gettempdir()
    tests = v8.tests(o, os.environ['SRC'], engine, share, run.environment)
    d8 = os.environ.get('NW_BATCH_D8') or (os.path.join(run.OUT, 'engine', 'wasm', 'd8') if wasm else engine('d8'))  # NW_BATCH_D8: a tab's.
    groups, names = collections.defaultdict(list), set()
    for test in tests:
        if test.name in names:
            continue  # Its strict half: a body that is a function's has most of it already.
        names.add(test.name)
        seen = {}

        def capture(command, env, cwd, timeout, stdin=None):
            seen.update(command=[str(c) for c in command], cwd=cwd)
            return 0, False, '', '', 0

        test.start(capture, 10)
        args = seen['command'][1:]
        # Agents wait for each other by the clock.
        if '--module' in args or any(a.endswith('harness-agent.js') for a in args):
            continue
        groups[seen['cwd'], tuple(a for a in args if a.startswith('-') and a != '--throws')].append((test.name, [a for a in args if not a.startswith('-')]))
    chunks = collections.deque((key, members[at:at + o.chunk]) for key, members in groups.items() for at in range(0, len(members), o.chunk))
    folder = os.path.join(disk, 'tmp', 'hot-%d' % os.getpid()) if wasm else os.path.join(disk, 'hot-%d' % os.getpid())
    inside = '/tmp/hot-%d' % os.getpid() if wasm else folder
    os.makedirs(folder)
    os.chmod(folder, 0o755)
    answers, lock, number = {}, threading.Lock(), [0]

    def one(key, members):
        cwd, given = key
        with lock:
            number[0] += 1
            name = 'c%d' % number[0]
        for suffix, content in (('.json', json.dumps([m[1] for m in members])), ('.js', 'const LIST = %s, CALLS = %d;\n%s' % (json.dumps('%s/%s.json' % (inside, name)), o.calls, DRIVER))):
            with open(os.path.join(folder, name + suffix), 'w') as f:
                f.write(content)
            os.chmod(f.name, 0o644)
        as_user = dict(user=run.USER, group=run.USER, extra_groups=[]) if os.getuid() == 0 else {}
        process = subprocess.Popen([d8, *given, '%s/%s.js' % (inside, name)], cwd=cwd, env=run.environment(), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, start_new_session=True, **as_user)
        buffer, at, said, done, since, how = b'', None, [], 0, time.monotonic(), 'ended the program'
        while True:
            if not select.select([process.stdout], [], [], 1)[0]:
                if time.monotonic() - since > o.stall:
                    how = 'never ended'
                    break
                continue
            data = os.read(process.stdout.fileno(), 65536)
            if not data:
                break
            *lines, buffer = (buffer + data).split(b'\n')
            for line in (raw.decode('utf-8', 'replace') for raw in lines):
                if line.startswith('@@B '):
                    at, said, since = int(line[4:]), [], time.monotonic()
                elif line.startswith('@@E ') and at is not None:
                    answers[members[at][0]] = line.split(' ', 2)[2] + (' printed ' + json.dumps(said[:50]) if any(said) else '')
                    done, at, since = at + 1, None, time.monotonic()
                elif at is not None and len(said) < 50 and line:
                    said.append(line.replace('%s/%s.js' % (inside, name), 'driver.js')[:300])
        run.kill(process.pid)
        code = process.wait()
        if done < len(members):
            answers[members[done][0]] = how if how == 'never ended' else '%s, exit %d: %s' % (how, code, json.dumps(said[-20:]))
            if done + 1 < len(members):
                chunks.append((key, members[done + 1:]))
        for suffix in ('.json', '.js'):
            os.unlink(os.path.join(folder, name + suffix))

    begun = time.monotonic()

    def work():
        while True:
            try:
                key, members = chunks.popleft()
            except IndexError:
                return
            one(key, members)
            if number[0] % 20 == 0:
                print('%d s: %d answers, %d starts to come' % (time.monotonic() - begun, len(answers), len(chunks)), file=sys.stderr, flush=True)

    threads = [threading.Thread(target=work, daemon=True) for _ in range(o.jobs)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    os.rmdir(folder)
    with open(out_path, 'w', encoding='utf-8') as f:
        for name in sorted(answers):
            f.write('%s\t%s\n' % (name, answers[name].replace('\t', ' ')))
    differ = []
    if against:
        with open(against, encoding='utf-8') as f:
            other = dict(line.rstrip('\n').split('\t', 1) for line in f)
        differ = [n for n in sorted(answers) if n in other and other[n] != answers[n].replace('\t', ' ')]
        for n in differ:
            print('%s\n    here   %s\n    there  %s' % (n, answers[n][:700], other[n][:700]))
    print('hot262 %s %s %d/%d: %d tests, %d calls each, %d s%s' % (o.engine, o.variant, o.share, o.of, len(answers), o.calls, time.monotonic() - begun, '; %d differ' % len(differ) if against else ''))
    return 1 if differ else 0


if __name__ == '__main__':
    sys.exit(main())
