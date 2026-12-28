"""Suites that are one program holding many tests: node's own cctest (googletest) and libuv's."""
import os
import re
import subprocess

from run import Done, Test


def about(tree):
    return os.path.basename(tree)


def tests(options, tree, engine, share, environment):
    if options.suite == 'uv':
        program, listing, one = engine('uv_run_tests_a'), ['--list'], lambda name: [name, name]
        cwd = os.path.join(tree, 'deps', 'uv')
    else:
        program, listing, one = engine('cctest'), ['--gtest_list_tests'], lambda name: ['--gtest_filter=' + name, '--gtest_print_time=0']
        cwd = tree
    env = environment()
    env['UV_RUN_AS_ROOT'] = '1'
    out = subprocess.run([program] + listing, env=env, cwd=cwd, stdout=subprocess.PIPE, text=True, check=True).stdout
    names, suite = [], ''
    for line in out.splitlines():
        word = line.split('#')[0].strip()
        if options.suite == 'uv':
            names.append(word.split('(helpers')[0].strip())
        elif not line.startswith(' ') and word.endswith('.'):
            suite = word
        elif line.startswith(' ') and word:
            names.append(suite + word)

    def starter(name):
        def start(run, limit):
            here = environment()
            code, timed_out, out, err, ms = run([program] + (one(name)[:1] if options.suite == 'uv' else one(name)) + options.flags, here, cwd, limit)
            result = 'TIMEOUT' if timed_out else 'CRASH' if code < 0 else 'PASS' if code == 0 or (code == 7 and options.suite == 'uv') else 'FAIL'
            skipped = re.search(r'# SKIP ?(.*)|\[  SKIPPED \]()', out + err)
            if result == 'PASS' and skipped:
                return Done('SKIP', ms, 'says itself: ' + (skipped.group(1) or ''))
            return Done(result, ms, '' if result == 'PASS' else '%s\n%s\nCommand: %s %s\nexit %d' % (out[-20000:], err[-20000:], program, name, code))
        return start
    return [Test(name, 'default', starter(name), None, options.suite == 'uv') for name in share(n for n in names if n)]
