# How fast the program is

27 small programs, each run in a process of its own by our Node.js, by the same without its compilers, and by Node.js of the same commit built for this computer.

```bash
. scripts/env.sh
tests/speed/run.py --dir <folder with out/Release>                       # all, as a table
tests/speed/run.py --also before=<another folder> server parser          # two builds, or `--also x=,--no-maglev` for other flags
```

A program runs for three seconds first, since V8's compilers and the engine's below them are at work that long. The middle of nine runs follows, the fastest in brackets, and the first thirty runs together, which say how fast it gets fast. Run it on a quiet machine; the last column is the load.
`programs/server.js` and `programs/parser.js` are the ones most like a server. Every engine has to give the same answer, or the run fails.
