/* What an add-on in Rust finds under the name of emnapi, the Node-API that napi-rs brings for WebAssembly outside of Node.js. Node-API is Node's own here, and
 * these are the pieces that Rust's crates ask of a system besides. */
#include <errno.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <sys/random.h>

typedef int napi_status;
typedef void *napi_env;

/* The bytes of a buffer are those that JavaScript has, never a copy. */
napi_status emnapi_sync_memory(napi_env env, bool js_to_wasm, void *arraybuffer_or_view, size_t byte_offset, size_t length) {
	(void)env, (void)js_to_wasm, (void)arraybuffer_or_view, (void)byte_offset, (void)length;
	return 0;
}

/* napi-rs asks a module `napi` for these two: Node's are in the program, as all others. */
#define OF_NODE(name) __attribute__((import_module("env"), import_name(#name)))
OF_NODE(napi_add_env_cleanup_hook) napi_status add_hook(napi_env env, void (*hook)(void *), void *arg);
OF_NODE(napi_remove_env_cleanup_hook) napi_status remove_hook(napi_env env, void (*hook)(void *), void *arg);
napi_status napi_add_env_cleanup_hook(napi_env env, void (*hook)(void *), void *arg) { return add_hook(env, hook, arg); }
napi_status napi_remove_env_cleanup_hook(napi_env env, void (*hook)(void *), void *arg) { return remove_hook(env, hook, arg); }

/* The crate getrandom, versions 0.3 and 0.4, knows the systems of WASI by number and not this one: 0, or a code of its own (UNEXPECTED). */
uint32_t __getrandom_v03_custom(uint8_t *to, size_t length) {
	while (length > 0) {
		ssize_t got = getrandom(to, length, 0);
		if (got < 0 && errno != EINTR) return (uint32_t)errno;
		if (got > 0) to += got, length -= (size_t)got;
	}
	return 0;
}
