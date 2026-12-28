#!/bin/bash
# make.sh <work folder> [id...]: installs the programs of list.mjs in <work folder>/p as their own pages say, with Node 24 ($NW_ROOT/node24), and compiles the add-ons they need. Wants npm's registry and GitHub, scripts/env.sh
# sourced, and ORIVON_NODE_PROGRAM (a folder with node.wasm, include/node, symbols.txt and npm). No file of a program is changed.
set -u
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1/p"; P=$(cd "$1/p" && pwd); shift; G=https://github.com; unset NODE_OPTIONS ORIVON_BUILD
export PATH=$NW_ROOT/node24/bin:$PATH CI=1 npm_config_audit=false npm_config_fund=false npm_config_yes=true STRAPI_TELEMETRY_DISABLED=true ASTRO_TELEMETRY_DISABLED=1
own () { mkdir -p "$P/$1"; cd "$P/$1" || exit 1; npm init -y > /dev/null; shift; npm install "$@"; }           # own <id> <package>...
release () { mkdir -p "$P/$1"; curl -sSfL "$2" | tar xz -C "$P/$1" --strip-components="${3:-1}"; cd "$P/$1" || exit 1; } # release <id> <address> [folders to leave out]
addon () { node "$here/../../addons/cli.js" rebuild "$@"; }
one () { case $1 in
  node-red) own $1 node-red@5.0.12 ;; verdaccio) own $1 verdaccio@7.2.0 ;; json-server) own $1 json-server@1.0.0-beta.15 ;; http-server) own $1 http-server@14.1.1 ;; serve) own $1 serve@14.2.8 ;;
  pm2) own $1 pm2@7.1.4 ;; nodemon) own $1 nodemon@3.1.14 ;; hubot) own $1 hubot@14.1.2 ;; thelounge) own $1 thelounge@4.5.2 ;;
  bittorrent-tracker) own $1 bittorrent-tracker@11.2.3 ;; bittorrent-tracker-10) own $1 bittorrent-tracker@10.0.12 ;;
  hardhat) own $1 hardhat@2.30.0 ;; hardhat-js) own $1 hardhat@2.19.5 ;; ganache) own $1 ganache@7.9.2; addon leveldown @trufflesuite/bigint-buffer ;;
  ghost) mkdir -p "$P/ghost"; cd "$P/ghost" || exit 1; npm pack ghost@6.85.1 --silent; tar xzf ghost-*.tgz --strip-components=1; rm ghost-*.tgz; npx pnpm@12.30.1 install --prod; addon better-sqlite3 ;;
  strapi) cd "$P" || exit 1; npx create-strapi-app@5.68.0 strapi --quickstart --skip-cloud --no-run --js --use-npm --install --no-git-init --no-example --non-interactive; cd strapi && npm run build; addon better-sqlite3 ;;
  etherpad) release $1 $G/ether/etherpad-lite/archive/refs/tags/v2.5.0.tar.gz; npx pnpm@10 install; npx pnpm@10 run build:etherpad; npx pnpm@10 add -w pnpm@10 # Its start script asks for pnpm by name.
    [ -d "$P/../fast-kv" ] || git clone -q --depth 1 -b v1.3.1 $G/SamTV12345/fast-kv "$P/../fast-kv"; addon rusty-store-kv --rust "$P/../fast-kv" ;; # Without this add-on, in Rust, it ends at its start. Wants cargo in PATH.
  uptime-kuma) release $1 $G/louislam/uptime-kuma/archive/refs/tags/2.0.2.tar.gz; npm ci --omit=dev; curl -sSfL $G/louislam/uptime-kuma/releases/download/2.0.2/dist.tar.gz | tar xz; addon @louislam/sqlite3 ;;
  hedgedoc) release $1 $G/hedgedoc/hedgedoc/releases/download/1.10.3/hedgedoc-1.10.3.tar.gz; npx @yarnpkg/cli-dist@4 workspaces focus --production; addon sqlite3 ;;
  wikijs) release $1 $G/requarks/wiki/releases/download/v2.5.308/wiki-js.tar.gz 0; npm rebuild sqlite3; addon sqlite3 ;;
  astro) mkdir -p "$P/astro"; cd "$P/astro" || exit 1; printf '{"name":"site","type":"module","version":"0.0.1","scripts":{"dev":"astro dev","build":"astro build"}}' > package.json; npm install astro@7.5.3 ;; # "Manual setup" of its docs.
  sveltekit) cd "$P" || exit 1; npx sv@1.12.1 create sveltekit --template demo --types ts --no-add-ons --install npm; cp -a sveltekit sveltekit-build; cd sveltekit && npm run build ;;
esac; }
for id in "${@:-node-red}"; do ( one "$id" ) > "$P/$id.log" 2>&1; echo "$id rc $?, $(du -sm "$P/$id" | cut -f1) MB"; done
