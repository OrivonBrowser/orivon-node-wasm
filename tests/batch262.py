#!/usr/bin/env python3
"""A first pass over test262 in few starts of d8: each test in a new realm of one program, judged by the same
output processor that judges it in a start of its own. What is red here, and what cannot run so (modules, agents),
is written to --rest, to be run again by tests/run.sh, one start each. A pass here is taken as a pass; a red one
never counts until it is red in a start of its own.

tests/batch262.py <k> <of> --results <file> --rest <file> [--variants a,b] [--jobs N] [--only <glob>] [--engine native] [-- <flags>]

--engine orivon asks a tab of the browser that orivon/lab.sh holds open. --engine native asks the same Node.js's d8 for Linux, whose answers for a variant that tests/native/ has no record of say whether those of `default` hold for it."""
import argparse
import collections
import fnmatch
import json
import os
import re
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
const list = JSON.parse(read(LIST));
let i = 0;
function step() {
  if (i >= list.length) return;
  const t = list[i];
  print('\n@@B ' + i);
  const realm = Realm.createAllowCrossRealmAccess();
  let code = null, threw = 0, turns = 0;
  Realm.global(realm).quit = (c) => { if (code === null) code = c | 0; };
  try {
    // load() in the realm, not Realm.eval of the text: the script keeps its file's name, which import() resolves from,
    // and d8 prints what it throws as it does in a start of its own.
    for (const f of t.f) Realm.eval(realm, 'load(' + JSON.stringify(f) + ')');
  } catch (e) {
    threw = 1;
  }
  function finish() {
    if (t.a && !threw && code === null && turns++ < 200) return setTimeout(finish, 0);
    print('\n@@E ' + i + ' ' + (code === null ? '-' : code) + ' ' + threw);
    try { Realm.dispose(realm); } catch (_) {}
    i++;
    setTimeout(step, 0);
  }
  setTimeout(finish, 0);
}
step();
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('share', type=int)
    parser.add_argument('of', type=int)
    parser.add_argument('--results', required=True)
    parser.add_argument('--rest', required=True)
    parser.add_argument('--variants', default='default')
    parser.add_argument('--only', action='append', default=[])
    parser.add_argument('--jobs', type=int, default=int(os.environ.get('JOBS', 3)))
    parser.add_argument('--engine', choices=('wasm', 'native', 'orivon'), default='wasm')
    parser.add_argument('--run-skipped', action='store_true', help='run what test262.status leaves out too')
    parser.add_argument('--chunk', type=int, default=250)
    parser.add_argument('--stall', type=float, default=45)
    argv = sys.argv[1:]
    flags = argv[argv.index('--') + 1:] if '--' in argv else []
    options = parser.parse_args(argv[:argv.index('--')] if '--' in argv else argv)
    options.suite, options.flags = 'test262', flags
    orivon = options.engine == 'orivon'  # In a tab that orivon/lab.sh holds open: a start says all it has to say when it ends.
    if orivon:
        options.engine, options.stall = 'wasm', max(options.stall, 1800)
    wasm = options.engine == 'wasm'
    results_path, rest_path = os.path.abspath(options.results), os.path.abspath(options.rest)

    def engine(program):
        r = subprocess.run(['bash', os.path.join(HERE, 'engine.sh'), options.engine, program], stdout=subprocess.PIPE, text=True, check=True)
        return r.stdout.strip().splitlines()[-1]

    def share(names):
        names = sorted(set(names))
        if options.only:
            names = [n for n in names if any(fnmatch.fnmatchcase(n, p) for p in options.only)]
        return names[options.share - 1::options.of]

    disk = engine('--files') if wasm else tempfile.gettempdir()
    recorded = run.read_record('test262')
    tests = v8.tests(options, os.environ['SRC'], engine, share, run.environment)
    d8 = os.environ.get('NW_BATCH_D8') or (os.path.join(run.OUT, 'engine', 'wasm', 'd8') if wasm else engine('d8'))  # NW_BATCH_D8: a tab's.
    start = [os.environ['NW_NODE24'], os.path.join(HERE, 'orivon', 'one.mjs'), 'd8'] if orivon else [d8]
    print('%d tests listed' % len(tests), file=sys.stderr)

    log = open(results_path, 'w')
    rest = open(rest_path, 'w')
    lock = threading.Lock()
    counted = collections.Counter()

    def keep(test, result, ms, why=''):
        with lock:
            counted[result] += 1
            log.write('test262  %s  %s  %s  %d\n' % (test.name, test.variant, result, ms))

    def later(test, why):
        with lock:
            counted['later'] += 1
            rest.write('%s\t%s\t%s\n' % (test.name, test.variant, why.replace('\n', ' ')[:300]))
            rest.flush()

    groups = collections.defaultdict(list)
    for test in tests:
        if test.skip:
            keep(test, 'SKIP', 0)
            continue
        seen = {}

        def capture(command, env, cwd, timeout, stdin=None):
            seen.update(command=[str(c) for c in command], cwd=cwd)
            return 0, False, '', '', 0

        test.start(capture, 10)
        args = seen['command'][1:]
        files = [a for a in args if not a.startswith('-')]
        given = [a for a in args if a.startswith('-')]
        known = run.native_answer(recorded, test)
        with open(os.path.join(seen['cwd'], files[-1]), encoding='utf-8', errors='replace') as f:
            text = f.read()
        # import() in a shared program leaves the microtasks of the tests after it unrun.
        if '--module' in given or any(f.endswith('harness-agent.js') for f in files) or re.search(r'\bimport\s*(\.\s*\w+\s*)?\(', text):
            later(test, 'alone: module, import() or agent')
            continue
        if known and known[0] != 'PASS':
            later(test, 'alone: native does not pass')
            continue
        throws = '--throws' in given
        key = (seen['cwd'], tuple(a for a in given if a != '--throws'))
        is_async = any(f.endswith('harness-done.js') for f in files)
        groups[key].append((test, files, throws, is_async))

    chunks = collections.deque()
    for key, members in groups.items():
        for at in range(0, len(members), options.chunk):
            chunks.append((key, members[at:at + options.chunk]))
    print('%d groups, %d starts' % (len(groups), len(chunks)), file=sys.stderr)
    folder = os.path.join(disk, 'tmp', 'batch-%d' % os.getpid())
    os.makedirs(folder, exist_ok=True)
    os.chmod(folder, 0o755)
    inside = '/tmp/batch-%d' % os.getpid() if wasm else folder
    total = len(chunks)

    def judge(member, code, threw, out, ms):
        test, files, throws, _ = member
        exit_code = code if code is not None else (1 if bool(threw) != throws else 0)
        done = test.start(lambda *a, **k: (exit_code, False, out, '', ms), 10)
        if done.result == 'PASS':
            keep(test, 'PASS', ms)
        else:
            later(test, 'red in a realm: ' + out.strip()[-250:])

    def one(number, key, members):
        cwd, given = key
        name = 'c%d-%d' % (threading.get_ident() % 100000, number)
        with open(os.path.join(folder, name + '.json'), 'w') as f:
            json.dump([{'f': m[1], 'a': m[3]} for m in members], f)
        with open(os.path.join(folder, name + '.js'), 'w') as f:
            f.write('const LIST = %s;\n%s' % (json.dumps('%s%s/%s.json' % ('/orivon/app' if orivon else '', inside, name)), DRIVER))
        for suffix in ('.json', '.js'):
            os.chmod(os.path.join(folder, name + suffix), 0o644)
        as_user = dict(user=run.USER, group=run.USER, extra_groups=[]) if os.getuid() == 0 else {}
        process = subprocess.Popen([*start, *given, '%s/%s.js' % (inside, name)], cwd=cwd, env={**run.environment(), **({'LAB_INFO': os.environ['LAB_INFO']} if orivon else {})}, stdin=subprocess.DEVNULL,
                                   stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, start_new_session=True, **as_user)
        buffer, current, out, done_to, since, died = b'', None, [], 0, time.monotonic(), 'ended'
        while True:
            ready = select.select([process.stdout], [], [], 1)[0]
            if not ready:
                if time.monotonic() - since > options.stall:
                    died = 'stalled'
                    break
                continue
            data = os.read(process.stdout.fileno(), 65536)
            if not data:
                break
            buffer += data
            *lines, buffer = buffer.split(b'\n')
            for raw in lines:
                line = raw.decode('utf-8', 'replace')
                if line.startswith('@@B '):
                    current, out, since = int(line[4:]), [], time.monotonic()
                elif line.startswith('@@E ') and current is not None:
                    _, at, code, threw = line.split()
                    judge(members[int(at)], None if code == '-' else int(code), int(threw), '\n'.join(out) + '\n',
                          int((time.monotonic() - since) * 1000))
                    done_to, current, since = int(at) + 1, None, time.monotonic()
                    # An async test that says nothing may mean that the program runs no more jobs: the rest get a new one.
                    if members[int(at)][3] and code == '-' and threw == '0' and not any('Test262:' in l for l in out):
                        died = 'silent'
                        break
                elif current is not None and len(out) < 2000:
                    out.append(line)
            if died == 'silent':
                break
        run.kill(process.pid)
        process.wait()
        for suffix in ('.json', '.js'):
            if not os.environ.get('NW_KEEP'):
                os.unlink(os.path.join(folder, name + suffix))
        if died == 'silent' and done_to < len(members):
            with lock:
                chunks.appendleft((key, members[done_to:]))
        elif done_to < len(members):
            later(members[done_to][0], 'the realm run %s here, exit %s: %s' % (died, process.returncode, ' '.join(out)[-200:]))
            if done_to + 1 < len(members):
                with lock:
                    chunks.appendleft((key, members[done_to + 1:]))

    begun = time.monotonic()
    started = [0]

    def work():
        while True:
            try:
                key, members = chunks.popleft()
            except IndexError:
                return
            with lock:
                started[0] += 1
                number = started[0]
            one(number, key, members)
            with lock:
                log.flush()
                if number % 20 == 0:
                    print('%d s, start %d of %d: %s' % (time.monotonic() - begun, number, total, dict(counted)), file=sys.stderr, flush=True)

    threads = [threading.Thread(target=work, daemon=True) for _ in range(options.jobs)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    print('batch262 %d/%d: %s in %d s' % (options.share, options.of, dict(counted), time.monotonic() - begun))


if __name__ == '__main__':
    main()
