# CMake as the kit sets it for this system, with the compiler of add-ons (cc.js) in the place of the kit's own.
find_program(_orivon_cc orivon-cc REQUIRED)
get_filename_component(_orivon_bin "${_orivon_cc}" REALPATH)
get_filename_component(_orivon_bin "${_orivon_bin}" DIRECTORY)
set(ORIVON_BUILD pic)
include("${_orivon_bin}/../share/orivon.cmake")
set(CMAKE_C_COMPILER "$ENV{ORIVON_ADDON_CC}")
set(CMAKE_CXX_COMPILER "$ENV{ORIVON_ADDON_CXX}")
# What the package brings itself is looked for too: the CMake modules in its node_modules.
list(APPEND CMAKE_FIND_ROOT_PATH "$ENV{ORIVON_ADDON_PACKAGE}")
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
# There is no run path in a WebAssembly file to change at an install.
set(CMAKE_BUILD_WITH_INSTALL_RPATH ON)
# The kit has no clang-scan-deps, which CMake runs over C++20 to look for modules.
set(CMAKE_CXX_SCAN_FOR_MODULES OFF)
# find_package(OpenSSL): Node.js brings its headers and has it inside.
set(OPENSSL_INCLUDE_DIR "$ENV{ORIVON_ADDON_OPENSSL}" CACHE PATH "")
set(OPENSSL_CRYPTO_LIBRARY "$ENV{ORIVON_ADDON_EMPTY}" CACHE FILEPATH "")
set(OPENSSL_SSL_LIBRARY "$ENV{ORIVON_ADDON_EMPTY}" CACHE FILEPATH "")
