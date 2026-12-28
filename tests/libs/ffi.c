// libffi as node:ffi uses it: a call with mixed argument types and a closure called from C.
#include <ffi.h>
#include <stdio.h>
#include <string.h>
static double mix(int a, long long b, float c, double d) { return a + b * 2 + c * 4 + d * 8; }
static void cb(ffi_cif *cif, void *ret, void **args, void *u) { *(ffi_arg *)ret = *(int *)args[0] * *(int *)u; }
int main(void) {
  ffi_cif cif; ffi_type *t[4] = {&ffi_type_sint32, &ffi_type_sint64, &ffi_type_float, &ffi_type_double};
  int a = 1; long long b = 3000000000LL; float c = 0.5f; double d = 0.25, r = 0; void *v[4] = {&a, &b, &c, &d};
  if (ffi_prep_cif(&cif, FFI_DEFAULT_ABI, 4, &ffi_type_double, t) != FFI_OK) return 1;
  ffi_call(&cif, FFI_FN(mix), &r, v); printf("call %.3f\n", r);
  ffi_cif c2; ffi_type *t1[1] = {&ffi_type_sint32}; static int k = 7; void *code;
  ffi_closure *cl = ffi_closure_alloc(sizeof *cl, &code);
  if (!cl) { puts("no closure"); return 0; }
  if (ffi_prep_cif(&c2, FFI_DEFAULT_ABI, 1, &ffi_type_sint32, t1) != FFI_OK || ffi_prep_closure_loc(cl, &c2, cb, &k, code) != FFI_OK) { puts("closure refused"); return 0; }
  printf("closure %d\n", ((int (*)(int))code)(6)); return 0;
}
