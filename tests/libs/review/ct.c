// Operations with a secret, each run by trace.mjs under several secrets: what the program did (every branch, every address) must not differ.
// ct(op, which) runs operation op with secret number `which`; everything that is not the secret is the same in each run.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <openssl/aes.h>
#include <openssl/bn.h>
#include <openssl/ec.h>
#include <openssl/err.h>
#include <openssl/evp.h>
#include <openssl/ecdsa.h>
#include <openssl/modes.h>
#include <openssl/crypto.h>
#include <openssl/obj_mac.h>
#include <openssl/rsa.h>
#include <openssl/core_names.h>
#include <openssl/param_build.h>
#include <openssl/rand.h>
typedef struct { uint64_t hi, lo; } u128;
void ossl_bsaes_ctr32_encrypt_blocks(const unsigned char *, unsigned char *, size_t, const AES_KEY *, const unsigned char *);
void ossl_bsaes_cbc_encrypt(const unsigned char *, unsigned char *, size_t, const AES_KEY *, unsigned char *, int);
void ossl_bsaes_xts_encrypt(const unsigned char *, unsigned char *, size_t, const AES_KEY *, const AES_KEY *, const unsigned char *);
void ossl_gcm_init_4bit(u128 *, const uint64_t *);
void ossl_gcm_ghash_4bit(uint64_t *, const u128 *, const uint8_t *, size_t);
int bn_mul_mont(BN_ULONG *, const BN_ULONG *, const BN_ULONG *, const BN_ULONG *, const BN_ULONG *, int);
int ossl_rsa_padding_check_PKCS1_type_2(OSSL_LIB_CTX *, unsigned char *, int, const unsigned char *, int, int, unsigned char *);
// trace.mjs watches between these two.
__attribute__((import_module("trace"), import_name("on"))) void trace_on(void);
__attribute__((import_module("trace"), import_name("off"))) void trace_off(void);
static unsigned char sec[4096], pub[4096], out[8192], iv[16];
static uint64_t st;
static unsigned char r8(void) { st ^= st << 13; st ^= st >> 7; st ^= st << 17; return (unsigned char)(st >> 24); }
static AES_KEY ks, ks2; static u128 H[16];
static BN_CTX *bc; static EVP_MD *shake; static EVP_CIPHER_CTX *cc;
static EC_GROUP *grp[8]; static const int nids[] = {NID_secp224r1, NID_X9_62_prime256v1, NID_secp384r1, NID_secp521r1, NID_secp256k1, NID_brainpoolP256r1};
static EVP_CIPHER *ci[8]; static EVP_PKEY *x25; 
static const char *names[] = {
  "AES key schedule", "AES one block", "AES-CTR 8 lanes, key used", "AES-CBC decryption, key used", "AES-XTS 100 bytes, first key", "GHASH", "bn_mul_mont 8 words", "bn_mul_mont 64 words",
  "P-224 k*G", "P-224 k*P", "P-256 k*G", "P-256 k*P", "P-384 k*G", "P-384 k*P", "P-521 k*G", "P-521 k*P", "secp256k1 k*G", "secp256k1 k*P", "brainpoolP256r1 k*P",
  "BN_mod_exp_mont_consttime 1024", "X25519", "Ed25519 signature", "SHAKE256", "ChaCha20-Poly1305 message", "AES-256-GCM message", "ChaCha20-Poly1305 key", "AES-256-GCM key", "AES-128-CBC encryption, message", "HMAC-SHA256 key", "tag compared", "RSA-1024 private, base", "P-256 1/k mod n", "ML-KEM-768 decapsulation, key", "X448",
  "RSA PKCS#1 padding, message", "RSA OAEP padding, message", "Ed448 signature", "ECDSA P-256 signature, key", "ECDSA P-384 signature, key"};
