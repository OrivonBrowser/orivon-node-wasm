// bn_mul_mont and the curves of ecp_nistp*.c on ROUNDS cases each. The Montgomery product is checked here against BIGNUM division, which shares no
// code with it; the curves print a hash of all results, which OpenSSL's own assembly on Linux has to print too.
#include <openssl/bn.h>
#include <openssl/ec.h>
#include <openssl/obj_mac.h>
#include <openssl/ecdsa.h>
#include "edge.h"
#include "../rounds.h"
#undef ROUNDS
static int ROUNDS = 200000;
#define FAIL(...) do { printf("FAIL " __VA_ARGS__); printf("\n"); exit(1); } while (0)
static unsigned char buf[2100];
static BN_CTX *x;
// A number of n bytes: random, or long runs of ones and zeros, where carries go far.
static void number(BIGNUM *b, int n) {
  int k = rnd() % 5;
  fill(buf, n);
  if (k == 0) memset(buf, 0xff, n);
  else if (k == 1) for (int i = 0; i < n;) { int run = 1 + rnd() % 13, v = rnd() % 2 ? 0xff : 0; while (run-- && i < n) buf[i++] = v; }
  else if (k == 2) { memset(buf, 0, n); buf[rnd() % n] = 1 << rnd() % 8; }
  BN_bin2bn(buf, n, b);
}
#if defined(__wasm__)
int bn_mul_mont(BN_ULONG *rp, const BN_ULONG *ap, const BN_ULONG *bp, const BN_ULONG *np, const BN_ULONG *n0p, int num);
static void words(const BIGNUM *b, BN_ULONG *w, int num) { memset(w, 0, num * 4); BN_bn2lebinpad(b, (unsigned char *)w, num * 4); }
static void direct(void) {
  static BN_ULONG area[4][300];
  BIGNUM *n = BN_new(), *a = BN_new(), *b = BN_new(), *ri = BN_new(), *r = BN_new(), *want = BN_new();
  long above = 0, sub = 0;
  seed("bn_mul_mont");
  for (int i = 0; i < ROUNDS; i++) {
    int num = i % 20 ? 1 + i % 34 : 1 + rnd() % 256;
    if (i % 8 == 0 || i % 20 == 0) {
      number(n, num * 4); BN_set_bit(n, 0); if (BN_num_bits(n) <= 32 * (num - 1)) BN_set_bit(n, 32 * num - 1 - rnd() % 32);
      if (BN_is_one(n)) BN_set_word(n, 0xffffffff);
    } else num = (BN_num_bits(n) + 31) / 32;
    BN_zero(ri); BN_set_bit(ri, 32 * num); BN_nnmod(ri, ri, n, x); BN_mod_inverse(ri, ri, n, x);
    number(a, num * 4); number(b, num * 4); BN_nnmod(a, a, n, x); BN_nnmod(b, b, n, x);
    if (rnd() % 8 == 0) { BN_sub(a, n, BN_value_one()); if (rnd() % 2) BN_copy(b, a); }
    uint32_t aw[256], bw[256], nw[256], n0 = 1, *out;
    words(a, aw, num); words(b, bw, num); words(n, nw, num);
    for (int k = 0; k < 5; k++) n0 *= 2 - nw[0] * n0;
    n0 = -n0;
    memset(area, 0x77, sizeof area);
    int alias = rnd() % 4;   // the result may lie on either factor
    out = area[0] + 20;
    if (alias == 1) memcpy(out, aw, num * 4); else if (alias == 2) memcpy(out, bw, num * 4);
    if (bn_mul_mont(out, alias == 1 ? out : aw, alias == 2 ? out : bw, nw, &n0, num) != 1) FAIL("bn_mul_mont says no");
    for (int k = 0; k < 20; k++) if (area[0][k] != 0x77777777 || out[num + k] != 0x77777777) FAIL("bn_mul_mont writes past %d words", num);
    BN_lebin2bn((unsigned char *)out, num * 4, r);
    BN_mul(want, a, b, x); BN_nnmod(want, want, n, x);
    BN_mul(want, want, ri, x); BN_nnmod(want, want, n, x);
    if (BN_cmp(r, want)) FAIL("bn_mul_mont round %d, %d words, alias %d", i, num, alias);
    // How often each end was taken: t = r or r + n, and whether t passed 2^(32 num).
    { BIGNUM *t = BN_new(), *m = BN_new(), *R = BN_new(); BN_set_bit(R, 32 * num); BN_mul(t, a, b, x); // m = -ab/n mod R
      BN_mod_inverse(m, n, R, x); BN_mul(m, m, t, x); BN_mask_bits(m, 32 * num); if (!BN_is_zero(m)) BN_sub(m, R, m);
      BN_mul(m, m, n, x); BN_add(t, t, m); BN_rshift(t, t, 32 * num); if (BN_cmp(t, n) >= 0) sub++; if (BN_num_bits(t) > 32 * num) above++;
      BN_free(t); BN_free(m); BN_free(R); }
  }
  printf("# bn_mul_mont %d products right; subtracted %ld, passed the top word %ld\n", ROUNDS, sub, above); fflush(stdout);
}
#else
static void direct(void) {}
#endif
static void modular(void) {
  BIGNUM *n = BN_new(), *a = BN_new(), *b = BN_new(), *r = BN_new(), *q = BN_new();
  BN_MONT_CTX *m = BN_MONT_CTX_new();
  seed("modular");
  for (int i = 0; i < ROUNDS; i++) {
    if (i % 4 == 0) { do { number(n, i % 100 ? 1 + rnd() % 140 : 1 + rnd() % 1024); BN_set_bit(n, 0); } while (BN_is_one(n)); BN_MONT_CTX_set(m, n, x); }
    number(a, BN_num_bytes(n)); number(b, BN_num_bytes(n)); BN_nnmod(a, a, n, x); BN_nnmod(b, b, n, x);
    BN_mod_mul(q, a, b, n, x);
    BN_to_montgomery(a, a, m, x); BN_to_montgomery(b, b, m, x);
    BN_mod_mul_montgomery(r, a, b, m, x); BN_from_montgomery(r, r, m, x);
    if (BN_cmp(r, q)) FAIL("modular round %d", i);
    mix(buf, BN_bn2bin(r, buf));
    if (i % 10 == 0) { // the ladder that hides its exponent, against the one that does not
      number(b, 1 + rnd() % 24); BN_from_montgomery(a, a, m, x);
      BN_mod_exp_mont_consttime(r, a, b, n, x, m); BN_mod_exp_mont(q, a, b, n, x, m);
      if (BN_cmp(r, q)) FAIL("power round %d", i);
      mix(buf, BN_bn2bin(r, buf));
    }
  }
  printf("modular %d %016llx\n", ROUNDS, (unsigned long long)sum); fflush(stdout);
}
static void curve(const char *name, int nid) {
  EC_GROUP *g = EC_GROUP_new_by_curve_name(nid);
  const BIGNUM *n = EC_GROUP_get0_order(g), *p = EC_GROUP_get0_field(g);
  EC_POINT *P = EC_POINT_dup(EC_GROUP_get0_generator(g), g), *R = EC_POINT_new(g), *S = EC_POINT_new(g);
  BIGNUM *k = BN_new(), *l = BN_new(), *t = BN_new();
  int bytes = (BN_num_bits(n) + 7) / 8, zeros = 0, offcurve = 0;
  seed(name);
  for (int i = 0; i < ROUNDS; i++) {
    for (int w = 0; w < 2; w++) {
      BIGNUM *s = w ? l : k;
      switch (rnd() % 6) {
        case 0: BN_set_word(s, rnd() % 40); if (rnd() % 2) BN_sub(s, n, s); break;            // near 0 and the order
        case 1: BN_set_word(s, rnd() % 40); BN_add(s, n, s); break;                            // past the order
        case 2: BN_zero(s); BN_set_bit(s, rnd() % BN_num_bits(n)); if (rnd() % 2) BN_sub_word(s, 1 + rnd() % 3); break;
        case 3: number(s, bytes); BN_nnmod(s, s, n, x); break;
        default: fill(buf, bytes); BN_bin2bn(buf, bytes, s); BN_nnmod(s, s, n, x);
      }
      if (rnd() % 16 == 0) BN_set_negative(s, 1);
    }
    int how = i % 4, ok;
    if (how == 0) ok = EC_POINT_mul(g, R, k, 0, 0, x);
    else if (how == 1) ok = EC_POINT_mul(g, R, 0, P, k, x);
    else if (how == 2) ok = EC_POINT_mul(g, R, k, P, l, x);
    else { ok = EC_POINT_mul(g, S, k, 0, 0, x) && EC_POINT_add(g, R, S, P, x); if (ok && rnd() % 2) ok = EC_POINT_dbl(g, R, R, x); }
    if (!ok) FAIL("%s round %d", name, i);
    if (EC_POINT_is_at_infinity(g, R)) { zeros++; mix("0", 1); continue; }
    if (!EC_POINT_is_on_curve(g, R, x)) FAIL("%s round %d is off the curve", name, i);
    size_t z = EC_POINT_point2oct(g, R, POINT_CONVERSION_UNCOMPRESSED, buf, sizeof buf, x);
    mix(buf, z);
    // The next point is this one, now and then one whose coordinate is chosen: near 0 or near the prime.
    if (i % 16 == 5) { BN_set_word(t, rnd() % 1000); if (rnd() % 2) BN_sub(t, p, t);
      if (BN_cmp(t, p) < 0 && EC_POINT_set_compressed_coordinates(g, S, t, rnd() % 2, x)) EC_POINT_copy(P, S); else offcurve++; }
    else EC_POINT_copy(P, R);
  }
  printf("%s %d %016llx infinity %d\n", name, ROUNDS, (unsigned long long)sum, zeros); fflush(stdout);
  EC_GROUP_free(g);
}
int main(int argc, char **argv) {
  const char *only = argc > 1 && *argv[1] ? argv[1] : 0;
  if (argc > 2) ROUNDS = atoi(argv[2]);
  x = BN_CTX_new();
#define WANT(n) (!only || strstr(n, only))
  if (WANT("bn_mul_mont")) direct();
  if (WANT("modular")) modular();
  if (WANT("P-224")) curve("P-224", NID_secp224r1);
  if (WANT("P-256")) curve("P-256", NID_X9_62_prime256v1);
  if (WANT("P-384")) curve("P-384", NID_secp384r1);
  if (WANT("P-521")) curve("P-521", NID_secp521r1);
  return 0;
}
