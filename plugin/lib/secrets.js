// Which of the project's own files nobody but the developer is to read: a site is public. What a package brings is asked nothing, since npm gives it to everybody.
import { readFileSync } from 'node:fs'

/** Files and folders that are there for secrets alone, `.env*` besides: left out by their name. */
const KEPT_FOR = /(?:^|\/)(?:\.aws|\.ssh|\.gnupg|\.kube|\.azure|\.dev\.vars(?:\.[^/]+)?|\.docker\/config\.json|\.pgpass|\.my\.cnf|\.s3cfg|\.boto)$/i
/** Files that by their name may hold a secret: they ship, and are named. */
export const MAY_HOLD = /(?:^|\/)(?:id_rsa|id_ed25519|id_ecdsa|id_dsa|\.npmrc|\.yarnrc\.yml|\.pypirc|\.htpasswd|(?:service[-_]?account|credentials)[^/]*\.json|[^/]*\.(?:env|pem|key|p8|p12|pfx|jks|keystore))$/i
/** Files that are one whatever is in them. */
const WHOLE = /(?:^|\/)(?:\.netrc|_netrc|\.git-credentials|[^/]+\.(?:p12|pfx|jks|keystore))$/i
/** The first line of a private key: PEM of every kind, OpenSSH's, PGP's, SSH2's and PuTTY's. */
const HEAD = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----|---- BEGIN SSH2 (?:ENCRYPTED )?PRIVATE KEY ----|^PuTTY-User-Key-File-\d/
/** That line with a key after it, in a file or in a string of a program. */
const KEY = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----(?:\\[nr]|[\s"'`+,\\])*(?:[A-Za-z-]+: [^\n\\]*(?:\\[nr]|\n)(?:\\[nr]|\s)*)*[A-Za-z0-9+/=]{40}/
/** The same in JSON, where an interface's words may hold the first line alone. */
const KEY_IN_JSON = /PRIVATE KEY(?: BLOCK)?-----(?:\\[nr])+[A-Za-z0-9]/
/** Programs and pages speak of keys: many have the first line of one in them, to take it off, to put it on or to show it. */
const SPEAKS = /\.(?:[cm]?[jt]sx?|map|wasm|html?|css|mdx?|markdown|vue|svelte|astro|rsc|ejs|hbs|pug|njk|sh|py|rb|php|go|rs|java|c|cc|cpp|h)$/i
/** The key of a service account (Google, Firebase), and no word of a translation that has this name. */
const IN_JSON = /"private_?key"\s*:\s*"[^"\s]{16,}/i
const PASSWORD = /^\s*(?:[^\s#;=]*:)?(?:_auth|_authToken|_password)\s*=\s*[^\s$]|^\s*npmAuth(?:Token|Ident)\s*:\s*["']?[^\s"'$]/m
/** Longer files are none of these. */
const MOST = 1 << 18

/** What a program does without such a file. */
export const BY_OPTION = 'Write the variables the program needs as `plugins["orivon-node-wasm"].env` in orivon.json: every visitor can read those values too, so give it none that is a secret'

export const keptForSecrets = (path) => KEPT_FOR.test(path)

/** Whether the file holds a private key, whatever its name, or a password of npm's or yarn's. */
export function holdsSecret (path, absolute, size) {
  if (WHOLE.test(path)) return true
  if (size > MOST) return false
  // Windows' own tools write two bytes for a letter.
  const text = readFileSync(absolute, 'latin1').replaceAll('\0', '').replace(/^(?:\xff\xfe|\xfe\xff|\xef\xbb\xbf)/, '')
  if (SPEAKS.test(path) || text.startsWith('#!')) return KEY.test(text)
  if (/^\s*[{[]/.test(text)) return KEY.test(text) || KEY_IN_JSON.test(text) || IN_JSON.test(text)
  return HEAD.test(text) || (/(?:^|\/)\.(?:npmrc|yarnrc\.yml|pypirc)$/.test(path) && PASSWORD.test(text))
}
