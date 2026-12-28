// The vector code of OpenSSL beside the scalar code of the same library built for Linux: each function 100,000 rounds of random
// keys, lengths, offsets and cuts, in place or not. Every 10,000 rounds a hash of all outputs so far is printed: run.sh compares.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <openssl/evp.h>
#include <openssl/bn.h>
#include "rounds.h"
#define MAX 4200
static unsigned char in[MAX + 64], out[MAX + 64], back[MAX + 64], key[64], iv[16], aad[64], tag[16];
// cuts: the data goes in pieces, so that a partial block is carried from call to call.
static int cipher(EVP_CIPHER_CTX *c, const EVP_CIPHER *ci, int enc, unsigned char *dst, const unsigned char *src, int len, int cuts, int aadlen, unsigned char *t) {
  int n = 0, done = 0, m;
  if (!EVP_CipherInit_ex2(c, ci, key, iv, enc, 0)) return -2;
  EVP_CIPHER_CTX_set_padding(c, 0);
  if (aadlen >= 0 && !EVP_CipherUpdate(c, 0, &m, aad, aadlen)) return -3;
  while (done < len) {
    int piece = cuts ? 1 + (int)(rnd() % 700) : len;
    if (piece > len - done) piece = len - done;
    if (!EVP_CipherUpdate(c, dst + n, &m, src + done, piece)) return -4;
    done += piece; n += m;
  }
  if (aadlen >= 0 && !enc) EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, 16, t);
  int ok = EVP_CipherFinal_ex(c, dst + n, &m);
  if (ok) n += m;
  if (aadlen >= 0 && enc) EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, 16, t);
  return ok ? n : -1;
}
static void run(const char *name, int aead, int minlen, int multiple) {
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, name, 0);
  EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new();
  if (!ci) { printf("%s: no cipher\n", name); exit(1); }
  seed(name);
  for (int r = 1; r <= ROUNDS; r++) {
    int len = length(MAX - 16), io = rnd() % 16, oo = rnd() % 16, cuts = !strstr(name, "XTS") && rnd() % 4 == 0;
    if (len < minlen) len = minlen + len % 16;
    len -= len % multiple;
    fill(key, sizeof key); fill(iv, sizeof iv); fill(in + io, len);
    if (rnd() % 8 == 0) memset(iv + 8, 0xff, 8), iv[15] = 0xf0 + rnd() % 16;   // a counter about to wrap
    int aadlen = aead ? (int)(rnd() % sizeof aad) : -1;
    if (aead) fill(aad, aadlen);
    int same = rnd() % 4 == 0;
    unsigned char *dst = same ? in + io : out + oo;
    if (same) { memcpy(out, in + io, len); }
    int n = cipher(c, ci, 1, dst, in + io, len, cuts, aadlen, tag);
    if (n != len) { printf("%s: round %d gave %d for %d\n", name, r, n, len); exit(1); }
    mix(dst, n);
    if (aead) mix(tag, 16);
    // In place, the plaintext was kept in out and the ciphertext sits in in: swap them.
    if (same) for (int i = 0; i < len; i++) { unsigned char t = out[i]; out[i] = in[io + i]; in[io + i] = t; }
    unsigned char *ct = same ? out : dst;
    int m = cipher(c, ci, 0, back + io, ct, n, cuts, aadlen, tag);
    if (m != len || memcmp(back + io, in + io, len)) { printf("%s: round %d does not come back (%d)\n", name, r, m); exit(1); }
    if (aead && rnd() % 16 == 0) { tag[rnd() % 16] ^= 1; if (cipher(c, ci, 0, back, ct, n, 0, aadlen, tag) >= 0) { printf("%s: round %d takes a wrong tag\n", name, r); exit(1); } }
    report(name, r);
  }
  EVP_CIPHER_CTX_free(c);
  EVP_CIPHER_free(ci);
}
static void digest(const char *name) {
  EVP_MD *md = EVP_MD_fetch(0, name, 0);
  unsigned char d[64];
  unsigned n;
  seed(name);
  for (int r = 1; r <= ROUNDS; r++) {
    int len = length(MAX - 16), off = rnd() % 16;
    fill(in + off, len);
    EVP_Digest(in + off, len, d, &n, md, 0);
    mix(d, n);
    report(name, r);
  }
  EVP_MD_free(md);
}
// Montgomery multiplication, through modular exponentiation with numbers of random sizes: the constant-time ladder and the other one.
static void modexp(void) {
  BN_CTX *x = BN_CTX_new();
  BIGNUM *a = BN_new(), *e = BN_new(), *m = BN_new(), *r1 = BN_new(), *r2 = BN_new();
  static unsigned char buf[600];
  seed("modexp");
  for (int r = 1; r <= ROUNDS; r++) {
    int ml = 1 + rnd() % (rnd() % 100 == 0 ? 512 : 72), al = 1 + rnd() % ml, el = 1 + rnd() % (rnd() % 50 == 0 ? 64 : 4);
    fill(buf, ml); if (rnd() % 8 == 0) memset(buf, 0xff, ml); buf[ml - 1] |= 1; BN_bin2bn(buf, ml, m);
    fill(buf, al); if (rnd() % 8 == 0) memset(buf, 0xff, al); BN_bin2bn(buf, al, a);
    fill(buf, el); BN_bin2bn(buf, el, e);
    if (BN_is_one(m)) continue;
    BN_nnmod(a, a, m, x);
    if (!BN_mod_exp_mont(r1, a, e, m, x, 0) || !BN_mod_exp_mont_consttime(r2, a, e, m, x, 0) || BN_cmp(r1, r2)) { printf("modexp: round %d differs\n", r); exit(1); }
    int n = BN_bn2bin(r1, buf);
    mix(buf, n);
    if (rnd() % 4 == 0) { BN_mod_mul(r2, r1, a, m, x); BN_mod_sqr(r2, r2, m, x); mix(buf, BN_bn2bin(r2, buf)); }
    report("modexp", r);
  }
}
int main(int argc, char **argv) {
  static const char *modes[] = {"AES-128-CTR", "AES-192-CTR", "AES-256-CTR", "AES-128-GCM", "AES-256-GCM", "AES-128-CBC", "AES-256-CBC",
    "AES-128-XTS", "AES-256-XTS", "ChaCha20", "ChaCha20-Poly1305"};
  for (size_t i = 0; i < sizeof modes / sizeof *modes; i++) {
    const char *m = modes[i];
    if (argc > 1 && !strstr(m, argv[1])) continue;
    run(m, strstr(m, "GCM") || strstr(m, "Poly"), strstr(m, "XTS") ? 16 : 0, strstr(m, "CBC") ? 16 : 1);
  }
  if (argc <= 1 || strstr("SHA3", argv[1])) { digest("SHA3-256"); digest("SHAKE128"); digest("SHA256"); digest("SHA512"); }
  if (argc <= 1 || strstr("modexp", argv[1])) modexp();
  return 0;
}
