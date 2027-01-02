# Licences of this package

The code of this package (`index.js`, `lib/`, `runtime/`, `addons/`) is under the MIT licence, Copyright (c) 2026 Davide Martinico.

The files in `program/` are not under it. `program/node.wasm` as a whole is given out under the GNU Affero General Public
License, version 3 or later: `program/COPYING.AGPL-3.0`. Where its source is: `program/SOURCE.txt`. What it is made of, and the
licence of each part: `program/THIRD-PARTY-NOTICES`. `program/npm/` is npm, a program of its own under its own licences.

What an add-on is compiled with lies in `program/` too:

| File | Licence |
|---|---|
| `include/node/` | Each header keeps the one it had: Node.js's and libuv's MIT, V8's BSD 3-Clause, OpenSSL's Apache 2.0, zlib's its own. Their texts are in `THIRD-PARTY-NOTICES` |
| `include/node/v8config.h` | V8's BSD 3-Clause, but for some 20 lines that name Emscripten as a system and WebAssembly as a processor: they come with `patches/v8`, under the AGPL, version 3 or later |
| `symbols.txt` | A list of names, made from the program. This project claims no right in it |
| `runnable.mjs` | MIT: a part of orivon-shim, in one file |

An add-on that includes V8's headers (`v8.h`, `node.h`, `nan.h`) is compiled with those lines of `v8config.h`: whether that puts the add-on under the AGPL is not known. One that uses Node-API alone (`node_api.h`) does not include them.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.

## MIT

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation
files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy,
modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software
is furnished to do so, subject to the following condition: the above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.
