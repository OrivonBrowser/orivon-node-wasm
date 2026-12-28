// Why a package could not be compiled, in words for who runs the build, from what its own build said.

const NAME = "([^'\"\\s]+)"
const CAUSES = [
  [/orivon-cc is not on PATH/, () => 'the compiler is not there: put the `bin` folder of the orivon-wasix kit on PATH'],
  [/gyp ERR! find Python/, () => 'node-gyp needs Python 3, and found none'],
  [/not found: make|make: (command )?not found/, () => 'node-gyp needs `make`, and found none'],
  // orivon-pkg-config sees what was built for this system alone.
  [new RegExp(`Package ${NAME} was not found in the pkg-config search path|No package '([^']+)' found|Package '([^']+)', required by .* not found`), ([, a, b, c]) => `it needs the library ${a ?? b ?? c} of the system. Compile that one with the kit too (its GUIDE.md, "configure and make") and name the folder it is installed in as ORIVON_PREFIX`],
  [new RegExp(`cannot run test program while cross compiling|cannot run C compiled programs`), () => 'its configure script runs what it compiles, which this computer cannot: see "configure and make" in the kit\'s GUIDE.md for the answers it takes'],
  [/unrecognized instruction mnemonic|error: (unknown|invalid) (token|directive|instruction)|invalid (input|output) constraint .* in asm|invalid operand for instruction|\.(S|s|asm):\d+:\d+: error/, () => 'it holds assembly of another processor. Look among its options for the one that builds the plain C version'],
  [/#error[^\n]*(architecture|platform|processor|CPU|unsupported)[^\n]*/i, ([line]) => `its source knows no such processor or system: "${line.replace(/^#error\s*/, '').trim().slice(0, 160)}"`],
  [new RegExp(`fatal error: '([^']+)' file not found`), ([, name]) => `it needs the header ${name}, which is not of this package, of Node.js or of the C library: a library of the system, compiled with the kit into ORIVON_PREFIX, brings its own`],
  [/undefined symbol: _?_?v?fork\b|'v?fork'/, () => 'it calls fork(), which an add-on cannot here. It can start a program with posix_spawn'],
  [/(?:cannot open|unable to find library) (?:-l)?(\S+?)(?::|$)/m, ([, name]) => `it links the library ${name}, which is not there for this system: compile it with the kit and name the folder it is installed in as ORIVON_PREFIX`],
  [/no (?:type|member|template) named '([^']+)' in (?:namespace )?'(v8|node)\b/, ([, name, space]) => `it uses ${space}::${name}, which this version of Node.js has not: a newer version of the package may know it`],
  [/cargo is not installed|Rust compiler is not there/, ([line]) => `it is written in Rust: ${line}. \`orivon-setup rust\` fetches the kit's compiler, and rustup.rs has cargo`]
]

/** The cause in a sentence, or undefined where none of the known ones is it. The first that a build reports is what stopped it. */
export function whyNot (output) {
  let first
  for (const [pattern, say] of CAUSES) {
    const found = pattern.exec(output)
    if (found !== null && (first === undefined || found.index < first.at)) first = { at: found.index, text: say(found) }
  }
  return first?.text
}

/** The lines that say what went wrong: a compiler's errors, each with the line of source below, else the end. */
export function telling (output, most = 12) {
  const lines = output.split('\n').filter((line) => line.trim() !== '' && !/^(gyp (info|verb|ERR! (stack at|System|command|cwd|node|\$npm|not ok))|make(\[\d+\])?: (Entering|Leaving)|  (CC|CXX|AR|COPY|TOUCH|SOLINK_MODULE|ACTION)\()|^Error: Command failed with status/.test(line))
  const at = lines.findIndex((line) => /\berror\b(\[\w+\])?:/i.test(line))
  return (at === -1 ? lines.slice(-most) : lines.slice(at, at + most)).map((line) => (line.length > 300 ? `${line.slice(0, 300)}...` : line))
}
