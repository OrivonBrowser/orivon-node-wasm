// What ct.c asks of a shipped program by a name that is gone there: wasm-opt keeps one of several functions that are the same, under one of their names. Each only hands on a field that is no secret.
#include <openssl/params.h>
#include "ec_local.h"
OSSL_PARAM OSSL_PARAM_construct_end(void) { OSSL_PARAM end = OSSL_PARAM_END; return end; }
const BIGNUM *EC_GROUP_get0_order(const EC_GROUP *group) { return group->order; }
const EC_GROUP *EC_KEY_get0_group(const EC_KEY *key) { return key->group; }
