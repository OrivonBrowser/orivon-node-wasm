# orivon-node-wasm

A plugin of [`orivon-sdk`](https://www.npmjs.com/package/orivon-sdk) that makes an ordinary Node.js project an Orivon site.

```bash
npm create fastify@latest my-app     # or any project you have
cd my-app && npm install
npm install orivon-node-wasm orivon-sdk
npx orivon-sdk build                 # dist-orivon/ is the site
npx orivon-sdk preview               # serves it on this computer: open the address in Orivon
```

To start from nothing, `npx orivon-sdk init my-app --template node` writes a small server with its page.

| It needs | Version |
|---|---|
| `orivon-sdk` | 0.11.0 or later. One whose `orivon-shim` is older than 0.16.3 is refused by the build, which says so |
| [Orivon](https://github.com/OrivonBrowser/orivon-mvp/releases), for whoever opens the site | 0.2.2 or later |
| Node.js on your computer | 22.18 or later |

The Node.js in it is 27.0.0-alpha.0.5.0, an alpha of version 27 that calls itself v27.0.0. It was tried in depth on Linux on x64. In a tab two small servers answer on Windows and on a Mac with an Apple chip too, and outside a browser its own tests pass there and on ARM.

Nothing in the project is changed and nothing is written for it. In the visitor's tab it runs on Node.js itself, compiled to WebAssembly with V8 inside, with real sockets and files under the permissions the visitor grants. The page says
in one line what happens while the program starts, and shows the program's own page over the whole tab once one of its ports is listened on. The button "Console" shows what the program prints and takes a line for its input. Files are kept between visits. One tab runs the program, and another starts it when the first closes.

## What starts

The `start` script of `package.json`, as `npm start` runs it (`prestart` and `poststart` too), else the `main` file, else `server.js` or `index.js`, else `npm run dev`. `node .` and `node <folder>` start the `main` of that folder's `package.json`, else its `index.js`, as on your computer. To start something else write `"orivon": { "start": "npm run dev" }` in
`package.json`: any command line. A script that is one command of `node_modules/.bin` (`next start`, `vite`), or one `node` command, with nothing before or after it, is started without npm, with the variables npm gives it: that saves a visitor about a second. A project installed on Windows gives the same commands: what npm writes there in place of links (`x`, `x.cmd`, `x.ps1`) is read, and does not ship. `/bin/sh` and the usual utilities, `npm` and `npx` are there for the program, so `exec`, `shell: true`, `npm run <script>`, `npx <tool>` and the commands of `node_modules/.bin` work as on Linux.

## What ships

The folder as it is, `node_modules` and what you built included: run the project's own `build` first where its start needs one. **Every visitor can read all of it.** Left out are:

- `.git`, `.next/cache`, `orivon-sdk` and this package, and machine code but the add-ons you compile for the site (below).
- What `orivon.ignore` names: a file read as `.npmignore` is (`*`, `**`, `?`, `[a-z]`), or a list at `orivon.ignore` in `package.json`.
- What is there for secrets: `.env*`, `.dev.vars`, `.aws/`, `.ssh/`, `.gnupg/`, `.kube/`, `.azure/`, `.docker/config.json`, `.pgpass` and the like. What the program needs of a `.env` file goes into the option `env` (below), **whose values every visitor can read too**: give it none that is a secret. A start
  that reads the file itself (`node --env-file=.env server.js`) ends at once in the tab, and the build says so: write one without it as `orivon.start`.
- A file of your own, whatever its name, of up to 256 KB that holds a private key (PEM of any kind, OpenSSH, PGP, PuTTY, the JSON of a service account), and npm's passwords. The build names each. `!certs/server.key` in `orivon.ignore` ships one all the same.
  **Other secrets it does not know**: a password in a file of settings, a token in your code. A package in `node_modules` ships with what it brings, a key for its tests among it, since everybody has that from npm: a package that is not public, name its secrets in `orivon.ignore`.
- Links to what is left out.

A package that has a WebAssembly build of its machine code (`esbuild`, `rollup`, `sharp`, and those built with napi-rs that publish one) gets it: the build fetches it
from npm at the version you have and leaves your `node_modules` alone.

A site holds no links. A `node_modules` that pnpm laid ships as npm lays it, each package once, as `pnpm install --node-linker=hoisted` does; code that names a path below `node_modules/.pnpm` finds nothing there. A package of the project's own workspace ships once, as the folder it is, and is linked into `node_modules` in the site's storage at the first visit. A site holds 512 MiB, of which Node.js and the page take about 60. The packages of a project over that ship without source maps, then without C sources, documents and type declarations, as far as it takes, and the build says so. Licences and notices stay, and so does the library of `typescript`, but
a start that compiles TypeScript (`nest start`, `tsc`) reads the declarations of the packages too, so start what your build wrote.

| Package | What ships in the place of its machine code, and by what rule |
|---|---|
| `rolldown` (Vite 8, Vitest), `sharp`, `@tailwindcss/oxide`, `unrs-resolver`, any other that names one | The package for `wasm32` among its `optionalDependencies`, or the name npm would give it (`<family>-wasm32-wasi`) where the package does not say it |
| `rollup`, `lightningcss` | `@rollup/wasm-node`, `lightningcss-wasm`: the same interface, published under another name |
| `esbuild` | `@esbuild/wasi-preview1`, as a program of its own |
| `next` | `@next/swc-wasm-nodejs`, where `next` looks for the one it would fetch. Turbopack has no WebAssembly build, so `next dev` and `next build` use webpack |
| `typescript` from version 7 | The last version 6, which is JavaScript: the build says so |

The `package-lock.json` that ships says what ships in those places, and `package.json` the version of TypeScript, so that `npm install` in the tab leaves them alone. Yours stay as they are.

`next` calls `request.headers.hasOwnProperty`, which Node.js 27 took away: a project that has `next` gets it back, by a file loaded before the program. So does `buffer.SlowBuffer`, gone since Node.js 25, for `jwa` before 1.4.2, which older versions of `jsonwebtoken` bring.

The project's own files are put into the site's storage at the first visit, where the program may write them. They have the rights they have here, but the write bit of others: 0664 becomes 0644. A new build of the site replaces those nobody changed, and names the others in the console. Beside them lie `.orivon-node.json`, which says what a build put there, and `.orivon-node.code`: the compiled code of the modules the program loads, which lets the next visit begin sooner. It is made again when it is removed, torn or of another build.

## Native add-ons

What happens to a package with C, C++ or Rust in it:

1. One that publishes a WebAssembly build is given that (the table above). Any other ships once you compile it for this Node.js, on your computer, with the
   orivon-wasix kit **0.1.1** on `PATH`, its `orivon-setup` run once ([Linux](https://github.com/OrivonBrowser/orivon-shim/releases/download/v0.12.1/orivon-wasix-0.1.1-linux-x64.tar.xz) on x64, [Mac with Apple's processor](https://github.com/OrivonBrowser/orivon-shim/releases/download/v0.12.1/orivon-wasix-0.1.1-darwin-arm64.tar.xz), [Mac with Intel's](https://github.com/OrivonBrowser/orivon-shim/releases/download/v0.12.1/orivon-wasix-0.1.1-darwin-x64.tar.xz)), Python and `make`: `npx orivon-node-wasm rebuild`, every package that brings its source, or the ones you name. 0.4.3, the kit of `orivon-sdk` 0.11.0, will do as well. `rebuild` warns where another is first on `PATH`: C++ made with that one may end the program as it is loaded.
2. The package is built by its own install script and its own build files, which are told that the system is Linux and the processor `wasm32`. What would fetch machine code (`prebuild-install`) finds none, and what looks for one finds what was built.
3. `node_modules` stays as it was, for the Node.js of your computer. What is made lies in `node_modules/.orivon-addons`, and the next build of the site ships it in the place where the package looks.
4. Node-API, V8, libuv, OpenSSL, zlib and the C library are the program's, as on Linux; C++'s library is each add-on's own.
5. A library of the system that it needs (cairo, libzmq) is one you compile with the kit too: name the folder it is installed in as `ORIVON_PREFIX`.
6. Some bring no source to npm. With a checkout of one: `npx orivon-node-wasm rebuild <package> --source <checkout>`, or in Rust with napi-rs `--rust <the folder of its Cargo.toml> [-- <argument of cargo>...]`.
7. Where one cannot be built, the line `<package>: not built: <why>` says what is missing, with the compiler's own lines below; `--verbose` shows all of it. The site is built without it, and requiring it fails as for a missing file.
8. What an add-on calls that this Node.js does not have (`shm_open`, `alarm`, `setitimer`, `fork`) is named as it is built, and ends the program where it is called.
9. An add-on has the rights of the program and no more. It starts programs with `posix_spawn` or `forkpty`, and holds no assembly of another processor: such a package needs its own switch to the plain C version.
10. Loading one takes a tenth of a second where it is small and about half a second at ten megabytes, once in each process and each worker.

`npm rebuild --arch=wasm32` with `CC="node <this package>/addons/cc.js"`, `CXX="node <this package>/addons/cc.js --c++"`, `AR=orivon-ar`, `GYP_DEFINES=OS=linux` and `npm_config_nodedir=<this package>/program` compiles in place.

## Permissions

The visitor is asked once, for all of it together. A server is asked three things: to accept connections on its port from this computer, to keep files in a private folder, and to show its page. The program's own connections to its own port need no permission, and
the page makes none: the host tells it when a port is listened on.

The plugin reads your code and your scripts for the ports it listens on and asks for those, and for the ports of this computer that it dials (`http://127.0.0.1:8545`), which another program may serve. Where it cannot know, it asks you in a warning, and you answer in `orivon.json`:

```json
{ "plugins": { "orivon-node-wasm": { "connect": "api.example.com:443" } } }
```

| Option | Meaning |
|---|---|
| `connect` | The servers the program connects to, `host:port` separated by commas, `*:*` for any, `none` for none |
| `port` | The port it listens on, or a list |
| `start` | The command line to start, in place of the one above |
| `args`, `env` | Arguments and variables added to the start. Every visitor can read them |
| `memory` | A size such as `2GiB`, where it needs more than 1 GiB |
| `storage` | The most room its files may take on the visitor's disk, such as `2GiB`: the browser holds the program to it, and a write past it ends in `ENOSPC`. Without it nothing limits them, and the browser's question says so |
| `udp` | The value of `net.udp` in the manifest, where it uses UDP |

## What a visitor sees when something is wrong

| What | What the page says, and offers |
|---|---|
| A permission was not given | Which one, what does not work without it, and which switch of the key in the address bar gives it |
| The port belongs to another program or site | "Port 3000 is in use", what to close, and "Start again" |
| No room for the files | That the disk or the room of the site is full, and "Start again" |
| The program ended | How, the end of what it printed, and "Start again" |
| The tab was ended by the system, mostly for want of memory | Nothing can be said then. The next visit says it |

The console has the words a developer needs: the port or the server that `orivon.json` does not name, the program's own errors, how it ended.

## What a visit moves

Orivon reads the whole site at the first visit, whatever of it is used, and then keeps it. A site for a "hello world" is 40 MB: 19.8 are Node.js itself, 13.4 its language data, 2.5 `npm`, 2 the page, 1.2 the shell and 1 the licences and what is small. All but the page and what is small lies in it as gzip copies, since many hosts
compress no file whose kind they do not know, and is unpacked as it arrives. After that a program reads what it opens: 5 of the 32 pieces of the language data at a start, and `npm` when it is run.

## A page of your own

Where `orivon.json` says what the site is made from (`"framework": "html"` with a page in `site/`, or the framework of a front end), the pages are yours and the plugin starts nothing by itself:

```js
import { showNode, spawnNode } from 'orivon-node'

const child = await spawnNode(['script.js', 'an argument'])   // child_process.spawn; without arguments, the project's start
child.stdout.on('data', (text) => { console.log(String(text)) })
child.on('listening', ({ address, port, outside }) => {})      // a server of the program is up; `outside` where the site may show it
child.on('refused', ({ syscall, address, port, code }) => {})   // EACCES: a permission is missing; EADDRINUSE: the port is another program's
showNode({ root: document.body, console: false })              // or the page described above
```

After the first `spawnNode`, `spawn`, `exec` and `fork` of the page's own `child_process` start `node`, `npm` and `npx` too.

## What cannot run, and what is seen then

| What | What is seen |
|---|---|
| A native add-on that you have not compiled for the site and that has no WebAssembly build | The build names it. The program fails as for a missing file, `MODULE_NOT_FOUND` |
| A program that is machine code (`oxlint`, a browser, a database server) | The build names a package that brings one. Starting it fails with the package's own message for a computer it has no build for |
| Changing a package that came with the site (`npm install` of another version of it) | `EACCES`: those are read where the site serves them. `npm install` of a package that is not there works |
| A server or a port the site was not granted | `connect EACCES`, `listen EACCES`, and the page's own words |
| A port that another program of the computer has, a site in another tab among them | The console says so, and the program's own `EADDRINUSE` |
| `yarn` and `pnpm` in a script | `not found`, unless the package is in `node_modules` |
| A browser that is not Orivon | The page that says what the site needs, and where to get Orivon |

`process.arch` is `wasm32`, `process.platform` is `linux`, and the program has at most 4 GiB of memory.

## Licences

This package's own JavaScript is under the MIT licence. `program/node.wasm` is not: it is Node.js built with a WebAssembly target of V8 that is under the GNU Affero General Public License, version 3 or later, and as a whole it is given out under
that licence. It is a program of its own that runs beside your files: your project keeps its own licence and yours stays yours to choose.

A site built with this package serves `node.wasm` to its visitors. The build puts beside it, in `orivon-plugins/orivon-node-wasm/`, `SOURCE.txt` (where the complete source is), `COPYING.AGPL-3.0` and `THIRD-PARTY-NOTICES`, and the page shows the link
"Source and licences". Leave all of it in place. A page of your own that shows its own link to `/orivon-plugins/orivon-node-wasm/SOURCE.txt` marks it with the attribute `data-orivon-source`, and the plugin adds none. A site that ships a `node.wasm` it has
changed owes the source of its change, and its `SOURCE.txt` has to say where that is.

## For who builds the program

The package's `program/` folder holds `node.wasm`, `icudt.dat`, `include/node/` and `symbols.txt` (Node's headers and the names its program gives an add-on), `runnable.mjs` (the host's rewriting of a library, done as an add-on is built), `npm/` (Node's own `deps/npm`), and the papers `SOURCE.txt`, `COPYING.AGPL-3.0` and `THIRD-PARTY-NOTICES`. `ORIVON_NODE_PROGRAM` names another folder.

```bash
node --test test/unit.test.js
ORIVON_SDK=<checkout> ORIVON_SHIM_ROOT=<checkout> node --test test/site.test.js      # a stand-in program, a headless Chrome
ORIVON_SDK=... ORIVON_SHIM_ROOT=... ORIVON_NODE_PROGRAM=<folder> node test/packages/run.mjs <work folder> [name...]
```

The last one makes the projects of [`test/packages/list.mjs`](test/packages/list.mjs), runs each with this computer's Node.js and in a tab, and compares.
