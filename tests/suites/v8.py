"""V8's own suites, through its own runner (deps/v8/tools/testrunner): its test lists, its .status files, its flags for each
variant and its reading of an output. Only what starts the programs is ours, and the answer kept is the plain one: a test
that a .status file expects to fail counts as FAIL when it does, so that the two builds are compared and not their lists."""
import collections
import glob
import json
import os
import re
import subprocess
import sys

from run import OUT, Done, Test

PROGRAMS = {'cctest': [('cctest', 'v8_cctest')], 'unittests': [('v8_unittests', 'v8_unittests')], 'inspector': [('inspector-test', 'inspector-test')]}
# V8 has lost --always-turbofan. This is to Turbofan what its stress_maglev is to Maglev: each function is compiled by it after a few calls, with no Maglev before.
# V8's `turbolev` says only which front end its optimizer has, and leaves the counts as they are: a short test never gets there. always_turbolev does.
SOON = ['--no-maglev', '--invocation-count-for-turbofan=4', '--minimum-invocations-after-ic-update=2', '--no-lazy-feedback-allocation']
OWN_VARIANTS = {'always_turbofan': SOON, 'always_turbolev': ['--turbolev', *SOON],
                # Every module of WebAssembly goes to the engine nearly as it came, and in parts too.
                'wasm_direct': ['--wasm-direct-eager'], 'wasm_directcut': ['--wasm-direct-eager', '--wasm-code-max-whole-joins=9', '--wasm-code-part-joins=3']}
SEED = 1


def about(tree):
    return 'V8 of ' + os.path.basename(tree)


