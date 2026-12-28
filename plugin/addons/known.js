// What stands in the way of a package on this system and that its own files have no switch for. A rule names the file of a library that many packages
// carry a copy of, wherever it lies, or one package; the copy that is compiled is changed, never what lies in node_modules.

/** `{ file, from, to, package }`: in every file of the package whose path `file` matches, `from` becomes `to`; in any package but where one is named. */
const SOURCES = [
  // Abseil asks the kernel for memory itself, by a call whose arguments it knows for named processors and for those of 64 bits.
  { file: /(^|\/)absl\/base\/internal\/direct_mmap\.h$/, from: /^#ifdef __linux__$/m, to: '#if defined(__linux__) && !defined(__wasm__)' },
  { file: /(^|\/)absl\/debugging\/internal\/examine_stack\.cc$/, from: /^#error "Undefined Architecture\."$/m, to: '    (void)context;' },
  // LevelDB 1.20 has its own barriers for named processors, and <atomic> where it is told that there is one.
  { file: /(^|\/)port\/atomic_pointer\.h$/, from: /^#ifdef LEVELDB_ATOMIC_PRESENT$/m, to: '#define LEVELDB_ATOMIC_PRESENT 1\n$&' },
  // Of a processor it has no table for it says `unknown`, but for this line, whose name only a table declares.
  { package: 'cpu-features', file: /^src\/binding\.cc$/, from: /^using namespace cpu_features;$/m, to: '' },
  // Whether there is a libgif it asks this computer's own library folders, where the others are asked of pkg-config.
  { package: 'canvas', file: /^util\/has_lib\.js$/, from: /^(\s*)case 'gif':$/m, to: "$1case 'gif': return fs.existsSync(`${process.env.ORIVON_PREFIX}/lib/libgif.a`)" },
  // V8 wants the tag of an External said, since before this version of Node.js.
  { package: 'isolated-vm', file: /^src\/(isolate|module)\/\w+\.(cc|h)$/, from: /(External::New\([^;\n]*)\);$/gm, to: '$1, v8::kExternalPointerTypeTagDefault);' },
  { package: 'isolated-vm', file: /^src\/module\/\w+\.cc$/, from: /(As<External>\(\)->Value\()\)/g, to: '$1v8::kExternalPointerTypeTagDefault)' },
  // Node.js wants an isolate it was told of forgotten once it is disposed of, not before: V8 asks for its tasks as it ends one, and the program stops at what it does not find.
  { package: 'isolated-vm', file: /^src\/module\/isolate_handle\.cc$/, from: /^(\s*)(SnapshotCreator snapshot_creator\{isolate\};)$([^]*?)^\s*PlatformDelegate::UnregisterIsolate\(isolate\);$/m, to: '$1struct Forget { Isolate* isolate; ~Forget() { PlatformDelegate::UnregisterIsolate(isolate); } } forget{isolate};\n$1$2$3' },
  // Its name for a build with Emscripten, for a page without files or threads: here it is Linux, with inotify.
  { package: '@parcel/watcher', file: /^src\/.*\.(cc|hh|h)$/, from: /__wasm32__/g, to: '__EMSCRIPTEN__' },
  // Its crates take this processor for a page without files or threads, and give that half of their functions.
  { package: 'lightningcss', file: /^(napi|src)\/.*\.rs$/, from: /\btarget_arch = "wasm32"/g, to: 'target_os = "unknown"' },
  // There it also has the function that names what it exports, which link.js calls.
  { package: 'lightningcss', file: /^node\/src\/lib\.rs$/, from: /#\[cfg\(not\(target_arch = "wasm32"\)\)\]/g, to: '#[cfg(not(target_os = "unknown"))]' }
]

/** Whether there is a rule for that package alone. */
export const isKnown = (name) => SOURCES.some((rule) => rule.package === name)

/** Options of the compiler, by the name of the package. */
const OPTIONS = {
  // The names V8 had for a while beside the old ones, whose meaning those have now.
  'isolated-vm': ['-DHolderV2=Holder', '-DGetPrototypeV2=GetPrototype'],
  // Version 12, which Strapi 5 names; version 13 asks for neither.
  'better-sqlite3': ['-DHolderV2=Holder', '-DGetPrototypeV2=GetPrototype']
}

/** Variables of the build, by the name of the package. */
const VARIABLES = {
  // It would have vcpkg fetch and build libzmq, for the systems that one knows; this has it look for one that is installed, in ORIVON_PREFIX.
  zeromq: { npm_config_zmq_shared: 'true' }
}

export const variablesFor = (name) => (Object.hasOwn(VARIABLES, name) ? VARIABLES[name] : {})
export const optionsFor = (name) => (Object.hasOwn(OPTIONS, name) ? OPTIONS[name] : [])

/** The text of `path`, a file of the package `name`, as it is compiled, or undefined where no rule is for it. */
export function mended (name, path, read) {
  const rules = SOURCES.filter((rule) => (rule.package ?? name) === name && rule.file.test(path))
  if (rules.length === 0) return undefined
  const text = read()
  const changed = rules.reduce((said, { from, to }) => said.replace(from, to), text)
  return changed === text ? undefined : changed
}
