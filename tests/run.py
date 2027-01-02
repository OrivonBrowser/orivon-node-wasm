#!/usr/bin/env python3
"""Runs one share of a suite of Node.js or V8 on a build of the program and compares it with what the same Node.js built for
Linux answered. See README.md beside this file. The suites themselves are read by their own harnesses: suites/v8.py and
suites/node.py ask them which tests there are, how each is started and what its output means; this file starts them."""
import argparse
import collections
import fcntl
import fnmatch
import gzip
import json
import os
import pwd
import re
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
OUT = os.environ.get('NW_OUT') or os.path.join(REPO, 'out')  # A second build judged at the same time (NW_SRC, NW_DISK) needs one of its own.
sys.path.insert(0, os.path.join(HERE, 'suites'))
V8 = ('mjsunit', 'intl', 'webkit', 'message', 'inspector', 'wasm-js', 'cctest', 'unittests', 'test262', 'wasm-spec-tests', 'debugger')
SUITES = V8 + ('node', 'node-cctest', 'uv')
USER = 1999  # The tests of files and ports expect to be nobody in particular: root may do what they say is refused.


class Test:
    """`start(run)` runs the test through `run` and returns a Done; `skip` says why its own suite leaves it out."""
    def __init__(self, name, variant, start, skip=None, alone=False, foreseen=('PASS',)):
        self.name, self.variant, self.start, self.skip, self.alone = name, variant, start, skip, alone
        self.foreseen = foreseen  # What its suite's own list expects of it.


Done = collections.namedtuple('Done', 'result ms text')


class Runner:
    """Starts programs: as a user without rights, in a group of their own that is ended with them."""
    def __init__(self, wasm):
        self.wasm = wasm
        self.lock = threading.Lock()
        self.live = set()

    def __call__(self, command, env, cwd, timeout, stdin=None):
        with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
            as_user = dict(user=USER, group=USER, extra_groups=[]) if os.getuid() == 0 else {}
            start = time.monotonic()
            # Files, not pipes: a program that a test leaves behind keeps its end open.
            process = subprocess.Popen([str(c) for c in command], env=env, cwd=cwd, stdin=subprocess.DEVNULL if stdin is None else stdin,
                                       stdout=out, stderr=err, start_new_session=True, umask=0o022, **as_user)
            with self.lock:
                self.live.add(process.pid)
            timed_out = False
            try:
                code = process.wait(timeout)
            except subprocess.TimeoutExpired:
                timed_out = True
                kill(process.pid)
                code = process.wait()
            ms = int((time.monotonic() - start) * 1000)
            kill(process.pid)
            with self.lock:
                self.live.discard(process.pid)
            # The host says 128 + the signal, as a shell does.
            if self.wasm and 128 < code < 160 and not timed_out:
                code = 128 - code
            return code, timed_out, text(out), text(err), ms

    def stop(self):
        with self.lock:
            for pid in self.live:
                kill(pid)


