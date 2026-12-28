// One hidden page in the Electron that Orivon is built on, for serve.mjs: its Chromium and its V8 are the ones a visitor's tab has. Driven over the DevTools protocol like any Chromium.
const { app, BrowserWindow, crashReporter } = require('electron')
// As Orivon does (src/main/diagnostics/diagnostics-runner.ts). Without it Electron 44 leaves V8's trap handler out, and any WebAssembly access past the end of a memory, a RuntimeError elsewhere, ends the renderer.
crashReporter.start({ uploadToServer: false })
app.on('window-all-closed', () => {})
app.whenReady().then(() => { new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false } }).loadURL('about:blank') })
