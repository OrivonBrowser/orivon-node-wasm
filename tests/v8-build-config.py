#!/usr/bin/env python3
"""v8-build-config.py <node tree> [name=value]...: prints the v8_build_config.json that V8's test runner reads.

V8's own build writes it from BUILD.gn; node builds V8 with gyp. The names come from BUILD.gn (v8_dump_build_config), so a
switch V8 adds is seen here; the values from what this build's compiler is told (-D), else from its config.gypi, else from the
default in features.gypi. A switch that none has is one node never turns on: false. tools/testrunner stops on a name a status file asks for and this lacks."""
import ast
import glob
import json
import re
import sys

tree = sys.argv[1]
text = open(f'{tree}/deps/v8/BUILD.gn').read()
block = text[text.index('action("v8_dump_build_config")'):]
block = block[:block.index('LINT.ThenChange(bazel/defs.bzl)')]
wanted = re.findall(r'"(\w+)=(?:\\")?\$(\w+)', block)
values = {n: v for n, v in re.findall(r"'(\w+)%': ([\d]+),", open(f'{tree}/tools/v8_gypfiles/features.gypi').read())}
config = ast.literal_eval(open(f'{tree}/config.gypi').read())['variables']
values.update(config)
arch = str(config['v8_target_arch'] if 'v8_target_arch' in config else config['target_arch'])
if arch == 'wasm32':
    arch = 'wasm'
values.update({
    'arch': arch, 'current_cpu': arch, 'target_cpu': arch, 'v8_current_cpu': arch, 'v8_target_cpu': arch,
    'is_linux': 1, 'is_clang': config.get('clang', 0), 'js_shared_memory': 1,
    # A release build of the engine; `official_build` is Chromium's word.
    'v8_optimized_debug': 0, 'v8_dcheck_always_on': config.get('dcheck_always_on', 0),
    # The strings of a processor that is not this one.
    'mips_arch_variant_var': '',
})
# `is_wasm` selects V8's way to start a program made with Emscripten. Here the program is a file that starts by itself.
values['is_wasm'] = 0
out = {}
for name, source in wanted:
    v = values.get(source, 0)
    out[name] = v if isinstance(v, str) and not v.isdigit() and v not in ('true', 'false') else v in (1, '1', 'true', True)
# What the compiler is told is what the engine has, whatever file said it.
DEFINES = {
    'code_comments': 'V8_CODE_COMMENTS', 'debug_code': 'V8_ENABLE_DEBUG_CODE', 'DEBUG_defined': 'DEBUG', 'disassembler': 'ENABLE_DISASSEMBLER',
    'gdbjit': 'ENABLE_GDB_JIT_INTERFACE', 'has_jitless': 'V8_JITLESS', 'has_maglev': 'V8_ENABLE_MAGLEV', 'has_turbofan': 'V8_ENABLE_TURBOFAN',
    'has_wasm_interpreter': 'V8_ENABLE_DRUMBRAKE', 'has_webassembly': 'V8_ENABLE_WEBASSEMBLY', 'i18n': 'V8_INTL_SUPPORT', 'lite_mode': 'V8_LITE_MODE',
    'pointer_compression': 'V8_COMPRESS_POINTERS', 'runtime_call_stats': 'V8_RUNTIME_CALL_STATS', 'sandbox': 'V8_ENABLE_SANDBOX',
    'slow_dchecks': 'ENABLE_SLOW_DCHECKS', 'sparkplug_plus': 'V8_ENABLE_SPARKPLUG_PLUS', 'temporal': 'V8_TEMPORAL_SUPPORT', 'verify_heap': 'VERIFY_HEAP',
}
ninja = glob.glob(f'{tree}/out/Release/obj/**/v8_base_without_compiler.ninja', recursive=True)
if ninja:
    told = set(re.findall(r'-D(\w+)', open(ninja[0]).read()))
    out.update({name: define in told for name, define in DEFINES.items() if name in out})
for pair in sys.argv[2:]:
    name, v = pair.split('=')
    out[name] = {'true': True, 'false': False}.get(v, v)
out.setdefault('is_wasm', False)
print(json.dumps(out, indent=2, sort_keys=True))
