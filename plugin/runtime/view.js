// What the page looks like around the project's own pages: a line that says what happens, a message where something is wrong,
// and the console. Plain on purpose, in the reader's own colours and type.

/** The line of a page that has only begun. site/index.html has the same rules in it, so that the first paint is this one. */
export const FIRST = `:root{color-scheme:light dark}
body{margin:0}
.on-start{position:fixed;inset:0;z-index:1;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:24px max(24px,50vw - 300px);overflow:auto;background:Canvas;color:CanvasText;font:16px/1.5 system-ui,sans-serif}
.on-start>*{margin:0;flex:none}
.on-line{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;animation:on-line .6s .2s both}
@keyframes on-line{from{opacity:0}}`

const STYLE = `${FIRST}
.on-start progress{width:100%;height:6px}
.on-start h1{font-size:20px;line-height:1.3}
.on-start pre{margin:8px 0 0;max-height:40vh;overflow:auto;padding:12px;border:1px solid GrayText;font:13px/1.45 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.on-do{display:flex;flex-wrap:wrap;gap:8px}
.on-do button,.on form button,.on-switch,.on-notice button{font:14px system-ui,sans-serif;min-height:32px;padding:4px 12px}
.on{position:fixed;inset:0;z-index:2;display:flex;flex-direction:column;background:Canvas;color:CanvasText;font:13px/1.45 ui-monospace,monospace}
.on pre{flex:1;margin:0;padding:12px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
.on form{display:flex;gap:6px;padding:8px 110px 28px 8px;border-top:1px solid GrayText}
.on input{flex:1;min-width:0;font:inherit;font-size:16px}
.on .err{color:light-dark(#b00020,#ff8a80)}
.on-page{position:fixed;inset:var(--on-notice,0) 0 0}
.on-page webview{position:absolute;inset:0;width:100%;height:100%;display:flex}
.on-switch{position:fixed;right:10px;bottom:10px;z-index:4}
.on-notice{position:fixed;inset:0 0 auto;z-index:3;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 12px;background:Canvas;color:CanvasText;border-bottom:1px solid GrayText;font:14px/1.4 system-ui,sans-serif}
.on-notice p{margin:0;flex:1 1 240px}
.on-start [hidden],.on[hidden],.on-start[hidden],.on-switch[hidden],.on-notice[hidden]{display:none}`

const element = (tag, properties = {}, ...inside) => {
  const made = Object.assign(document.createElement(tag), properties)
  made.append(...inside)
  return made
}

