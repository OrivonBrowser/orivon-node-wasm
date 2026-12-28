// Add-ons that are wrong, one for each -DBAD_<name> (bad.js). The names in the errors are what a person has to find the add-on by.
#include <node_api.h>
#include <stdlib.h>

#if defined(BAD_crash)
static napi_value go(napi_env env, napi_callback_info info) { __builtin_trap(); }
#elif defined(BAD_abort)
static napi_value go(napi_env env, napi_callback_info info) { abort(); }
#elif defined(BAD_lacks)
int no_such_function(int);
static napi_value go(napi_env env, napi_callback_info info) { no_such_function(1); return NULL; }
#elif defined(BAD_datum)
extern int no_such_datum;
static napi_value go(napi_env env, napi_callback_info info) { return (napi_value)(size_t)no_such_datum; }
#elif defined(BAD_module)
__attribute__((import_module("some_host"), import_name("open_everything"))) int open_everything(int);
static napi_value go(napi_env env, napi_callback_info info) { open_everything(1); return NULL; }
#elif defined(BAD_type)
// The program's own function, asked for with another type.
__attribute__((import_module("env"), import_name("napi_create_function"))) double another(double);
#elif defined(BAD_deep)
static volatile int depth;
static int deeper(int n) { char room[1000]; room[n % 1000] = n; depth = n; return deeper(n + 1) + room[(n * 7) % 1000]; }
static napi_value go(napi_env env, napi_callback_info info) { deeper(0); return NULL; }
#elif defined(BAD_constructor)
__attribute__((constructor)) static void construct(void) { __builtin_trap(); }
static napi_value go(napi_env env, napi_callback_info info) { return NULL; }
#endif

NAPI_MODULE_INIT() {
#if defined(BAD_type)
	another(1.0);
#else
	napi_value fn;
	napi_create_function(env, "go", NAPI_AUTO_LENGTH, go, NULL, &fn);
	napi_set_named_property(env, exports, "go", fn);
#endif
	return exports;
}
