// What timing.mjs measures, as dudect does (Reparaz, Balasch, Verbauwhede, 2017): tt_prepare(op, random) sets the secret, the fixed one or a new random one;
// tt_run(op) does the work alone.
#include <string.h>
#include <openssl/aes.h>
#include <openssl/bn.h>
#include <openssl/ec.h>
#include <openssl/obj_mac.h>
typedef struct { uint64_t hi, lo; } u128;
void ossl_bsaes_ctr32_encrypt_blocks(const unsigned char *, unsigned char *, size_t, const AES_KEY *, const unsigned char *);
void ossl_gcm_init_4bit(u128 *, const uint64_t *);
void ossl_gcm_ghash_4bit(uint64_t *, const u128 *, const uint8_t *, size_t);
int bn_mul_mont(BN_ULONG *, const BN_ULONG *, const BN_ULONG *, const BN_ULONG *, const BN_ULONG *, int);
static const struct { const char *name; int batch; } ops[] = {{"AES-256-CTR, key used", 8}, {"GHASH, key and data", 4}, {"bn_mul_mont 2048 bits", 4}, {"P-256 k*P", 1}, {"AES-256 one block", 200}, {"AES-256 key schedule", 60}, {"control: compare that stops early", 200}};
__attribute__((export_name("tt_name"))) const char *tt_name(int op) { return op < 7 ? ops[op].name : 0; }
__attribute__((export_name("tt_batch"))) int tt_batch(int op) { return ops[op].batch; }
static uint64_t st = 88172645463325252u;
static unsigned char sec[2048], pub[2048], out[2048], iv[16]; static AES_KEY ks, ks2; static u128 H[16]; static uint64_t X[2];
static BN_ULONG N[64], R[64], n0; static EC_GROUP *g; static EC_POINT *P, *Q; static BIGNUM *k; static BN_CTX *bc; static volatile int sink;
static void rnd(unsigned char *p, size_t n) { while (n--) { st ^= st << 13; st ^= st >> 7; st ^= st << 17; *p++ = (unsigned char)(st >> 24); } }
__attribute__((export_name("tt_prepare"))) void tt_prepare(int op, int random) {
  static unsigned char fixed[2048], fresh[2048];
  if (!bc) {
    bc = BN_CTX_new(); rnd(pub, sizeof pub); rnd(iv, 16); g = EC_GROUP_new_by_curve_name(NID_X9_62_prime256v1); P = EC_POINT_new(g); Q = EC_POINT_new(g); k = BN_new();
    BN_set_word(k, 987654321); EC_POINT_mul(g, P, k, 0, 0, bc); EC_POINT_make_affine(g, P, bc); memcpy(N, pub, 256); N[0] |= 1; N[63] |= 0x80000000; n0 = 1; for (int i = 0; i < 5; i++) n0 *= 2 - N[0] * n0; n0 = -n0;
    AES_set_encrypt_key(pub, 256, &ks2); memset(fixed, 0, sizeof fixed); fixed[31] = 1; fixed[0] = 0x40; }
  // Both ways do the same here: only which bytes are kept differs.
  rnd(fresh, op == 1 ? 1100 : 512); unsigned char mask = (unsigned char)-random; for (int i = 0; i < 1100; i++) sec[i] = (fresh[i] & mask) | (fixed[i] & ~mask);
  switch (op) {
    case 0: case 4: AES_set_encrypt_key(sec, 256, &ks); break;
    case 2: sec[255] &= 0x7f; sec[511] &= 0x7f; break;
    case 3: sec[0] = (sec[0] & 0x3f) | 0x40; BN_bin2bn(sec, 32, k); break;
    case 6: memcpy(out, pub, 64); if (!random) memcpy(sec, pub, 64); break;
  }
}
__attribute__((export_name("tt_run"))) void tt_run(int op) {
  for (int b = ops[op].batch; b; b--) switch (op) {
    case 0: ossl_bsaes_ctr32_encrypt_blocks(pub, out, 16, &ks, iv); break;
    case 1: ossl_gcm_init_4bit(H, (const uint64_t *)sec); ossl_gcm_ghash_4bit(X, H, sec + 32, 1024); X[0] = X[1] = 0; break;
    case 2: bn_mul_mont(R, (BN_ULONG *)sec, (BN_ULONG *)(sec + 256), N, &n0, 64); break;
    case 3: EC_POINT_mul(g, Q, 0, P, k, bc); break;
    case 4: AES_encrypt(pub, out, &ks); break;
    case 5: AES_set_encrypt_key(sec, 256, &ks2); break;
    case 6: { int i = 0; while (i < 32 && ((volatile unsigned char *)sec)[i] == out[i]) i++; sink = i; break; }
  }
}
int main(void) { return tt_name(0) == 0; }
