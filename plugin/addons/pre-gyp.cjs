// `node-pre-gyp install` of a package's install script: what it brings with it says where its JavaScript will look for the add-on, and node-gyp builds it there.
'use strict'
const { spawnSync } = require('node:child_process')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
if (!process.argv.slice(2).some((arg) => /^(re)?(install|build)$/.test(arg))) process.exit(0)
const { binary, version } = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'))
const [major, minor, patch] = version.split('.')
const napi = Math.max(0, ...(binary.napi_versions ?? []).filter((one) => one <= Number(process.versions.napi)))
// The C library is what /usr/bin/ldd of a site says (lib/program.js), which detect-libc reads when the package runs.
const known = {
  name: binary.module_name, module_name: binary.module_name, configuration: 'Release', version, major, minor, patch, platform: process.platform, target_platform: process.platform, arch: process.arch,
  target_arch: process.arch, libc: 'musl', node_abi: `node-v${process.versions.modules}`, runtime: 'node', napi_version: process.versions.napi, napi_build_version: String(napi), node_napi_label: napi > 0 ? `napi-v${napi}` : `node-v${process.versions.modules}`
}
const at = join(process.cwd(), binary.module_path.replace(/\{(\w+)\}/g, (all, name) => known[name] ?? all))
const args = ['rebuild', `--module_name=${binary.module_name}`, `--module_path=${at}`, `--module=${join(at, `${binary.module_name}.node`)}`, `--napi_version=${known.napi_version}`, `--node_abi_napi=napi`, `--napi_build_version=${napi}`, `--node_napi_label=${known.node_napi_label}`]
process.exit(spawnSync('node-gyp', args, { stdio: 'inherit' }).status ?? 1)
