#!/usr/bin/env python3
# gen-ops.py <wasm-opcodes.h>: writes ops.mjs, every instruction of WebAssembly that this V8 knows: [name, code, signature, group].
import re, sys
text = open(sys.argv[1]).read().replace('\\\n', ' ')
out = []
for group, body in re.findall(r'#define FOREACH_(\w+)\(V\)((?:.|\n)*?)(?=\n#define|\n\n)', text):
    for name, code, sig, wat in re.findall(r'V\(\s*(\w+),\s*(0x[0-9a-f]+),\s*(\w+),\s*"([^"]+)"', body): out.append((wat, code, sig, group.lower().replace('_opcode', ''), name))
print('// Written by gen-ops.py from V8\'s src/wasm/wasm-opcodes.h: name, code, signature (result_parameters), group, V8\'s name.\nexport const OPS = [')
for wat, code, sig, group, name in out: print(f"  ['{wat}', {code}, '{sig}', '{group}', '{name}'],")
print('];')
