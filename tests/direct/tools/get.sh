#!/bin/bash
# get.sh: the packages the programs beside it use, in /tmp/direct/bench, at the versions that were measured.
mkdir -p /tmp/direct/bench && cd /tmp/direct/bench && npm init -y > /dev/null && npm install --no-audit --no-fund @electric-sql/pglite@0.6.4 esbuild-wasm@0.28.2 lightningcss-wasm@1.33.0 sql.js@1.17.0