def tests(options, tree, engine, share, environment):
    root = os.path.join(tree, 'deps', 'v8')
    sys.path.insert(0, os.path.join(root, 'tools'))
    from testrunner import standard_runner
    from testrunner.local import testsuite, variants
    from testrunner.local import statusfile
    from testrunner.objects.output import Output
    from pathlib import Path

    # The folder V8's runner knows as the build's: its configuration and its programs, by the names it asks for.
    build = os.path.join(OUT, 'v8-' + options.engine)
    os.makedirs(build, exist_ok=True)
    config = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), '..', 'v8-build-config.py'), tree], check=True, stdout=subprocess.PIPE, text=True).stdout
    with open(os.path.join(build, 'v8_build_config.json.%d' % os.getpid()), 'w') as f:
        f.write(config)
    os.replace(f.name, os.path.join(build, 'v8_build_config.json'))
    for name, program in PROGRAMS.get(options.suite, [('d8', 'd8')]):
        link, to = os.path.join(build, name), engine(program)
        # Runs side by side share the folder: the link is never away, not even for a moment.
        if not os.path.islink(link) or os.readlink(link) != to:
            os.symlink(to, '%s.%d' % (link, os.getpid()))
            os.replace('%s.%d' % (link, os.getpid()), link)
    prepare(options.suite, root, tree)

    for name, flags in OWN_VARIANTS.items():
        variants.ALL_VARIANT_FLAGS[name] = flags
        variants.INCOMPATIBLE_FLAGS_PER_VARIANT[name] = ['--jitless', '--no-turbofan', '--maglev', '--stress-maglev', '--maglev-future', '--lazy-feedback-allocation', '--jit-fuzzing', '--fuzzing',
                                                         '--invocation-count-for-turbofan=*', '--minimum-invocations-after-ic-update=*']
        variants.ALL_VARIANTS.append(name)
        statusfile.VARIABLES.setdefault(name, name)
    wanted = options.variants.split(',')
    # V8's --gc-stress is an option of a whole run, which its lists ask about, and not a variant: here it has a name in the record as those have. The flag --gc-interval says nothing and does
    # nothing in a build without V8_ENABLE_ALLOCATION_TIMEOUT: such a run would be the plain one under a better name.
    built = json.loads(config)
    gc_stress = 'gc_stress' in wanted
    if gc_stress:
        if len(wanted) > 1:
            sys.exit('gc_stress is a run of its own')
        if not told(tree, 'V8_ENABLE_ALLOCATION_TIMEOUT'):
            sys.exit('%s is built without V8\'s test features, so --gc-interval does nothing in it: configure with -Dv8_enable_test_features=1' % tree)
        wanted = ['default']
    # What a build with debug checks answers is another thing than what the other says: some tests are for it alone, and it checks more.
    checked = 'debug_' if built['DEBUG_defined'] else ''
    for name in wanted:
        if name not in variants.ALL_VARIANTS:
            sys.exit('V8 has no variant %s' % name)
    found = []

    class Collect(standard_runner.StandardTestRunner):
        name = 'judge'  # What a test it makes is named after.

        def _load_testsuite_generators(self, ctx, names):
            config, values = self._create_test_config(), self._get_statusfile_variables(ctx)
            suites = []
            for name in names:
                suite = testsuite.TestSuite.Load(ctx, self.options.test_root / name, config)
                suite.statusfile = statusfile.StatusFile(suite.status_file(), values) if os.path.exists(suite.status_file()) else NoStatus()
                suites.append(suite)
            return suites

        def _do_execute(self, suites, args, ctx):
            for suite in suites:
                loader = suite._test_loader
                files = {}
                for file in loader._list_test_filenames():
                    file = Path(file)
                    if not loader._should_filter_by_name(file):
                        files[loader._filename_to_testname(file).as_posix()] = file
                generator = suite.get_variants_gen(wanted)
                for name in share(files):
                    case = loader._create_test(loader._filename_to_testname(files[name]), suite)
                    if loader._should_filter_by_test(case):
                        continue
                    seen = {}
                    for variant, flags, suffix in generator.gen(case):
                        label = variant + ''.join('+' + w for w in ('strict', 'reverse') if w in str(suffix))
                        if gc_stress:
                            label = 'gc_stress' + label[len('default'):]
                        label = checked + label
                        seen[label] = seen.get(label, 0) + 1
                        if seen[label] > 1:
                            label += '#%d' % seen[label]
                        test = case.create_subtest(self, '%s-%s' % (variant, suffix), variant=variant, flags=flags)
                        found.append(Test(name, label, starter(test, ctx), 'left out by %s.status' % suite.name if test.do_skip else None, test.is_heavy, test.expected_outcomes))
            return 0

    class NoStatus:
        variables = collections.defaultdict(bool)

        def get_outcomes(self, name, variant=None):
            return []

    def starter(test, ctx):
        def start(run, limit):
            command = test.get_command(ctx)
            env = environment(command.env)
            code, timed_out, out, err, ms = run(command._to_args_list(), env, root, limit)
            output = Output(code, timed_out, out, err)
            result = test.output_proc.get_outcome(output)
            # What the program is ended by counts, and V8's runner takes an abort for an ordinary failure.
            message = ''
            if result != 'PASS':
                details = test.output_proc._get_error_details(output) if result == 'FAIL' and code == 0 else None
                message = '%s\n%s\n%s\nCommand: %s\nexit %d%s' % (out[-20000:], err[-20000:], details or '', command, code, ', stopped after %d s' % (ms / 1000) if timed_out else '')
            return Done(result, ms, message)
        return start

    arguments = ['--outdir', build, '--variants', 'default', '--random-seed', str(SEED), '--progress', 'none', '--quiet', '-j', '1']
    if options.run_skipped:
        arguments += ['--run-skipped']
    if gc_stress:
        arguments += ['--gc-stress']
    if options.flags:
        arguments += ['--extra-flags', ' '.join(options.flags)]
    # It leaves the working directory at V8's root and names every file from there, as the expected outputs do.
    code = Collect().execute(arguments + [options.suite])
    if code or not found and not options.only:
        sys.exit('V8\'s runner could not list %s (%s)' % (options.suite, code))
    return found


def told(tree, define):
    """Whether V8 was compiled with that definition."""
    files = glob.glob(os.path.join(tree, 'out', 'Release', 'obj', '**', 'v8_base_without_compiler.ninja'), recursive=True)
    return any(re.search(r'-D%s\b' % define, open(f).read()) for f in files)


def prepare(suite, root, tree):
    """What V8 fetches for these suites and node's tree does not hold."""
    folder = os.path.join(root, 'test', suite)
    if suite == 'test262' and not os.path.isdir(os.path.join(folder, 'data', 'test')):
        sys.exit('test262 is not there: tests/fetch.sh')
    if suite in ('wasm-js', 'wasm-spec-tests') and not os.path.isdir(os.path.join(folder, 'tests')):
        sys.exit('the tests of the specification are not there: tests/fetch.sh')
