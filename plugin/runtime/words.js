// What the page says to a visitor when something is not as it should be: what happened, what does not work now, and what to do.
// Each answers `{ title, text, look?, again? }`; `look` says that what the program printed last is the reason, `again` false
// that starting again would end the same way. Nothing here touches the page.

/** A refusal stands until the person takes it back, and only the browser's own key does that: a page that asked again would hear no. */
const switchOn = (row) => `To change that, press the key in the address bar, switch on "${row}", and press Confirm and then Reload.`

/** The permissions a site of this plugin may be missing, by the first words of the browser's own row for each. */
export const refused = {
  files: (name) => ({
    title: 'This site may not keep files',
    text: `${name} needs its files in a private folder of this browser, so it cannot start. ${switchOn('Store files')}`,
    again: false
  }),
  port: (name, port) => ({
    title: `This site may not accept connections on port ${port}`,
    text: `${name} serves its pages there, so there is nothing to show. ${switchOn('Accept connections')}`,
    again: false
  }),
  show: (name, port) => ({
    title: `This site may not show the pages of ${name}`,
    text: `${name} is running at http://127.0.0.1:${port}, and this page may not show it. ${switchOn('Show pages')}`,
    again: false
  }),
  server: (name, server, declared) => ({
    title: `${name} could not reach ${server}`,
    text: `This site ${declared ? 'may not connect to it' : 'does not ask for that permission'}, so what needs it does not work.${declared ? ` ${switchOn('Connect to')}` : ''}`
  })
}

export const portTaken = (name, port) => ({
  title: `Port ${port} is in use`,
  text: `${name} needs it, and another program on this computer has it: often the same project in another tab, another site, or a server you started yourself. Close that one, then start again.`
})

export const noRoom = (name) => ({
  title: 'There is no room left for the files of this site',
  text: `The disk of this computer is full, or ${name} has used all the room it may take. Make room on the disk or delete files in ${name}, then start again. What was saved before is still there.`
})

export const diedLastTime = (name) => ({
  title: 'This page stopped without a word last time',
  text: `Mostly that means that ${name} needed more memory than this computer could give one tab. If it happens again, close other tabs and programs first.`
})

const NO_ROOM = /\bENOSPC\b|no space left on device/i
const NO_MEMORY = /JavaScript heap out of memory|Reached heap limit|ERR_MEMORY_ALLOCATION_FAILED|Fatal process out of memory/

/** Whether an error of the page's own says that the disk or the site's room is full, or that a permission is missing. */
export const saysNoRoom = (error) => NO_ROOM.test(`${error?.code} ${error?.message}`)
export const saysRefused = (error) => ['EACCES', 'EPERM', 'denied', 'revoked'].includes(error?.code) || error?.orivonCode === 'denied'

/** How a program ended. `news` is what the host said of its network, `last` the end of what it printed. */
export function ended ({ name, ports, code, signal, news, last }) {
  const mine = news.filter(({ syscall, port }) => syscall === 'listen' && ports.includes(port))
  const taken = mine.find((one) => one.code === 'EADDRINUSE')
  if (taken !== undefined && code !== 0) return portTaken(name, taken.port)
  const denied = mine.find((one) => one.code === 'EACCES')
  if (denied !== undefined && code !== 0) return refused.port(name, denied.port)
  if (code === 0) return { title: `${name} has ended`, text: 'It did what it had to, or was told to stop.' }
  if (NO_ROOM.test(last)) return noRoom(name)
  if (NO_MEMORY.test(last)) return { title: `${name} ran out of memory`, text: `It asked for more than it may have. Start it again; if that happens each time, what you do there is too large for ${name} in this browser.` }
  const how = signal === null ? `with code ${code}` : `by ${signal}`
  return { title: `${name} stopped because of an error`, text: `It ended ${how}.`, look: true }
}

const inRange = (ports, port) => ports === '*' || ports.split(',').some((one) => {
  const [from, to = from] = one.split('-').map(Number)
  return port === undefined || (port >= from && port <= to)
})

/** Whether one of a manifest's `host:ports` patterns names the server. */
export const declares = (patterns, host, port) => patterns.some((pattern) => {
  const at = pattern.lastIndexOf(':')
  const named = pattern.slice(0, at)
  return (named === '*' || named === host || (named.startsWith('*.') && host.endsWith(named.slice(1)))) && inRange(pattern.slice(at + 1), port)
})

const MB = 1e6
/** `23 of 71 MB`. */
export const amount = (loaded, total) => `${Math.floor(Math.min(loaded, total) / MB)} of ${Math.ceil(total / MB)} MB`
