# Making a release

A GitHub release publishes the npm package `orivon-node-wasm`. Set the version in `plugin/package.json`, pin the program in `packaging/program.json`, merge that to `main`, and publish a GitHub release for the tag `v<version>` on it. `release.yml` checks that the tag names the version and is on `main`, runs CI on it, and publishes the tarball that CI made, with provenance. Started by hand on a tag it does all but publish.

GitHub does not build the program: a release publishes the one that was tested. `program.json` pins it, and `program.mjs` fetches it, checks its hashes and lays it into `plugin/program/`, where npm packs it.

**No npm token is stored.** npm takes a package because GitHub vouches for the workflow (npm's trusted publishing): the settings of the package on npm name the repository `OrivonBrowser/orivon-node-wasm`, in that very case, and the file `release.yml`.

## Building and testing the program

From a fresh clone of the commit that holds the sources: the [README](../README.md), "Building it", then `node scripts/ship.mjs`. [tests/README.md](../tests/README.md) has the suites. Lay the result into `plugin/program/` as [plugin/README.md](../plugin/README.md) lists it, and write its papers:

```bash
node scripts/notices.mjs --out plugin/program --repository https://github.com/OrivonBrowser/orivon-node-wasm --commit $(git rev-parse HEAD)
node scripts/check-pack.mjs
```

## Pinning it

```bash
tar -czf orivon-node-wasm-program.tar.gz -C plugin/program .
sha256sum plugin/program/node.wasm
echo "sha512-$(openssl dgst -sha512 -binary orivon-node-wasm-program.tar.gz | base64 -w0)"
git rev-parse HEAD
```

Attach the archive to a GitHub release of its own, on that commit, tagged `program-<first 12 digits of node.wasm's sha256>` and marked as a pre-release (a tag that starts so publishes nothing), and write the four values into `program.json`. Beside it goes the archive that `tests/machines/pack.sh` makes of `d8`, whose address and SHA-256 are `v8` there: `machines.yml` asks it. The commit that pins it changes neither `deps.json` nor `patches/` nor `scripts/`, and is never squashed with the one before it: `SOURCE.txt` names that one.

## Before a release

1. The suites pass on the program that is packed.
2. `machines.yml`, which the pull request that pins the program starts, passes on ARM Linux, a Mac and Windows.
3. Read what changed in `THIRD-PARTY-NOTICES` since the last release.
4. The commit that `SOURCE.txt` names is public, and the compiler kit's sources too.
