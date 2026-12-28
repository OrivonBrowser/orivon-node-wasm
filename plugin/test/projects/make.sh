#!/bin/bash
# make.sh <folder>: ordinary projects, each made as its own documentation says, with this computer's Node.js. Nothing in what a template writes is changed; web3, jest, vitest and ts500 are
# this repository's own small programs over published packages, and next gets a route and a page beside the template's.
set -u
here=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1"; cd "$1" || exit 1
export CI=1 npm_config_audit=false npm_config_fund=false npm_config_yes=true NEXT_TELEMETRY_DISABLED=1 NUXT_TELEMETRY_DISABLED=1; unset NODE_OPTIONS
own () { mkdir -p "$1"; cd "$1" || exit 1; npm init -y > /dev/null; shift; npm install "$@" > /dev/null 2>&1; } # own <name> <package>...
( npm create vite@9.4.2 vite-react -- --template react-ts --no-interactive && cd vite-react && npm install ) > vite-react.log 2>&1
( npm create vite@9.4.2 vite-svelte -- --template svelte-ts --no-interactive && cd vite-svelte && npm install ) > vite-svelte.log 2>&1
( npx create-next-app@16.5.3 next --ts --app --eslint --tailwind --no-src-dir --import-alias '@/*' --use-npm --disable-git --yes; cp -r "$here/files/next/app" next/; mkdir -p 'next/app/hello/[name]'; cp "$here/files/next/page.tsx" 'next/app/hello/[name]/' ) > next.log 2>&1
( npx @nestjs/cli@12.1.0 new nest --package-manager npm --skip-git --strict ) > nest.log 2>&1
( npm create fastify@5.0.0 fastify -- --lang=ts; cd fastify && npm install ) > fastify.log 2>&1
( npx nuxi@4.2.0 init nuxt --template minimal --packageManager npm --no-gitInit --no-modules ) > nuxt.log 2>&1
( git clone --depth 1 -b esm/step5 https://github.com/socketio/chat-example chat && cd chat && rm -rf .git && npm install ) > chat.log 2>&1
( own web3 ethers@6.18.0 viem@2.58.15 hardhat@2.19.5; cp "$here"/files/web3/* .; npm pkg set scripts.start='node index.js' )
( own jest jest@30.5.2; mkdir lib test; cp "$here/files/jest/shop.js" lib/; node "$here/files/tests.cjs" jest; npm pkg set scripts.test=jest )
( own vitest vitest@5.1.2; mkdir lib test; node "$here/files/tests.cjs" vitest; npm pkg set scripts.test='vitest run' type=module )
( own ts500 typescript@6 eslint@10 @eslint/js typescript-eslint prettier@3; cp "$here"/files/ts500/*.{mjs,json} .; node "$here/files/ts500/make.cjs"; npm pkg set type=module )
ls
