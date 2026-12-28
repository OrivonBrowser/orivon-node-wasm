"""Node's test/, all its folders, through its own runner (tools/test.py): its lists, its .status files, the flags and the
environment each file asks for. A test that says itself that it does not apply ("1..0 # Skipped: ...") is SKIP: one that
does so here and not on Linux is a difference."""
import hashlib
import importlib.util
import json
import os
import re
import sys
import threading

from run import Done, Test

SKIPPED = re.compile(r'^1\.\.0 # Skipped: (.*)$', re.M)
# They need no program: node's own cctest is the suite node-cctest.
NOT_TESTS = {'cctest', 'fixtures', 'common', 'testpy', 'tools', 'fuzzers', 'nop', 'overlapped-checker'}


def about(tree):
    return 'Node.js of ' + os.path.basename(tree)


def tests(options, tree, engine, share, environment):
    vm = engine('node')
    sys.path.insert(0, os.path.join(tree, 'tools'))
    spec = importlib.util.spec_from_file_location('test', os.path.join(tree, 'tools', 'test.py'))
    harness = importlib.util.module_from_spec(spec)
    sys.modules['test'] = harness
    spec.loader.exec_module(harness)
    os.chdir(tree)
    scratch = '/tmp/nw-test'
    here = threading.local()

    # Only what starts a program is ours: every test case of every folder comes through here.
    def execute(args, context, timeout=None, env=None, disable_core_files=False, stdin=None, max_virtual_memory=None):
        run, limit = getattr(here, 'run', None), getattr(here, 'limit', 120)
        full = environment()
        full['NODE_TEST_DIR'] = scratch
        full.update(env or {})
        full['NODE_SKIP_FLAG_CHECK'] = 'true'
        if max_virtual_memory is not None and options.engine == 'native':
            args = ['/usr/bin/prlimit', '--as=%d:%d' % (max_virtual_memory, max_virtual_memory + 1)] + list(args)
        code, timed_out, out, err, ms = (run or first)(args, full, tree, limit, stdin)
        here.ms = ms
        return harness.CommandOutput(code, timed_out, out, err)

    from run import Runner
    first = Runner(options.engine == 'wasm')
    harness.Execute = execute
    context = harness.Context(tree, False, vm, list(options.flags), False, 120, lambda command: command, True, True, 1, False)
    context.default_mode = 'release'
    context.use_error_reporter = True
    root = os.path.join(tree, 'test')
    repositories = [harness.TestRepository(os.path.join(root, name)) for name in sorted(harness.GetSuites(root)) if name not in NOT_TESTS]
    literal = harness.LiteralTestSuite(repositories, root)
    sections, defs = [], {}
    literal.GetTestStatus(context, sections, defs)
    probe = execute([vm, '-p', 'JSON.stringify([process.arch, process.features.inspector, process.versions.openssl !== undefined, '
                     'process.config.variables.node_use_ffi, process.config.variables.asan, process.config.variables.v8_enable_pointer_compression])'], context)
    if probe.exit_code:
        sys.exit('node does not start:\n%s%s' % (probe.stdout, probe.stderr))
    arch, inspector, crypto, ffi, asan, compressed = json.loads(probe.stdout.strip().splitlines()[-1])
    context.v8_enable_inspector, context.node_has_crypto, context.node_has_ffi = bool(inspector), bool(crypto), ffi in (True, 'true')
    env = {'mode': 'release', 'system': 'linux', 'arch': arch, 'type': 'simple', 'asan': 'on' if asan == 1 else 'off', 'pointer_compression': 'on' if compressed == 1 else 'off'}
    remember_wpt(repositories, tree, options, context)
    cases = literal.ListTests([], [], context, 'none', 'release')
    named = {}
    for case in cases:
        named.setdefault('/'.join(case.path), case)
    wanted = [named[name] for name in share(named)]
    classified, _ = harness.Configuration(sections, defs).ClassifyTests(wanted, env)
    found = []
    for number, case in enumerate(classified):
        case.serial_id, case.thread_id = number, number
        skip = 'left out by its .status file' if harness.SKIP in case.outcomes else None
        found.append(Test('/'.join(case.path), 'default', starter(case, here), skip, not case.parallel))
    return found


def starter(case, here):
    def start(run, limit):
        here.run, here.limit = run, limit
        output = case.Run()
        result = 'CRASH' if output.HasCrashed() else 'TIMEOUT' if output.HasTimedOut() else 'FAIL' if output.HasFailed() else 'PASS'
        said = output.output
        skipped = SKIPPED.search(said.stdout) if result == 'PASS' else None
        if skipped:
            return Done('SKIP', here.ms, 'says itself: ' + skipped.group(1))
        message = '' if result == 'PASS' else '%s\n%s\nCommand: %s\nexit %d' % (said.stdout[-20000:], said.stderr[-20000:], ' '.join(map(str, output.command)), said.exit_code)
        return Done(result, here.ms, message)
    return start


def remember_wpt(repositories, tree, options, context):
    """Which tests a web-platform wrapper holds is asked of the wrapper, 26 starts of node for each share: asked once."""
    config = next(r for r in repositories if r.GetName() == 'wpt').GetConfiguration(context)
    files = sorted(os.listdir(os.path.join(tree, 'test', 'wpt')))
    key = hashlib.sha256(json.dumps([[f, os.path.getsize(os.path.join(tree, 'test', 'wpt', f))] for f in files if f.startswith('test-')]).encode()).hexdigest()[:16]
    kept = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'native', 'wpt-groups.json')
    known = json.load(open(kept)) if os.path.exists(kept) else {}
    ask = config._Discover
    if known.get('key') != key:
        known = {'key': key, 'groups': {}}

    def discover(wrapper):
        name = wrapper.path[-1]
        if name in known['groups']:
            return known['groups'][name]
        known['groups'][name] = ask(wrapper)
        if options.engine == 'native' and not options.node:
            with open(kept, 'w') as f:
                json.dump(known, f)
        return known['groups'][name]
    config._Discover = discover
