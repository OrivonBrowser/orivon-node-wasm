// After a context is freed: does its key, a round key as FIPS 197 has it, as AES_KEY holds it or as bit planes, GHASH's H or the first tweak of XTS still lie anywhere in memory?
// WebAssembly shows a program all of its memory, so this looks at every byte. The caller's own copies are wiped or masked first.
#include <stdio.h>
#include <string.h>
#include <openssl/evp.h>
#include <openssl/aes.h>
#include <openssl/bn.h>
#include <openssl/crypto.h>
#include "../rounds.h"
static unsigned char mask[9][128]; static size_t len[9]; static const char *what[9]; static int count;
static unsigned char data[3000], out[3100], iv[16];
static void keep(const char *name, unsigned char *p, size_t n) { for (size_t i = 0; i < n; i++) mask[count][i] = p[i] ^ 0x5c; len[count] = n; what[count++] = name; OPENSSL_cleanse(p, n); }
static int look(const char *title) {
  const unsigned char *end = (const unsigned char *)(__builtin_wasm_memory_size(0) * 65536); int bad = 0;
  for (int k = 0; k < count; k++) for (const unsigned char *p = (const unsigned char *)1024; p + len[k] <= end; p++) {
    if ((p[0] ^ 0x5c) != mask[k][0]) continue;
    size_t i = 1; while (i < len[k] && (p[i] ^ 0x5c) == mask[k][i]) i++;
    if (i == len[k]) { int here = 0; printf("%-28s LEFT: %s at %p, the stack is at %p\n", title, what[k], (void *)p, (void *)&here); bad = 1; }
  }
  if (!bad) printf("%-28s nothing left of %d things looked for\n", title, count);
  count = 0; return bad;
}
// The key schedule as FIPS 197 writes it: how the library lays out its own is no concern of this test. Its tables tell nothing but the keys of this program.
static unsigned char mul(unsigned char a, unsigned char b) { unsigned char r = 0; for (; b; b >>= 1, a = a << 1 ^ (a >> 7) * 0x1b) if (b & 1) r ^= a; return r; }
static unsigned char sub(unsigned char a) { unsigned char i = 0, r = 0x63; if (a) while (mul(a, ++i) != 1); for (int k = 0; k < 5; k++) r ^= (unsigned char)(i << k | i >> (8 - k)); return r; }
static void schedule(const unsigned char *key, int nk, unsigned char w[15][16]) {
  unsigned char *p = w[0], rcon = 1; memcpy(p, key, 4 * nk);
  for (int i = nk; i < 4 * (nk + 7); i++) {
    unsigned char t[4]; memcpy(t, p + 4 * i - 4, 4);
    if (i % nk == 0) { unsigned char u = t[0]; t[0] = sub(t[1]) ^ rcon; t[1] = sub(t[2]); t[2] = sub(t[3]); t[3] = sub(u); rcon = mul(rcon, 2); } else if (nk == 8 && i % nk == 4) for (int k = 0; k < 4; k++) t[k] = sub(t[k]);
    for (int k = 0; k < 4; k++) p[4 * i + k] = p[4 * (i - nk) + k] ^ t[k];
  }
}
static void planes(const char *name, const unsigned char *k) { unsigned char v[128]; for (int b = 0; b < 8; b++) for (int i = 0; i < 16; i++) v[b * 16 + i] = k[i] >> b & 1 ? 0xff : 0; keep(name, v, 128); }
static __attribute__((noinline)) void use(const char *name, int enc, int bits, int n) {
  unsigned char key[64], w[15][16], d[16], h[16] = {0}, tag[16] = {0}; AES_KEY k; int m, rounds = bits / 32 + 6, wrap = !!strstr(name, "WRAP"), back = !enc && (strstr(name, "CBC") || strstr(name, "ECB") || strstr(name, "XTS") || strstr(name, "OCB") || wrap);
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, name, 0); fill(key, 64); EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new(); EVP_CIPHER_CTX_set_flags(c, EVP_CIPHER_CTX_FLAG_WRAP_ALLOW); EVP_CipherInit_ex2(c, ci, 0, 0, enc, 0);
  if (strstr(name, "CCM") || (!enc && (strstr(name, "SIV") || strstr(name, "OCB")))) EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, 16, enc ? 0 : tag);
  if (!ci || !EVP_CipherInit_ex2(c, 0, key, iv, enc, 0)) { printf("%s cannot be used\n", name); exit(2); }
  EVP_CIPHER_CTX_set_padding(c, 0);
  if (strstr(name, "CCM")) EVP_CipherUpdate(c, 0, &m, 0, n);
  if (!EVP_CipherUpdate(c, out, &m, data, n) && (enc || !(wrap || strstr(name, "CCM")))) { printf("%s refuses %d bytes\n", name, n); exit(2); }
  EVP_CipherFinal_ex(c, out + n + 16, &m); EVP_CIPHER_CTX_free(c); EVP_CIPHER_free(ci);
  schedule(key, bits / 32, w);
  AES_set_encrypt_key(key, bits, &k); AES_encrypt(h, h, &k); keep("a row of AES_KEY", (unsigned char *)(k.rd_key + 20), 16);
  if (strstr(name, "GCM")) { unsigned char r[16]; for (int i = 0; i < 16; i++) r[i] = h[7 - i % 8 + (i & 8)]; keep("GHASH key", r, 16); } OPENSSL_cleanse(h, 16);
  if (strstr(name, "XTS")) { AES_set_encrypt_key(key + bits / 8, bits, &k); AES_encrypt(iv, h, &k); keep("the tweak of XTS", h, 16); }
  if (back) {
    AES_set_decrypt_key(key, bits, &k); keep("a row of AES_KEY, decrypting", (unsigned char *)(k.rd_key + 20), 16);
    for (int i = 0; i < 16; i++) { const unsigned char *q = w[rounds - 1] + (i & 12); d[i] = mul(q[i & 3], 14) ^ mul(q[(i + 1) & 3], 11) ^ mul(q[(i + 2) & 3], 13) ^ mul(q[(i + 3) & 3], 9); }
    planes("bit planes, decrypting", d); keep("a round key, decrypting", d, 16);
  }
  planes("bit planes of round key 1", w[1]); keep("round key 5", w[5], 16); OPENSSL_cleanse(w, sizeof w); OPENSSL_cleanse(&k, sizeof k); keep("the key", key, 16);
}
static __attribute__((noinline)) void deep(void) { volatile unsigned char b[60000]; for (size_t i = 0; i < sizeof b; i++) b[i] = 1; }
int main(void) {
  static const struct { const char *n; int bits; } t[] = {{"AES-256-CTR", 256}, {"AES-128-GCM", 128}, {"AES-128-CBC", 128}, {"AES-256-ECB", 256}, {"AES-128-CFB", 128}, {"AES-256-OFB", 256}, {"AES-128-XTS", 128}, {"AES-256-XTS", 256}, {"AES-256-CCM", 256},
    {"AES-128-OCB", 128}, {"AES-256-GCM-SIV", 256}, {"AES-256-WRAP", 256}};
  int bad = 0; seed("wiped"); fill(data, sizeof data); fill(iv, 16);
  // Both ways, long enough for batches of eight and short enough for single blocks; XTS steals from its last block.
  for (size_t i = 0; i < sizeof t / sizeof *t; i++) for (int w = 0; w < 4; w++) { int n = (w & 2 ? 48 : 1008) + (strstr(t[i].n, "XTS") ? 9 : 0); use(t[i].n, w & 1, t[i].bits, n); char name[60]; snprintf(name, sizeof name, "%s %s %d", t[i].n, w & 1 ? "in" : "out", n); bad |= look(name); }
  // The search finds what is there.
  { static unsigned char plant[16]; fill(plant, 16); unsigned char copy[16]; memcpy(copy, plant, 16); keep("a planted key", copy, 16); bad |= !look("control"); }
  (void)deep; return bad;
}