class Warm:
    """Starts a WebAssembly program as Runner does, but many in one process of the host (warm.mjs), which holds its compiled code: a
    start takes a fifth of the time. A program that does not end, or a hundred that did, end that process. What is red is run again by Runner."""
    KIND, SCRIPT = 'warm', 'warm.mjs'
    FLAGS = ['--experimental-wasm-exnref', '--wasm-lazy-validation', '--expose-gc', '--max-old-space-size=4096', '--no-wasm-code-gc']

    def __init__(self, cold, program, called=None):
        self.cold, self.program = cold, program
        self.most = 40 if program == 'node' else 100  # Programs in one process.
        self.megabytes = int(os.environ.get('NW_WARM_MB', 1400 if program == 'node' else 800))
        self.called = called or program  # What V8's runner calls it.
        self.mine = threading.local()
        self.folder = os.path.join(OUT, 'engine', 'wasm', self.KIND)
        self.node = os.path.join(os.environ['NW_ROOT'], 'bin', 'node24')
        subprocess.run([self.node, os.path.join(HERE, self.SCRIPT), 'build', self.folder], check=True)
        self.disk = os.environ.get('NW_DISK') or os.path.join(os.environ.get('W') or os.environ['NW_ROOT'], 'root')

    def begin(self):
        mine = self.mine
        mine.out, mine.err = tempfile.TemporaryFile(), tempfile.TemporaryFile()
        for f in (mine.out, mine.err):
            fcntl.fcntl(f, fcntl.F_SETFL, fcntl.fcntl(f, fcntl.F_GETFL) | os.O_APPEND)
        status, theirs = os.pipe()
        inside = '/usr/bin/' + self.program
        as_user = dict(user=USER, group=USER, extra_groups=[]) if os.getuid() == 0 else {}
        env = environment()
        env.update({k: os.environ[k] for k in ('NW_HOST', 'CHROME', 'NW_TAB_PAGE', 'LAB_INFO') if k in os.environ})
        if getattr(mine, 'folder', None):
            env['TMPDIR'] = mine.folder
        mine.process = subprocess.Popen(['/bin/bash', '-c', 'exec 3>&%d; exec "$@"' % theirs, 'warm', self.node, *self.FLAGS, os.path.join(HERE, self.SCRIPT), 'serve', self.folder, self.disk, self.disk + inside, inside],
                                        env=env, stdin=subprocess.PIPE, stdout=mine.out, stderr=mine.err, pass_fds=[theirs], start_new_session=True, umask=0o022, **as_user)
        os.close(theirs)
        mine.status, mine.count = status, 0
        with self.cold.lock:
            self.cold.live.add(mine.process.pid)
        if self.answer(120) != 'ready':
            sys.exit('%s did not start: %s' % (self.SCRIPT, text(mine.err)))

    def answer(self, timeout):
        said, end = b'', time.monotonic() + timeout
        while not said.endswith(b'\n'):
            if not select.select([self.mine.status], [], [], max(0, end - time.monotonic()))[0]:
                return None
            part = os.read(self.mine.status, 100)
            if not part:
                return 'gone'
            said += part
        return said.decode().strip()

    def held(self):
        """The memory of its process: what a program held is given back late, and several runs may share a machine."""
        try:
            with open('/proc/%d/statm' % self.mine.process.pid) as f:
                return int(f.read().split()[1]) * os.sysconf('SC_PAGE_SIZE')
        except (OSError, ValueError, IndexError):
            return 0

    def end(self):
        mine = self.mine
        kill(mine.process.pid)
        code = mine.process.wait()
        with self.cold.lock:
            self.cold.live.discard(mine.process.pid)
        mine.process.stdin.close()
        os.close(mine.status)
        mine.process = None
        return code

    def tidy(self):
        pass

    def takes(self, command, env, stdin):
        return os.path.basename(str(command[0])) == self.called and stdin is None and not any(k.startswith('ORIVON_WASIX_') for k in env)

    def __call__(self, command, env, cwd, timeout, stdin=None):
        mine = self.mine
        if not self.takes(command, env, stdin):
            return self.cold(command, env, cwd, timeout, stdin)
        if getattr(mine, 'process', None) is None:
            self.begin()
        for f in (mine.out, mine.err):
            f.truncate(0)
        given = ['PATH=/usr/bin:/bin', 'HOME=/home/nwtest'] + ['%s=%s' % (k, v) for k, v in env.items() if k == 'NW_COUNT_DIR' or k not in ('PATH', 'HOME') and not k.startswith('NW_')]  # A build that counts writes there (coverage.sh).
        start = time.monotonic()
        mine.process.stdin.write((json.dumps(dict(args=[str(c) for c in command[1:]], env=given, cwd=str(cwd))) + '\n').encode())
        mine.process.stdin.flush()
        said = self.answer(timeout)
        ms = int((time.monotonic() - start) * 1000)
        mine.count += 1
        ended = self.end() if said in (None, 'gone') or mine.count >= self.most or self.held() > self.megabytes << 20 else 0
        code = ended if said in (None, 'gone') else int(said)
        if 128 < code < 160 and said not in (None, 'gone'):
            code = 128 - code
        # A program that crashes says 134: a process that is gone is the host's, and words in V8's manner are then of the Node.js that runs it.
        gone = self.lost(code) if said == 'gone' else ''
        return code, said is None, text(mine.out), text(mine.err) + gone, ms

    def lost(self, code):
        return '\nthe process of the host itself is gone: %s\n' % code