/** A start this short changes nothing in the line, which would only flicker. */
const QUIET_MS = 700
/** The line is not written more often. */
const EACH_MS = 150
const COLOURS = /\x1b\[[0-9;?]*[A-Za-z]/g
const LINES = 2000

/**
 * Builds it in `root`, over what site/index.html has there already. `page` is the element the project's own pages go in.
 * `typed(text)` and `again()` are told of what the visitor does.
 */
export function buildView (root, { hasConsole, typed, again }) {
  document.head.append(element('style', { textContent: STYLE }))
  document.querySelector('.on-start')?.remove()
  const line = element('p', { className: 'on-line', textContent: 'Starting' })
  line.setAttribute('role', 'status')
  const bar = element('progress', { hidden: true })
  bar.setAttribute('aria-label', 'Loading')
  const title = element('h1', { hidden: true })
  const text = element('p', { hidden: true })
  const lines = element('pre')
  const tail = element('details', { hidden: true }, element('summary', { textContent: 'The end of what it printed' }), lines)
  const doing = element('div', { className: 'on-do', hidden: true }, element('button', { type: 'button', textContent: 'Start again', onclick: again }))
  const start = element('main', { className: 'on-start' }, line, bar, title, text, doing, tail)

  const output = element('pre')
  output.setAttribute('role', 'log')
  const input = element('input', { placeholder: 'input for the program', autocomplete: 'off' })
  input.setAttribute('aria-label', 'Input for the program')
  const rerun = element('button', { type: 'button', textContent: 'Run again', hidden: true, onclick: again })
  const form = element('form', {}, input, rerun)
  const panel = element('div', { className: 'on', hidden: true }, output, form)
  const page = element('div', { className: 'on-page', inert: true })
  const toggle = element('button', { className: 'on-switch', type: 'button', textContent: 'Console', hidden: !hasConsole })
  const said = element('p')
  const notice = element('div', { className: 'on-notice', hidden: true }, said, element('button', { type: 'button', textContent: 'Close', onclick: () => { notice.hidden = true } }))
  notice.setAttribute('role', 'status')
  root.append(panel, start, page, notice, toggle)
  // The project's page begins below the message, which would lie over its menu.
  new ResizeObserver(() => { page.style.setProperty('--on-notice', `${notice.offsetHeight}px`) }).observe(notice, { box: 'border-box' })

  const from = performance.now()
  let shown = 'start'
  let open = false
  const layout = () => {
    start.hidden = open || shown !== 'start'
    // It lies under the rest, where a page that is loading shows nobody its white.
    page.inert = open || shown !== 'page'
    panel.hidden = !open
    toggle.textContent = open ? (shown === 'page' ? 'Page' : 'Back') : 'Console'
  }
  form.addEventListener('submit', (event) => { event.preventDefault(); typed(`${input.value}\n`); input.value = '' })
  toggle.addEventListener('click', () => { open = !open; layout(); if (open) { output.scrollTop = output.scrollHeight; input.focus() } })

  let waiting
  let timer
  const write = () => {
    timer = undefined
    if (waiting === undefined) return
    line.textContent = waiting.text
    bar.hidden = waiting.part === undefined
    if (waiting.part !== undefined) bar.value = waiting.part
    waiting = undefined
  }
  /** What happens now, in one line; `part` of 1 where it is known how much is done. */
  const happens = (text, part) => {
    waiting = { text, part }
    timer ??= setTimeout(write, Math.max(EACH_MS, QUIET_MS - (performance.now() - from)))
  }
  const problem = (message) => {
    const on = message !== undefined
    line.hidden = on
    bar.hidden = true
    title.hidden = text.hidden = !on
    doing.hidden = !on || message.again === false
    tail.hidden = !on || !message.last
    if (!on) return
    clearTimeout(timer)
    waiting = timer = undefined
    title.textContent = message.title
    text.textContent = message.text
    lines.textContent = message.last ?? ''
    // Only where the message itself does not say what happened.
    tail.open = message.look === true
    lines.scrollTop = lines.scrollHeight
  }
  return {
    page,
    output,
    happens,
    /** The message in the line's place: `{ title, text, last?, look?, again? }`, `look` where the `last` lines are the reason, `again` false for no button. */
    problem: (message) => { shown = 'start'; layout(); problem(message) },
    /** A message over the project's page, which goes on. */
    notice: (message) => {
      said.textContent = `${message.title}. ${message.text}`
      notice.hidden = false
    },
    /** `start`, or `page` for the project's own pages. */
    show: (what) => { shown = what; layout() },
    /** `alone` where there is nothing behind it to go back to. */
    console: (is, alone = false) => { open = is && hasConsole; toggle.hidden = !hasConsole || (open && alone); layout() },
    ended: (is) => { rerun.hidden = !is },
    clear: () => { output.textContent = ''; notice.hidden = true; problem(undefined) },
    say: (words, kind = 'out') => {
      const near = output.scrollHeight - output.scrollTop - output.clientHeight < 40
      output.append(element('span', { textContent: words.replace(COLOURS, ''), className: kind }))
      while (output.childNodes.length > LINES) output.firstChild.remove()
      if (near) output.scrollTop = output.scrollHeight
    },
    /** The last lines with words in them. */
    last: (count) => output.textContent.trimEnd().split('\n').filter((one) => one.trim() !== '').slice(-count).join('\n')
  }
}
