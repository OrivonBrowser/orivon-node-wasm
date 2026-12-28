#!/bin/bash
# run.sh <suite> <k> <of> [--record] [--engine native|wasm] [--jobs N] [--variants a,b] [--only <glob>] [-- <engine flags>]: runs share k (1 to of) of a suite and compares it with
# what the same Node.js built for Linux answered (tests/native/). README.md says more; `run.py --help` lists every option.
exec python3 -u "$(dirname "$0")/run.py" "$@"