class Tab(Warm):
    """The same in a page of headless Chromium (tab-engine/), one browser for each job. `alone`: a new browser for each program. A page that dies is a CRASH that says "the page is gone",
    with what Chromium says of it; a program that crashes says so itself, in a page that goes on."""
    KIND, SCRIPT, FLAGS = 'tab', 'tab-engine/serve.mjs', []

    def __init__(self, cold, program, called=None, alone=False):
        super().__init__(cold, program, called)
        self.most, self.megabytes = 1 if alone else self.most, int(os.environ.get('NW_TAB_MB', 4000))
        self.folders = set()
        self.elsewhere = []  # What a page cannot be asked, and the host in Node.js was.

    def begin(self):
        # Chromium's own files, tens of megabytes: it is ended by a signal and takes nothing away itself.
        self.mine.folder = tempfile.mkdtemp(prefix='nw-tab-')
        if os.getuid() == 0:
            os.chown(self.mine.folder, USER, USER)
        self.folders.add(self.mine.folder)
        super().begin()

    def end(self):
        code = super().end()
        shutil.rmtree(self.mine.folder, ignore_errors=True)
        return code

    def tidy(self):
        for folder in self.folders:
            shutil.rmtree(folder, ignore_errors=True)

    def takes(self, command, env, stdin):
        if os.path.basename(str(command[0])) == self.called and stdin is None:
            return True
        self.elsewhere.append(' '.join(map(str, command[-1:])))
        return False

    def held(self):
        """The browser's too: every process of the group, what they share counted once for each of them."""
        total = 0
        for pid in filter(str.isdigit, os.listdir('/proc')):
            try:
                if os.getpgid(int(pid)) == self.mine.process.pid:
                    with open('/proc/%s/statm' % pid) as f:
                        total += int(f.read().split()[1]) * os.sysconf('SC_PAGE_SIZE')
            except (OSError, ValueError, IndexError):
                pass
        return total

    def lost(self, code):
        return '\nthe engine of the tab ended: %s\n' % code


