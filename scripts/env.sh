# Source this: the folders and tools of a build. NW_ROOT holds all of it, build/ of this repository unless you set it. The build files name $NW_ROOT/run-tool, so do not move a configured tree. NW_SRC names another tree of sources beside it.
export NW_REPO=${NW_REPO:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}; export NW_ROOT=${NW_ROOT:-$NW_REPO/build} ORIVON_BUILD=eh
export KIT=$NW_ROOT/kit SRC=${NW_SRC:-$NW_ROOT/src} NW_HOST=${NW_HOST:-$NW_ROOT/host} JOBS=${JOBS:-3}
# Without a rustup of its own the build takes the cargo this machine has.
[ -d "$NW_ROOT/rustup/toolchains" ] || [ ! -d ~/.rustup/toolchains ] || export RUSTUP_HOME=${RUSTUP_HOME:-~/.rustup}
export RUSTUP_HOME=${RUSTUP_HOME:-$NW_ROOT/rustup} CARGO_HOME=${CARGO_HOME:-$NW_ROOT/cargo}
export PATH=$NW_ROOT/bin:$KIT/bin:$CARGO_HOME/bin:$PATH
# Rust writes the path of a source file into what it compiles: a program that is given out names no folder of this machine.
export RUSTFLAGS="--remap-path-prefix=$SRC=/node --remap-path-prefix=$CARGO_HOME=/cargo --remap-path-prefix=$KIT=/kit"