// After these, each mode of AES, both ways, with a secret key and with a secret message; then CMAC, and the low-level IGE.
static const char *modes[] = {"AES-128-GCM", "AES-192-GCM", "AES-256-GCM", "AES-256-CTR", "AES-128-CBC", "AES-192-CBC", "AES-256-CBC", "AES-128-ECB", "AES-192-ECB", "AES-256-ECB", "AES-256-CFB", "AES-256-CFB8", "AES-256-CFB1", "AES-256-OFB",
  "AES-128-XTS", "AES-256-XTS", "AES-256-CCM", "AES-256-OCB", "AES-128-GCM-SIV", "AES-256-GCM-SIV", "AES-256-SIV", "AES-256-CBC-CTS", "AES-256-WRAP", "AES-256-WRAP-PAD"};
#define NAMES (int)(sizeof names / sizeof *names)
#define MODES (int)(sizeof modes / sizeof *modes)
__attribute__((export_name("ct_name"))) const char *ct_name(int op) {
  static char text[80]; static const char *last[] = {"AES-256-CMAC, key", "AES-256-CMAC, message", "AES-IGE in, key", "AES-IGE in, message", "AES-IGE out, key", "AES-IGE out, message", "AES decryption schedule 128", "AES decryption schedule 256"};
  if (op < NAMES) return names[op];
  op -= NAMES; if (op >= 4 * MODES) return op < 4 * MODES + 8 ? last[op - 4 * MODES] : 0;
  snprintf(text, sizeof text, "%s %s, %s", modes[op / 4], op & 2 ? "out" : "in", op & 1 ? "message" : "key"); return text;
}
static BIGNUM *nn, *ee; static BN_MONT_CTX *mm;
// The secret number `which`: 0 all but zero, 1 all ones, then random ones.
static void secret(int which, size_t n) { st = 0x9e3779b97f4a7c15u * (which + 3); for (int i = 0; i < 20; i++) r8(); for (size_t i = 0; i < n; i++) sec[i] = which == 0 ? 0 : which == 1 ? 0xff : r8(); if (which == 0) sec[n - 1] = 1; }
static void aeadrun(const char *name, int seckey) {
  EVP_CIPHER *c = EVP_CIPHER_fetch(0, name, 0); int m;
  const unsigned char *key = seckey ? sec : pub, *msg = seckey ? pub : sec;
  EVP_CIPHER_CTX_reset(cc); EVP_CipherInit_ex2(cc, c, 0, 0, 1, 0);
  if (!seckey) EVP_CipherInit_ex2(cc, 0, key, iv, 1, 0);
  trace_on(); if (seckey) EVP_CipherInit_ex2(cc, 0, key, iv, 1, 0); EVP_CipherUpdate(cc, out, &m, msg, 1000); trace_off(); EVP_CIPHER_free(c);
}
// A whole message: key, IV, additional data, 1000 bytes and, where there is one, the tag. Where a mode takes pieces they are of 53, 1 and 946 bytes, so that single
// blocks, short ends and whole batches are all used. A wrong tag is refused for every secret alike.
static int whole(const char *name, int enc, int seckey) {
  static unsigned char tag[16]; int m, n = 0, siv = !!strstr(name, "SIV"), wrap = !!strstr(name, "WRAP"), ccm = !!strstr(name, "CCM"), aead = siv || ccm || strstr(name, "GCM") || strstr(name, "OCB"), once = siv || ccm || wrap || strstr(name, "XTS") || strstr(name, "CTS");
  const unsigned char *key = seckey ? sec : pub + 1100, *msg = seckey ? pub : sec; int len = wrap ? 1000 : strstr(name, "ECB") || strstr(name, "CBC") ? 992 + 16 * enc * !strstr(name, "CTS") : 1000;
  // The two halves of a key for XTS have to differ, those of the first two secrets too.
  if (seckey && strstr(name, "XTS")) sec[0] ^= 1;
  EVP_CIPHER *c = EVP_CIPHER_fetch(0, name, 0); if (!c) return -5;
  EVP_CIPHER_CTX_reset(cc); EVP_CIPHER_CTX_set_flags(cc, EVP_CIPHER_CTX_FLAG_WRAP_ALLOW);
  if (EVP_CipherInit_ex2(cc, c, 0, 0, enc, 0) <= 0) return -6;
  EVP_CIPHER_CTX_set_padding(cc, 0); if (aead && (!enc || ccm)) EVP_CIPHER_CTX_ctrl(cc, EVP_CTRL_AEAD_SET_TAG, 16, enc ? 0 : tag);
  if (!seckey && EVP_CipherInit_ex2(cc, 0, key, iv, enc, 0) <= 0) return -7;
  trace_on(); int ok = 1;
  if (seckey) ok = EVP_CipherInit_ex2(cc, 0, key, iv, enc, 0);
  if (ccm) EVP_CipherUpdate(cc, 0, &m, 0, len);
  if (aead) EVP_CipherUpdate(cc, 0, &m, pub + 1500, 37);
  if (once) { int r = EVP_CipherUpdate(cc, out, &m, msg, len); if (enc) ok &= r; }
  else { ok &= EVP_CipherUpdate(cc, out, &m, msg, 53); n = m; ok &= EVP_CipherUpdate(cc, out + n, &m, msg + 53, 1); n += m; ok &= EVP_CipherUpdate(cc, out + n, &m, msg + 54, len - 54); n += m; }
  if (enc && aead) { EVP_CipherFinal_ex(cc, out + 2000, &m); ok &= EVP_CIPHER_CTX_ctrl(cc, EVP_CTRL_AEAD_GET_TAG, 16, out + 3000); }
  trace_off(); ERR_clear_error(); EVP_CIPHER_free(c); return ok > 0 ? 1 : -8;
}
static int others(int op) {
  if (op < 2) {
    EVP_MAC *m = EVP_MAC_fetch(0, "CMAC", 0); EVP_MAC_CTX *c = EVP_MAC_CTX_new(m); OSSL_PARAM p[2] = {OSSL_PARAM_construct_utf8_string("cipher", (char *)"AES-256-CBC", 0), OSSL_PARAM_construct_end()}; size_t l;
    EVP_MAC_CTX_set_params(c, p); trace_on(); int ok = EVP_MAC_init(c, op ? pub : sec, 32, 0) && EVP_MAC_update(c, op ? sec : pub, 1000) && EVP_MAC_final(c, out, &l, 16); trace_off(); EVP_MAC_CTX_free(c); EVP_MAC_free(m); return ok ? 1 : -9;
  }
  if (op < 6) { unsigned char v[32]; int enc = op < 4; memcpy(v, pub + 40, 32); trace_on(); (enc ? AES_set_encrypt_key : AES_set_decrypt_key)(op & 1 ? pub : sec, 256, &ks); AES_ige_encrypt(op & 1 ? sec : pub, out, 512, &ks, v, enc); trace_off(); return 1; }
  trace_on(); AES_set_decrypt_key(sec, op == 6 ? 128 : 256, &ks); trace_off(); return 1;
}
__attribute__((export_name("ct"))) int ct(int op, int which) {
  if (!bc) { bc = BN_CTX_new(); cc = EVP_CIPHER_CTX_new(); st = 88172645463325252u; for (size_t i = 0; i < sizeof pub; i++) pub[i] = r8(); memcpy(iv, pub + 50, 16); iv[15] = 250; iv[14] = iv[13] = iv[12] = 255; }
  secret(which, 1100);
  if (op >= NAMES + 4 * MODES) return others(op - NAMES - 4 * MODES);
  if (op >= NAMES) return whole(modes[(op - NAMES) / 4], !((op - NAMES) & 2), !((op - NAMES) & 1));
  switch (op) {
    case 0: trace_on(); AES_set_encrypt_key(sec, 256, &ks); trace_off(); break;
    case 1: AES_set_encrypt_key(sec, 256, &ks); trace_on(); AES_encrypt(pub, out, &ks); trace_off(); break;
    case 2: AES_set_encrypt_key(sec, 256, &ks); trace_on(); ossl_bsaes_ctr32_encrypt_blocks(pub, out, 21, &ks, iv); trace_off(); break;
    case 3: { AES_set_decrypt_key(sec, 128, &ks); unsigned char v[16]; memcpy(v, iv, 16); trace_on(); ossl_bsaes_cbc_encrypt(pub, out, 336, &ks, v, 0); trace_off(); break; }
    case 4: AES_set_encrypt_key(sec, 256, &ks); AES_set_encrypt_key(pub, 256, &ks2); trace_on(); ossl_bsaes_xts_encrypt(pub, out, 100, &ks, &ks2, iv); trace_off(); break;
    case 5: { uint64_t h[2], x[2]; memcpy(h, sec, 16); memcpy(x, sec + 16, 16); trace_on(); ossl_gcm_init_4bit(H, h); ossl_gcm_ghash_4bit(x, H, sec + 32, 512); trace_off(); break; }
    case 6: case 7: { int n = op == 6 ? 8 : 64; static BN_ULONG N[64], a[64], b[64], r[64]; memcpy(N, pub, n * 4); N[0] |= 1; N[n - 1] |= 0x80000000;
      memcpy(a, sec, n * 4); memcpy(b, sec + 300, n * 4); a[n - 1] &= 0x7fffffff; b[n - 1] &= 0x7fffffff; BN_ULONG n0 = 1; for (int i = 0; i < 5; i++) n0 *= 2 - N[0] * n0; n0 = -n0;
      trace_on(); bn_mul_mont(r, a, b, N, &n0, n); trace_off(); break; }
    case 8: case 9: case 10: case 11: case 12: case 13: case 14: case 15: case 16: case 17: case 18: {
      int g = op == 18 ? 5 : (op - 8) / 2, times = op == 18 || (op & 1);
      if (!grp[g]) grp[g] = EC_GROUP_new_by_curve_name(nids[g]);
      const BIGNUM *n = EC_GROUP_get0_order(grp[g]); int bytes = BN_num_bytes(n);
      static EC_POINT *P[8], *R[8]; if (!P[g]) { P[g] = EC_POINT_new(grp[g]); R[g] = EC_POINT_new(grp[g]); BIGNUM *t = BN_new(); BN_set_word(t, 987654321); EC_POINT_mul(grp[g], P[g], t, 0, 0, bc); EC_POINT_make_affine(grp[g], P[g], bc); BN_free(t); }
      // The top bits are set: that a scalar is short is not hidden by OpenSSL either, and one drawn at random is short once in 2^32.
      sec[0] = op == 14 || op == 15 ? 1 : (sec[0] & 0x3f) | 0x40; 
      BIGNUM *k = BN_new(); BN_bin2bn(sec, bytes, k);
      trace_on(); if (times) EC_POINT_mul(grp[g], R[g], 0, P[g], k, bc); else EC_POINT_mul(grp[g], R[g], k, 0, 0, bc); trace_off(); BN_free(k); break; }
    case 19: { if (!nn) { nn = BN_new(); ee = BN_new(); BN_bin2bn(pub, 128, nn); BN_set_bit(nn, 0); BN_set_bit(nn, 1023); mm = BN_MONT_CTX_new(); BN_MONT_CTX_set(mm, nn, bc); }
      BIGNUM *a = BN_new(), *r = BN_new(); BN_bin2bn(pub + 200, 120, a); sec[0] |= 0x80; BN_bin2bn(sec, 128, ee); trace_on(); BN_mod_exp_mont_consttime(r, a, ee, nn, bc, mm); trace_off(); BN_free(a); BN_free(r); break; }
    case 20: case 33: { int x4 = op == 33; EVP_PKEY *a = EVP_PKEY_new_raw_private_key(x4 ? EVP_PKEY_X448 : EVP_PKEY_X25519, 0, sec, x4 ? 56 : 32), *b = EVP_PKEY_new_raw_private_key(x4 ? EVP_PKEY_X448 : EVP_PKEY_X25519, 0, pub, x4 ? 56 : 32);
      EVP_PKEY_CTX *c = EVP_PKEY_CTX_new(a, 0); size_t n = 64; EVP_PKEY_derive_init(c); EVP_PKEY_derive_set_peer(c, b); trace_on(); int ok = EVP_PKEY_derive(c, out, &n); trace_off(); EVP_PKEY_CTX_free(c); EVP_PKEY_free(a); EVP_PKEY_free(b); return ok; }
    case 21: { EVP_PKEY *a = EVP_PKEY_new_raw_private_key(EVP_PKEY_ED25519, 0, sec, 32); EVP_MD_CTX *c = EVP_MD_CTX_new(); size_t n = 64; EVP_DigestSignInit(c, 0, 0, 0, a); trace_on(); int ok = EVP_DigestSign(c, out, &n, pub, 100); trace_off(); EVP_MD_CTX_free(c); EVP_PKEY_free(a); return ok; }
    case 22: { EVP_MD *d = EVP_MD_fetch(0, "SHAKE256", 0); EVP_MD_CTX *c = EVP_MD_CTX_new(); EVP_DigestInit_ex(c, d, 0); trace_on(); EVP_DigestUpdate(c, sec, 1000); EVP_DigestFinalXOF(c, out, 300); trace_off(); EVP_MD_CTX_free(c); EVP_MD_free(d); break; }
    case 23: aeadrun("ChaCha20-Poly1305", 0); break;
    case 24: aeadrun("AES-256-GCM", 0); break;
    case 25: aeadrun("ChaCha20-Poly1305", 1); break;
    case 26: aeadrun("AES-256-GCM", 1); break;
    case 27: aeadrun("AES-128-CBC", 0); break;
    case 28: { unsigned n = 0; EVP_MAC *m = EVP_MAC_fetch(0, "HMAC", 0); EVP_MAC_CTX *c = EVP_MAC_CTX_new(m); OSSL_PARAM p[2] = {OSSL_PARAM_construct_utf8_string("digest", (char *)"SHA256", 0), OSSL_PARAM_construct_end()}; size_t l; (void)n; EVP_MAC_CTX_set_params(c, p);
      trace_on(); EVP_MAC_init(c, sec, 32, 0); EVP_MAC_update(c, pub, 500); EVP_MAC_final(c, out, &l, 64); trace_off(); EVP_MAC_CTX_free(c); EVP_MAC_free(m); break; }
    case 29: trace_on(); { volatile int x = CRYPTO_memcmp(sec, sec + 100, 16); (void)x; } trace_off(); break;
    case 30: { if (!nn) return ct(19, 0), ct(op, which); BIGNUM *a = BN_new(), *r = BN_new(); BN_bin2bn(sec, 120, a); BN_set_flags(ee, BN_FLG_CONSTTIME); BN_bin2bn(pub + 700, 128, ee); BN_set_bit(ee, 1023); BN_set_bit(a, 959); trace_on(); BN_mod_exp_mont_consttime(r, a, ee, nn, bc, mm); trace_off(); BN_free(a); BN_free(r); break; }
    case 31: { if (!grp[1]) grp[1] = EC_GROUP_new_by_curve_name(nids[1]); static BN_MONT_CTX *m; const BIGNUM *n = EC_GROUP_get0_order(grp[1]); if (!m) { m = BN_MONT_CTX_new(); BN_MONT_CTX_set(m, n, bc); }
      // k^(n-2), as ec_field_inverse_mod_ord does it.
      BIGNUM *k = BN_new(), *e = BN_dup(n), *r = BN_new(); sec[0] = (sec[0] & 0x3f) | 0x40; BN_bin2bn(sec, 32, k); BN_sub_word(e, 2); trace_on(); BN_mod_exp_mont_consttime(r, k, e, n, bc, m); trace_off(); BN_free(k); BN_free(e); BN_free(r); break; }
    case 32: { static unsigned char wrapped[2000]; static size_t wl; size_t sl = 32; OSSL_PARAM p[2] = {OSSL_PARAM_construct_octet_string("seed", sec, 64), OSSL_PARAM_construct_end()};
      EVP_PKEY_CTX *g = EVP_PKEY_CTX_new_from_name(0, "ML-KEM-768", 0); EVP_PKEY *k = 0; if (!g || EVP_PKEY_keygen_init(g) <= 0 || EVP_PKEY_CTX_set_params(g, p) <= 0 || EVP_PKEY_generate(g, &k) <= 0) return -1; EVP_PKEY_CTX_free(g);
      // The ciphertext is the same for every key: decapsulation then rejects, by the path that hides that it does.
      wl = 1088; for (size_t i = 0; i < wl; i++) wrapped[i] = pub[i];
      EVP_PKEY_CTX *c = EVP_PKEY_CTX_new_from_pkey(0, k, 0); if (EVP_PKEY_decapsulate_init(c, 0) <= 0) return -2; trace_on(); int ok = EVP_PKEY_decapsulate(c, out, &sl, wrapped, wl); trace_off(); EVP_PKEY_CTX_free(c); EVP_PKEY_free(k); return ok; }
    // The message is as long each time; in what precedes it the secrets differ: right, a wrong first byte, zeros in many places.
    case 34: { unsigned char em[128], kdk[32]; memcpy(em, sec, 128); if (which > 2) { em[0] = 0; em[1] = 2; for (int i = 2; i < 128; i++) if (!em[i]) em[i] = 1; em[20 + which * 9] = 0; }
      memcpy(kdk, sec + 200, 32); trace_on(); ossl_rsa_padding_check_PKCS1_type_2(0, out, 117, em, 128, 128, kdk); trace_off(); break; }
    case 35: { unsigned char em[128], m[60]; memcpy(m, sec, 60); RSA_padding_add_PKCS1_OAEP(em, 128, m, 20 + which % 8 * 5, (unsigned char *)"x", 1); if (which == 5) em[90] ^= 1; if (which < 3) memcpy(em, sec, 128);
      trace_on(); RSA_padding_check_PKCS1_OAEP(out, 86, em + 1, 127, 128, (unsigned char *)"x", 1); trace_off(); ERR_clear_error(); break; }
    case 36: { EVP_PKEY *a = EVP_PKEY_new_raw_private_key(EVP_PKEY_ED448, 0, sec, 57); EVP_MD_CTX *c = EVP_MD_CTX_new(); size_t n = 114; EVP_DigestSignInit(c, 0, 0, 0, a); trace_on(); int ok = EVP_DigestSign(c, out, &n, pub, 100); trace_off(); EVP_MD_CTX_free(c); EVP_PKEY_free(a); return ok; }
    case 37: case 38: { EC_KEY *k = EC_KEY_new_by_curve_name(op == 37 ? NID_X9_62_prime256v1 : NID_secp384r1); int bytes = op == 37 ? 32 : 48; sec[0] = (sec[0] & 0x3f) | 0x40; BIGNUM *d = BN_bin2bn(sec, bytes, 0);
      EC_POINT *q = EC_POINT_new(EC_KEY_get0_group(k)); EC_POINT_mul(EC_KEY_get0_group(k), q, d, 0, 0, bc); EC_KEY_set_private_key(k, d); EC_KEY_set_public_key(k, q);
      trace_on(); ECDSA_SIG *s = ECDSA_do_sign(pub, 32, k); trace_off(); int ok = s != 0; ECDSA_SIG_free(s); EC_POINT_free(q); BN_free(d); EC_KEY_free(k); return ok; }
  }
  return 1;
}
int main(void) { return ct_name(0) == 0; }