def kill(group):
    try:
        os.killpg(group, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        pass


def text(file, most=32 << 20):
    file.seek(0)
    return file.read(most).decode('utf-8', 'replace')


def environment(extra=()):
    """What a program is started with: little, so that this computer's own settings change no answer."""
    env = {k: os.environ[k] for k in ('TZ', 'TERM') if k in os.environ}
    env.setdefault('TERM', 'xterm-256color')  # The tests of colours leave themselves out without one, and what starts a run may have none.
    # A folder in PATH that the test user may not enter turns "there is no such program" into "permission denied".
    env['PATH'] = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'
    home = os.path.join(tempfile.gettempdir(), 'nw-home')
    env.update(LANG='en_US.UTF-8', HOME=home, USER='nwtest', LOGNAME='nwtest')
    env.update({k: v for k, v in os.environ.items() if k.startswith(('ORIVON_', 'NW_', 'NODE_TEST_'))})
    env.update(extra)
    return env


def record_file(suite):
    return os.path.join(HERE, 'native', suite + '.tsv.gz')


def read_record(suite):
    """{(test, variant): (result, ms)}"""
    path = record_file(suite)
    if not os.path.exists(path):
        return {}
    with gzip.open(path, 'rt', encoding='utf-8') as f:
        rows = [line.rstrip('\n').split('\t') for line in f if not line.startswith('#')]
    return {(r[0], r[1]): (r[2], int(r[3])) for r in rows}


def write_record(suite, rows, about):
    path = record_file(suite)
    # Times are kept to a tenth of a second: they set limits of ten seconds and more.
    lines = ['# %s. test, variant, result, ms\n' % about]
    lines += ['%s\t%s\t%s\t%d\n' % (t, v, r, round(ms, -2)) for (t, v), (r, ms) in sorted(rows.items())]
    with open(path + '.new', 'wb') as raw, gzip.GzipFile(filename='', mode='wb', fileobj=raw, mtime=0) as f:
        f.write(''.join(lines).encode())
    os.replace(path + '.new', path)


def read_limits(suite):
    found = {}
    with open(os.path.join(HERE, 'limits.tsv'), encoding='utf-8') as f:
        for number, line in enumerate(f, 1):
            if line.startswith('#') or not line.strip():
                continue
            row = line.rstrip('\n').split('\t')
            if len(row) != 4 or row[2] not in ('native-addon', 'memory-over-4gb', 'other-processor', 'no-such-thing-in-a-tab'):
                sys.exit('limits.tsv:%d: suite, test, one of the four reasons, a sentence' % number)
            if row[0] == suite:
                found[row[1]] = row[2]
    return found


def read_sandbox(suite):
    with open(os.path.join(HERE, 'sandbox.tsv'), encoding='utf-8') as f:
        rows = [line.rstrip('\n').split('\t') for line in f if line.strip() and not line.startswith('#')]
    return [(r[1], r[2]) for r in rows if r[0] == suite]


# What a line that says why a program failed looks like, the best first.
CAUSES = [re.compile(p) for p in (
    r'^the (page|process of the host itself|engine of the tab).* (is gone|ended): .*',
    r'^#\s*(Check failed|Debug check failed|unreachable code|[Uu]nimplemented|Assertion failed).*', r'^#\s*Fatal .*', r'.*orivon_32v1.*|.*(RuntimeError|LinkError|CompileError): .*',
    r'.*(AddressSanitizer|Assertion .* failed|FATAL ERROR|Flag processing error).*', r'^\s*(Uncaught )?\w*(Error|Exception)\b.*|.*\b\w+Error( \[\w+\])?: .*',
    r'.*(Failure:|: Failure|not ok |Unknown flag|unrecognized flag|bad option|Expected|expected).*', r'^[-+] .*')]


def cause(result, message):
    """The one line that failures of the same kind share: numbers, addresses and paths taken out."""
    lines = [l for l in message.splitlines() if l.strip() and not re.match(r'^(Command: |=+$|--- \w+ ---$|#$|# (exit code|Output from) |Received signal|==== C stack|\s*\S+\([^)]*\) \[0x|\s*\[0x)', l)]
    said = [l for l in lines if not re.match(r'exit -?\d+', l)]
    line = next((l for p in CAUSES for l in lines if p.match(l)), said[-1] if said else lines[-1] if lines else 'exit 0')
    if line.startswith('exit '):
        return '%s %s, said nothing' % (result, line[:60])
    line = re.sub(r'0x[0-9a-f]+', '0x..', line.strip())
    line = re.sub(r'(file://)?/[\w./@+-]*/', '', line)
    line = re.sub(r'\d+', 'N', line)
    return '%s %s' % (result, line[:180])


def last_lines(message, count=30):
    return '\n'.join(l[:2000] for l in message.rstrip().splitlines()[-count:])


def main():
    parser = argparse.ArgumentParser(prog='tests/run.sh', description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('suite', choices=SUITES)
    parser.add_argument('share', type=int)
    parser.add_argument('of', type=int)
    parser.add_argument('--engine', choices=('native', 'wasm', 'tab', 'site', 'orivon'), default=None, help='what is run: native with --record, else wasm; tab: the same program in a page of headless Chromium; site: there too, started as a site starts it; orivon: in a tab of Orivon that orivon/lab.sh holds open')
    parser.add_argument('--record', action='store_true', help='keep the answers of the native program in tests/native/')
    parser.add_argument('--jobs', type=int, default=int(os.environ.get('JOBS', 4)))
    parser.add_argument('--variants', default='default', help='of V8\'s runner: default, jitless, stress, always_sparkplug, stress_maglev, always_turbofan, turbolev... (all: those seven); gc_stress alone, on a build with V8\'s test features')
    parser.add_argument('--only', action='append', default=[], help='the tests whose name matches this pattern, or is in the file of "@file"')
    parser.add_argument('--list', action='store_true', help='say what would run')
    parser.add_argument('--factor', type=float, default=None, help='a test may take this many times what it took natively (30, native: 10), --least at least')
    parser.add_argument('--least', type=float, default=None, help='the shortest time limit, seconds (40, since each program a test starts takes 1 to 3 s to start; native: 10)')
    parser.add_argument('--limit', type=float, default=120, help='seconds for a test with no native time')
    parser.add_argument('--quick-first', '--shortest-first', dest='quick_first', action='store_true', help='for a first look: most answers soonest')
    parser.add_argument('--again', type=int, default=3, help='how often a red test is run again, alone')
    parser.add_argument('--again-most', type=int, default=60, help='with more red tests than this none is run again')
    parser.add_argument('--run-skipped', action='store_true', help='run what a .status file leaves out too (V8\'s suites)')
    parser.add_argument('--all', action='store_true', help='print the line of every test, not only of what differs')
    parser.add_argument('--results', help='write the line of every test to this file')
    parser.add_argument('--warm', action='store_true', help='run many tests in each process of the host, four times as fast; what is red is run again in one of its own')
    parser.add_argument('--node', help='another native node to run, such as node24, to see what a different version looks like')
    argv = sys.argv[1:]
    flags = argv[argv.index('--') + 1:] if '--' in argv else []
    options = parser.parse_args(argv[:argv.index('--')] if '--' in argv else argv)
    if not 1 <= options.share <= options.of:
        parser.error('a share is 1 to %d' % options.of)
    options.engine = options.engine or ('native' if options.record else 'wasm')
    if options.record and (options.engine != 'native' or options.node or flags or options.run_skipped or os.environ.get('NW_FAULT')):
        parser.error('only the native program itself, without flags or skipped tests, is recorded')
    if options.variants == 'all':
        options.variants = 'default,jitless,stress,always_sparkplug,stress_maglev,always_turbofan,turbolev'
    options.flags = flags
    # The same files, limits and answers to be held to: only what starts the program is another.
    options.tab = options.engine if options.engine in ('tab', 'site', 'orivon') else None
    os.environ['NW_TAB_PAGE'] = options.tab or 'tab'
    if options.tab == 'orivon':
        Tab.SCRIPT = 'orivon/serve.mjs'
    if options.tab:
        options.engine = 'wasm'
    options.results = options.results and os.path.abspath(options.results)
    if options.node:
        os.environ['NW_NODE'] = shutil.which(options.node) or options.node
    factor = options.factor or (10 if options.engine == 'native' else 30)
    options.least = options.least or (10 if options.engine == 'native' else 40)

    def engine(program):
        r = subprocess.run(['bash', os.path.join(HERE, 'engine.sh'), options.engine, program], stdout=subprocess.PIPE, text=True)
        if r.returncode:
            sys.exit('engine.sh %s %s ended with %d' % (options.engine, program, r.returncode))
        return r.stdout.strip().splitlines()[-1]

    tree = os.environ.get('NW_NATIVE') or os.path.join(os.environ['NW_ROOT'], 'native')
    if options.engine == 'wasm':
        tree = os.environ['SRC']
        engine('--files')
    for folder in ('nw-home', 'nw-test'):
        folder = os.path.join(tempfile.gettempdir(), folder)
        os.makedirs(folder, exist_ok=True)
        if os.getuid() == 0:
            os.chown(folder, USER, USER)
    recorded = read_record(options.suite)
    run = Runner(options.engine == 'wasm')

    def share(names):
        """Every `of`-th name of the sorted list, so that a share depends on nothing but the list."""
        names = sorted(set(names))
        if options.only:
            # "@file" stands for the names in that file, one a line: thousands of them are no argument list.
            exact = {line.split('\t')[0].strip() for p in options.only if p.startswith('@') for line in open(p[1:])}
            names = [n for n in names if n in exact or any(fnmatch.fnmatchcase(n, p) for p in options.only if not p.startswith('@'))]
        return names[options.share - 1::options.of]

    if options.suite in V8:
        import v8 as suite
    elif options.suite == 'node':
        import node as suite
    else:
        import programs as suite
    tests = suite.tests(options, tree, engine, share, environment)
    if options.list:
        for t in tests:
            print('%s\t%s%s' % (t.name, t.variant, '\tSKIP ' + t.skip if t.skip else ''))
        return 0

    def limit(test):
        known = native_answer(recorded, test)
        return options.limit if known is None or known[0] == 'TIMEOUT' or options.record else max(options.least, known[1] / 1000 * factor)

    results, broken = {}, []
    lock = threading.Lock()
    begun = time.monotonic()
    log = open(options.results, 'w') if options.results else None
    live = open(options.results + '.live', 'w') if options.results else None  # A line as each test ends: a long run can be read before it is over.
    stopping = threading.Event()

    folder = os.path.join(OUT, 'fail', options.suite)
    os.makedirs(folder, exist_ok=True)

    def fail_file(test):
        return os.path.join(folder, re.sub(r'[^\w.+-]', '_', '%s.%s' % (test.name, test.variant))[-200:])

    warm, alone = None, run
    if options.warm or options.tab:
        single = {'node': 'node', 'node-cctest': 'cctest', 'uv': 'uv_run_tests_a'}
        if options.engine != 'wasm' or options.suite not in V8 + (tuple(single) if options.tab else ('node',)):
            parser.error('--warm is for node, d8 and V8\'s test programs on the host')
        called, program = (single[options.suite],) * 2 if options.suite in single else suite.PROGRAMS.get(options.suite, [('d8', 'd8')])[0]
        warm = (Tab if options.tab else Warm)(run, program, called)
        if options.tab:
            alone = Tab(run, program, called, alone=True)
            alone.elsewhere = warm.elsewhere

    def one(test, run=run):
        if test.skip:
            done = Done('SKIP', 0, test.skip)
        else:
            try:
                done = test.start(run, limit(test))
            except Exception as error:  # A harness that cannot read a program's output has found a failure, not one of its own.
                done = Done('FAIL', 0, 'the harness: %s: %s' % (type(error).__name__, error))
                broken.append((test.name, done.text))
        if stopping.is_set():
            return
        with lock:
            results[test.name, test.variant] = done
            if live:
                live.write('%s  %s  %s  %s  %d  %s\n' % (options.suite, test.name, test.variant, done.result, done.ms, '' if done.result in ('PASS', 'SKIP') else cause(done.result, done.text)))
                live.flush()
            # Written as it ends, for who reads while the rest still runs.
            if done.result not in ('PASS', 'SKIP'):
                with open(fail_file(test), 'w') as f:
                    f.write(last_lines(done.text) + '\n')
            if done.ms > 30000:
                print('%s %s took %d s: %s' % (test.name, test.variant, done.ms / 1000, done.result), file=sys.stderr)
            if len(results) % 500 == 0 and sys.stderr.isatty():
                print('%d of %d' % (len(results), len(tests)), file=sys.stderr)

    def in_parallel(todo, jobs):
        queue = collections.deque(todo)

        def work():
            while not stopping.is_set():
                try:
                    test = queue.popleft()
                except IndexError:
                    return
                one(test, warm or run)
        threads = [threading.Thread(target=work, daemon=True) for _ in range(jobs)]
        for t in threads:
            t.start()
        for t in threads:
            while t.is_alive():
                t.join(0.5)

    def stop(*_):
        stopping.set()
        run.stop()
        sys.exit(130)
    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    # The slowest first, so that the end of a share is not one test alone.
    tests.sort(key=lambda t: (1 if options.quick_first else -1) * (recorded.get((t.name, t.variant)) or ('', 0))[1])
    in_parallel([t for t in tests if not t.alone], options.jobs)
    in_parallel([t for t in tests if t.alone], 1)
    if warm:
        run.stop()  # Its processes outlive the threads that started them, a gigabyte each.
        warm.tidy()

    limits = {} if options.engine == 'native' else read_limits(options.suite)

    def is_red(test):
        result = results[test.name, test.variant].result
        known = native_answer(recorded, test)
        if options.record:
            return result not in ('PASS', 'SKIP')
        return result != 'PASS' and (known[0] == 'PASS' if known else result != 'SKIP') and result != (known or ('', 0))[0] and test.name not in limits

    lacking = {t.name: next((why for p, why in read_sandbox(options.suite) if fnmatch.fnmatchcase(t.name, p)), None) for t in tests}
    elsewhere = [] if options.record else [t for t in tests if lacking[t.name] and is_red(t)]
    red = [t for t in tests if is_red(t) and t not in elsewhere]
    print('%d s: %d of %d are red; now each alone' % (time.monotonic() - begun, len(red), len(tests)), file=sys.stderr)
    steadied = []
    if options.again and len(red) <= (options.again_most if not options.record else 10 ** 9):
        for test in red:
            if results[test.name, test.variant].result == 'SKIP' or (options.record and results[test.name, test.variant].result in test.foreseen):
                continue
            # What did not end once costs its whole limit again: once more tells whether the load of the others was why.
            for _ in range(1 if results[test.name, test.variant].result == 'TIMEOUT' else options.again):
                first = results[test.name, test.variant]
                one(test, alone)
                if not is_red(test):
                    steadied.append((test, first))
                    # Its last words, which the run that passed would else take with it: a crash that comes once in thousands of starts is known by them alone.
                    with open(fail_file(test) + '.first', 'w') as f:
                        f.write(last_lines(first.text) + '\n')
                    break
        red = [t for t in red if is_red(t)]
    elif options.again:
        print('%d red tests: none was run again' % len(red))

    if options.tab:
        alone.tidy()

    def line(test):
        done = results[test.name, test.variant]
        return '%s  %s  %s  %s  %d' % (options.suite, test.name, test.variant, done.result, done.ms)

    for test in sorted(tests, key=lambda t: (t.name, t.variant)):
        done = results[test.name, test.variant]
        path = fail_file(test)
        if done.result in ('FAIL', 'CRASH', 'TIMEOUT') or (test in red):
            with open(path, 'w') as f:
                f.write(last_lines(done.text) + '\n')
        elif os.path.exists(path):
            os.unlink(path)
        if options.all:
            print(line(test))
        if log:
            log.write(line(test) + '\n')

    if options.record and broken:
        sys.exit('nothing recorded, %d tests did not start: %s: %s' % (len(broken), *broken[0]))
    if options.record:
        os.makedirs(os.path.join(HERE, 'native'), exist_ok=True)
        rows = read_record(options.suite)
        rows.update({k: (d.result, d.ms) for k, d in results.items()})
        write_record(options.suite, rows, suite.about(tree))

    groups = collections.defaultdict(list)
    for test in red:
        done = results[test.name, test.variant]
        groups[('' if done.result not in test.foreseen or not options.record else 'foreseen: ') + cause(done.result, done.text)].append(test)
    for why, members in sorted(groups.items(), key=lambda g: (-len(g[1]), g[0])):
        print('\n%d  %s' % (len(members), why))
        for test in members[:None if options.all else 12]:
            known, done = native_answer(recorded, test), results[test.name, test.variant]
            print('    %s%s' % (line(test), '  native: %s' % (known[0] if known else 'no answer') if not options.record else '  as its list says' if done.result in test.foreseen else ''))
        if len(members) > 12 and not options.all:
            print('    and %d more' % (len(members) - 12))
    for test in elsewhere:
        print('on another machine: %s  native: %s; here it lacks %s' % (line(test), (native_answer(recorded, test) or ['no answer'])[0], lacking[test.name]))
    for test, first in steadied:
        print('unsteady: %s %s was %s at first: %s (%s.first)' % (test.name, test.variant, first.result, cause('', first.text).strip(), os.path.relpath(fail_file(test), REPO)))
        # It passes alone, so what the first run said is said nowhere else: of a host that is gone, the engine's last words.
        if 'the process of the host itself is gone' in first.text:
            print('\n'.join('    ' + x[:300] for x in first.text.strip().splitlines()[-25:]))
    if options.record or options.all:
        for why, number in collections.Counter(d.text for d in results.values() if d.result == 'SKIP').most_common():
            print('skipped: %d  %s' % (number, why))
    if options.tab and warm.elsewhere:
        print('not in the tab but on the host in Node.js, which a page cannot stand for (another program, a terminal, an input): %d starts' % len(warm.elsewhere))
    count = collections.Counter(d.result for d in results.values())
    other = [] if options.record else [t for t in tests if t not in red and t not in elsewhere and native_answer(recorded, t) and native_answer(recorded, t)[0] != results[t.name, t.variant].result]
    excused = [t for t in tests if t.name in limits]
    if options.all:
        for test in other:
            print('other: %s  native: %s' % (line(test), native_answer(recorded, test)[0]))
    print('%s %d/%d %s: %d tests, %s; %s%s%s in %d s' % (
        options.suite, options.share, options.of, options.tab or options.engine, len(tests), ', '.join('%d %s' % (n, r) for r, n in count.most_common()),
        '%d failed natively, %d of them against their own list' % (len(red), sum(results[t.name, t.variant].result not in t.foreseen for t in red)) if options.record else '%d differ' % len(red),
        ', %d answer otherwise where native does not pass (--all names them)' % len(other) if other else '',
        ', %d in limits.tsv' % len(excused) if excused else '', time.monotonic() - begun))
    return 0 if options.record or not red else 1


def native_answer(recorded, test):
    # A variant that was not recorded is held to what the default one answers, and one of a build without debug checks to what a build with them does under the same flags.
    name, plus = (test.variant.split('+', 1) + [''])[:2]
    plus = plus and '+' + plus
    for variant in (name, 'debug_' + name, name.removeprefix('debug_'), 'default'):
        if (test.name, variant + plus) in recorded:
            return recorded[test.name, variant + plus]
    return None


if __name__ == '__main__':
    sys.exit(main())
