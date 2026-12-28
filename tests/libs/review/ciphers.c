// Every cipher and hash whose code patch 0251 changes, and those that call it, on ROUNDS cases each: all lengths 0 to 600 (now and then
// longer), all alignments, in place and not, keys and counters at their edges, streams cut at random places, right and wrong tags.
// Guard bytes lie on both sides of each output, and one round in four ends its buffer at the end of memory. A hash of all outputs is
// printed: OpenSSL's own assembly on Linux has to print the same.  ciphers [<name>] : only the names that hold it.
#include <openssl/evp.h>
#include <openssl/core_names.h>
#include "edge.h"
#include "../rounds.h"
#undef ROUNDS
static int ROUNDS = 200000;
#define ROOM 9000
#define GUARD 64
static unsigned char key[64], iv[16], aad[600], tag[16], plain[ROOM], ct[ROOM], got[ROOM], area[2][ROOM + 4 * GUARD], *edge[2];
static long atedge;
#define FAIL(...) do { printf("FAIL " __VA_ARGS__); printf("\n"); exit(1); } while (0)

// What was fetched may have made memory grow past the edge.
static void fresh(void) { free(malloc(300000)); if (!edge_is(edge[1])) edge[1] = edge_end(ROOM + 4 * GUARD); }
// A place for n bytes at alignment al (or against the end of memory), with its guards painted.
static unsigned char *place(int which, int n, int al, int end) {
  unsigned char *p = end ? edge[which] - n : area[which] + GUARD + (16 - ((uintptr_t)(area[which] + GUARD) & 15)) % 16 + al;
  memset(p - GUARD, 0xa5 ^ which, GUARD);
  if (!end) memset(p + n, 0x5a ^ which, GUARD);
  return p;
}
static void guards(const char *name, int r, const unsigned char *p, int n, int which, int end) {
  for (int i = 1; i <= GUARD; i++) if (p[-i] != (0xa5 ^ which)) FAIL("%s round %d: byte -%d written, length %d", name, r, i, n);
  if (!end) for (int i = 0; i < GUARD; i++) if (p[n + i] != (0x5a ^ which)) FAIL("%s round %d: byte +%d written, length %d", name, r, i, n);
}
struct how { int aead, ivlen, taglen, aadlen, cuts, pad, once; };
// Returns the bytes written or -1. A cut gives a piece no longer than it is cut to.
static int go(const char *name, EVP_CIPHER_CTX *c, const EVP_CIPHER *ci, int enc, unsigned char *dst, const unsigned char *src, int len, struct how h, unsigned char *t) {
  int n = 0, m = 0, done = 0;
  if (!EVP_CipherInit_ex2(c, ci, 0, 0, enc, 0)) FAIL("%s init", name);
  if (h.aead) {
    if (EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_IVLEN, h.ivlen, 0) <= 0) FAIL("%s ivlen %d", name, h.ivlen);
    if (h.once || !enc) if (EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, h.taglen, enc ? 0 : t) <= 0 && !strstr(name, "GCM") && !strstr(name, "Poly")) FAIL("%s taglen", name);
  }
  if (!EVP_CipherInit_ex2(c, 0, key, iv, enc, 0)) FAIL("%s key", name);
  EVP_CIPHER_CTX_set_padding(c, h.pad);
  if (strstr(name, "CCM") && !EVP_CipherUpdate(c, 0, &m, 0, len)) FAIL("%s total", name);
  if (h.aead && h.aadlen) {
    int a = h.cuts ? (int)(rnd() % (h.aadlen + 1)) : 0;
    if (a && !EVP_CipherUpdate(c, 0, &m, aad, a)) FAIL("%s aad", name);
    if (h.aadlen - a && !EVP_CipherUpdate(c, 0, &m, aad + a, h.aadlen - a)) FAIL("%s aad", name);
  }
  while (done < len) {
    int piece = h.cuts ? (rnd() % 3 ? 1 + (int)(rnd() % 40) : 1 + (int)(rnd() % 400)) : len;
    if (piece > len - done) piece = len - done;
    if (!EVP_CipherUpdate(c, dst + n, &m, src + done, piece)) return -1;
    done += piece; n += m;
  }
  if (h.once && len == 0 && h.aead && !EVP_CipherUpdate(c, dst, &m, (unsigned char *)"", 0)) return -1;
  if (h.once && !strstr(name, "SIV")) { if (h.aead && enc) EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, h.taglen, t); return n; }
  if (!EVP_CipherFinal_ex(c, dst + n, &m)) return -1;
  n += m;
  if (h.aead && enc && EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, h.taglen, t) <= 0) FAIL("%s tag", name);
  return n;
}
// GCM hashes a nonce of 16 bytes into its first counter block. This solves for the nonce that gives a counter just before 2^32, which a random one never does.
static void times(unsigned char *x, const unsigned char *y) {
  unsigned char z[16] = {0}, v[16]; memcpy(v, y, 16);
  for (int i = 0; i < 128; i++) { if (x[i / 8] >> (7 - i % 8) & 1) for (int k = 0; k < 16; k++) z[k] ^= v[k]; int low = v[15] & 1; for (int k = 15; k; k--) v[k] = v[k] >> 1 | v[k - 1] << 7; v[0] >>= 1; if (low) v[0] ^= 0xe1; }
  memcpy(x, z, 16);
}
static void wrapping(int keybits) {
  unsigned char h[16] = {0}, inv[16] = {0x80}, p[16]; int m; EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new();
  EVP_EncryptInit_ex(c, keybits == 128 ? EVP_aes_128_ecb() : keybits == 192 ? EVP_aes_192_ecb() : EVP_aes_256_ecb(), 0, key, 0); EVP_EncryptUpdate(c, h, &m, h, 16); EVP_CIPHER_CTX_free(c);
  memcpy(p, h, 16); for (int i = 1; i < 128; i++) { times(p, p); times(inv, p); }   // h^(2^128 - 2)
  fill(iv, 16); memset(iv + 12, 0xff, 4); iv[15] -= rnd() % 40;
  times(iv, inv); iv[15] ^= 128; times(iv, inv);
}
static int size(int r) { return r % 23 == 22 ? 601 + (int)(rnd() % (ROOM - 700)) : r % 601; }
static void cipher(const char *name) {
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, name, 0);
  EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new();
  if (!ci) FAIL("%s: no cipher", name);
  int aead = strstr(name, "GCM") || strstr(name, "Poly") || strstr(name, "CCM") || strstr(name, "OCB"), xts = !!strstr(name, "XTS"), cts = !!strstr(name, "CTS");
  int block = strstr(name, "CBC") || strstr(name, "ECB") ? 16 : 1, once = xts || cts || strstr(name, "CCM") || strstr(name, "SIV");
  fresh();
  seed(name);
  long wrong = 0;
  for (int r = 0; r < ROUNDS; r++) {
    int len = size(r), io = r / 601 % 16, oo = rnd() % 16;
    struct how h = {aead, 12, 16, 0, !once && rnd() % 2, 0, once};
    if (once && len == 0) len = 1;
    if ((xts || cts) && len < 16) len += 16;
    if (block == 16 && !cts) { h.pad = rnd() % 2; if (!h.pad) len -= len % 16; }
    fill(key, sizeof key); fill(iv, sizeof iv);
    switch (rnd() % 12) { case 0: memset(key, 0, 64); if (xts) key[15] = 1, key[31] = 2, key[63] = 3; break; case 1: memset(key, 0xff, 64); if (xts) key[0] = 1; break; }
    switch (rnd() % 8) { case 0: memset(iv, 0xff, 16); iv[15] -= rnd() % 40; break; case 1: memset(iv + 12, 0xff, 4); iv[15] -= rnd() % 40; break;
      // ChaCha20 has its counter first, little-endian.
      case 2: memset(iv, 0xff, 4); iv[0] -= rnd() % 40; break; case 3: memset(iv, 0xff, 8); iv[0] -= rnd() % 40; break; case 4: memset(iv, 0, 16); }
    if (aead) {
      h.aadlen = rnd() % 3 ? (int)(rnd() % 80) : (int)(rnd() % 600); fill(aad, h.aadlen);
      // 16 bytes of IV for GCM go through GHASH, so that the counter starts anywhere.
      if (strstr(name, "GCM") && !strstr(name, "SIV") && rnd() % 3 == 0) h.ivlen = 1 + rnd() % 16;
      if (strstr(name, "CCM")) h.ivlen = 7 + rnd() % 6, h.taglen = 4 + 2 * (rnd() % 7);
      if (strstr(name, "GCM") && !strstr(name, "SIV") && rnd() % 4 == 0) h.taglen = 12 + rnd() % 5;
      if (!strncmp(name, "AES", 3) && strstr(name, "GCM") && !strstr(name, "SIV") && rnd() % 8 == 0) h.ivlen = 16, wrapping(atoi(name + 4));
    }
    fill(plain, len);
    // X: which area holds the input; in WebAssembly only the second one ends where memory ends.
    int same = rnd() % 3 == 0, want = rnd() % 4 == 0, X = rnd() & 1, Y = !X, end = want && edge_is(edge[Y]);
    int cap = len + (h.pad ? 16 : 0);   // what an encryption with padding may write
    int full = h.pad ? len / 16 * 16 + 16 : len;
    int aend = want && edge_is(edge[X]);
    atedge += end + aend;
    unsigned char *a = place(X, same ? cap : len, io, aend), *b = same ? a : place(Y, full, oo, end);
    memcpy(a, plain, len);
    int n = go(name, c, ci, 1, b, a, len, h, tag);
    if (n != full) FAIL("%s round %d gave %d for %d", name, r, n, len);
    guards(name, r, a, same ? cap : len, X, aend); if (!same) guards(name, r, b, full, Y, end);
    if (!same && memcmp(a, plain, len)) FAIL("%s round %d changed its input", name, r);
    memcpy(ct, b, n); mix(ct, n); if (aead) mix(tag, h.taglen);
    // And back, from another place.
    unsigned char *d = place(Y, n, oo, end), *e;
    memcpy(d, ct, n);
    int bad = rnd() % 8 == 0 && aead;
    same = rnd() % 3 == 0;
    // Decryption may write the padding's block before it takes it off.
    e = same ? d : place(X, n, io, aend);
    if (bad) { int k = rnd() % (h.taglen * 8); if (n && rnd() % 2) d[k % n] ^= 1 << (k & 7); else tag[k / 8] ^= 1 << (k & 7); wrong++; }
    int m = go(name, c, ci, 0, e, d, n, h, tag);
    guards(name, r, d, n, Y, end); if (!same) guards(name, r, e, n, X, aend);
    if (bad ? m >= 0 : m != len || memcmp(e, plain, len)) FAIL("%s round %d: decryption gave %d for %d%s", name, r, m, len, bad ? ", forged" : "");
  }
  printf("%-22s %d %016llx forged %ld\n", name, ROUNDS, (unsigned long long)sum, wrong); fflush(stdout);
  EVP_CIPHER_CTX_free(c); EVP_CIPHER_free(ci);
}
static void digest(const char *name) {
  EVP_MD *md = EVP_MD_fetch(0, name, 0);
  EVP_MD_CTX *c = EVP_MD_CTX_new();
  if (!md) FAIL("%s: no hash", name);
  int xof = !strncmp(name, "SHAKE", 5);
  fresh();
  seed(name);
  for (int r = 0; r < ROUNDS; r++) {
    int len = size(r), X = rnd() & 1, Y = !X, end = rnd() % 4 == 0 && edge_is(edge[X]), out = xof ? (int)(rnd() % 700) + 1 : EVP_MD_get_size(md);
    unsigned char *a = place(X, len, r / 601 % 16, end);
    int al = rnd() % 16, bend = rnd() % 4 == 0 && edge_is(edge[Y]);
    unsigned char *b = place(Y, out, al, bend);
    atedge += end + bend;
    unsigned n;
    fill(a, len);
    EVP_DigestInit_ex(c, md, 0);
    for (int done = 0; done < len;) { int piece = rnd() % 2 ? len : 1 + rnd() % 200; if (piece > len - done) piece = len - done; EVP_DigestUpdate(c, a + done, piece); done += piece; }
    if (!xof) EVP_DigestFinal_ex(c, b, &n);
    else if (rnd() % 2) EVP_DigestFinalXOF(c, b, out);
    else for (int done = 0; done < out;) { int piece = 1 + rnd() % 300; if (piece > out - done) piece = out - done; EVP_DigestSqueeze(c, b + done, piece); done += piece; }
    guards(name, r, b, out, Y, bend); guards(name, r, a, len, X, end);
    mix(b, out);
  }
  printf("%-22s %d %016llx\n", name, ROUNDS, (unsigned long long)sum); fflush(stdout);
  EVP_MD_CTX_free(c); EVP_MD_free(md);
}
static void mac(const char *name, const char *alg, const char *cipher) {
  EVP_MAC *m = EVP_MAC_fetch(0, alg, 0);
  if (!m) FAIL("%s: no mac", name);
  seed(name);
  for (int r = 0; r < ROUNDS; r++) {
    EVP_MAC_CTX *c = EVP_MAC_CTX_new(m);
    int len = size(r); size_t n;
    unsigned char *a = place(0, len, r / 601 % 16, 0), out[64];
    fill(a, len); fill(key, 32); fill(iv, 12);
    OSSL_PARAM p[3], *q = p;
    if (cipher) *q++ = OSSL_PARAM_construct_utf8_string("cipher", (char *)cipher, 0);
    if (!strcmp(alg, "GMAC")) *q++ = OSSL_PARAM_construct_octet_string("iv", iv, 12);
    *q = OSSL_PARAM_construct_end();
    if (!EVP_MAC_init(c, key, 32, p)) FAIL("%s init", name);
    int cut = rnd() % (len + 1);
    if (!EVP_MAC_update(c, a, cut) || !EVP_MAC_update(c, a + cut, len - cut) || !EVP_MAC_final(c, out, &n, sizeof out)) FAIL("%s", name);
    mix(out, n); EVP_MAC_CTX_free(c);
  }
  printf("%-22s %d %016llx\n", name, ROUNDS, (unsigned long long)sum); fflush(stdout);
  EVP_MAC_free(m);
}
// Key wrapping, whose output is longer than its input, and SIV, which has no IV: from any alignment, in place or not, cut short and forged.
static void wrapped(const char *name) {
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, name, 0); EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new(); int siv = !!strstr(name, "SIV"), pad = !!strstr(name, "PAD"), extra = siv ? 0 : 8; long wrong = 0;
  if (!ci) FAIL("%s: no cipher", name);
  fresh(); seed(name);
  for (int r = 0; r < ROUNDS; r++) {
    int len = siv ? 1 + size(r) : 16 + 8 * (int)(rnd() % (r % 23 ? 12 : 70)), m = 0, n = 0, more = rnd() % 60, bad = rnd() % 8 == 0; if (pad) len -= rnd() % 8;
    int full = pad ? (len + 7) / 8 * 8 + 8 : len + extra, same = rnd() % 3 == 0; fill(key, 64); fill(iv, 16); fill(plain, len); fill(aad, more);
    unsigned char *a = place(0, full, rnd() % 16, 0), *b = same ? a : place(1, full, rnd() % 16, 0); memcpy(a, plain, len);
    for (int enc = 1; enc >= 0; enc--) {
      EVP_CIPHER_CTX_reset(c); EVP_CIPHER_CTX_set_flags(c, EVP_CIPHER_CTX_FLAG_WRAP_ALLOW);
      if (!EVP_CipherInit_ex2(c, ci, 0, 0, enc, 0) || !EVP_CipherInit_ex2(c, 0, key, siv ? 0 : iv, enc, 0)) FAIL("%s init", name);
      if (siv && !enc) EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, 16, tag);
      if (siv && more && !EVP_CipherUpdate(c, 0, &m, aad, more)) FAIL("%s aad", name);
      if (enc) {
        if (!EVP_CipherUpdate(c, b, &n, a, len) || n != full) FAIL("%s round %d gave %d for %d", name, r, n, len);
        EVP_CipherFinal_ex(c, ct, &m); if (siv) { EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, 16, tag); mix(tag, 16); }
        guards(name, r, a, full, 0, 0); if (!same) guards(name, r, b, full, 1, 0);
        mix(b, full); memcpy(ct, b, full); if (bad) { int k = rnd() % (full * 8); ct[k / 8] ^= 1 << (k & 7); wrong++; }
      } else {
        a = place(0, full, rnd() % 16, 0); b = same ? a : place(1, full, rnd() % 16, 0); memcpy(a, ct, full);
        int ok = EVP_CipherUpdate(c, b, &n, a, full) > 0 && (!siv || EVP_CipherFinal_ex(c, got, &m) > 0);
        guards(name, r, a, full, 0, 0); if (!same) guards(name, r, b, full, 1, 0);
        if (bad ? ok : !ok || n != len || memcmp(b, plain, len)) FAIL("%s round %d: decryption gave %d for %d%s", name, r, n, len, bad ? ", forged" : "");
      }
    }
  }
  printf("%-22s %d %016llx forged %ld\n", name, ROUNDS, (unsigned long long)sum, wrong); fflush(stdout);
  EVP_CIPHER_CTX_free(c); EVP_CIPHER_free(ci);
}
int main(int argc, char **argv) {
  static const char *ciphers[] = {"AES-128-CTR", "AES-192-CTR", "AES-256-CTR", "AES-128-GCM", "AES-192-GCM", "AES-256-GCM", "AES-128-CBC", "AES-192-CBC", "AES-256-CBC",
    "AES-128-XTS", "AES-256-XTS", "ChaCha20", "ChaCha20-Poly1305", "AES-128-ECB", "AES-192-ECB", "AES-256-ECB", "AES-128-CFB", "AES-192-CFB", "AES-256-CFB", "AES-128-OFB", "AES-256-OFB", "AES-256-CFB8", "AES-128-CFB1",
    "AES-128-CBC-CTS", "AES-256-CBC-CTS", "AES-128-CCM", "AES-192-CCM", "AES-256-CCM", "AES-128-OCB", "AES-192-OCB", "AES-256-OCB", "AES-256-GCM-SIV", "AES-192-GCM-SIV", "AES-128-GCM-SIV", "ARIA-256-GCM"};
  static const char *digests[] = {"SHA3-224", "SHA3-256", "SHA3-384", "SHA3-512", "SHAKE128", "SHAKE256", "SHA256", "SHA512"};
  const char *only = argc > 1 && *argv[1] ? argv[1] : 0;
  if (argc > 2) ROUNDS = atoi(argv[2]);
  // Everything OpenSSL loads, before the end of memory is taken.
  { EVP_CIPHER *w = EVP_CIPHER_fetch(0, "AES-128-GCM", 0); EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new(); EVP_CipherInit_ex2(c, w, key, iv, 1, 0); EVP_CIPHER_CTX_free(c); EVP_CIPHER_free(w); }
  edge[0] = edge_end(ROOM + 4 * GUARD); edge[1] = edge_end(ROOM + 4 * GUARD);
  if (edge[1] == edge[0]) FAIL("edges");
#define WANT(n) (!only || strstr(n, only))
  for (size_t i = 0; i < sizeof ciphers / sizeof *ciphers; i++) if (WANT(ciphers[i])) cipher(ciphers[i]);
  for (size_t i = 0; i < sizeof digests / sizeof *digests; i++) if (WANT(digests[i])) digest(digests[i]);
  static const char *wraps[] = {"AES-128-WRAP", "AES-192-WRAP", "AES-256-WRAP", "AES-256-WRAP-PAD", "AES-128-WRAP-INV", "AES-128-SIV", "AES-256-SIV"};
  for (size_t i = 0; i < sizeof wraps / sizeof *wraps; i++) if (WANT(wraps[i])) wrapped(wraps[i]);
  if (WANT("GMAC")) mac("GMAC", "GMAC", "AES-256-GCM");
  if (WANT("CMAC")) mac("CMAC", "CMAC", "AES-256-CBC");
  if (WANT("KMAC256")) mac("KMAC256", "KMAC256", 0);
  fprintf(stderr, "%ld outputs ended where memory ends\n", atedge);
  return 0;
}
