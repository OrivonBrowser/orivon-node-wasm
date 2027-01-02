#!/bin/bash
# engine-probe.sh [most MiB]: asks engine-probe.js of Orivon's tab (lab.sh start before) and of a page of Electron as ../tab-engine/serve.mjs opens it, and shows what differs.
here=$(cd "$(dirname "$0")" && pwd); . "$here/../../scripts/env.sh"; t=$(mktemp -d); M=${1:-0}
{ echo "const LIMIT = $M, MOST = LIMIT > 0;"; cat "$here/engine-probe.js"; } > $t/probe.js
"$here/lab.sh" do /eval @$t/probe.js | jq -S . > $t/orivon.json
cat > $t/main.cjs <<'J'
const { app, BrowserWindow, crashReporter } = require('electron'), http = require('http'), fs = require('fs')
crashReporter.start({ uploadToServer: false }) // as electron-main.cjs
app.whenReady().then(async () => {
  const s = http.createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }).end('<!doctype html>')); await new Promise((d) => s.listen(0, '127.0.0.1', d))
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } }); w.webContents.on('render-process-gone', (_, d) => { console.log(JSON.stringify(d)); app.exit(1) })
  await w.loadURL(`http://localhost:${s.address().port}/`); fs.writeFileSync(process.env.OUT, await w.webContents.executeJavaScript(`(async () => { ${fs.readFileSync(process.env.PROBE, 'utf8')} })()`)); app.exit(0) })
J
OUT=$t/bare.txt PROBE=$t/probe.js timeout -k 5 120 $CHROME $t/main.cjs --ozone-platform=headless --no-sandbox --user-data-dir=$t/profile > $t/log 2>&1; jq -S . $t/bare.txt > $t/bare.json || tail -5 $t/log
[ -z "${SHOW:-}" ] || cat $t/orivon.json; diff $t/orivon.json $t/bare.json && echo "the same in both"; rm -rf $t
