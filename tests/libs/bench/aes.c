// Speeds of every AES mode for whole messages of 16 bytes to 1 MB, each with its own key: key schedule, IV, data and tag. bench/aes [<name part>]
// Each is timed in many samples of a millisecond or one message, since the clock of the host has steps of 30 us, and the one that a twentieth of them beat is printed: what other programs do to the clock falls away.
#include <stdio.h>
#include <string.h>
#include <openssl/core_names.h>
#include <openssl/evp.h>
#include "bench.h"
#define MAX (1 << 20)
static unsigned char in[MAX + 64], out[MAX + 64], key[64] = {1, 2, 3}, iv[16] = {4, 5}, tag[16];
static const int sizes[] = {16, 1024, 16384, MAX};
static const char *part;
#define SAMPLES 4000
static double took[SAMPLES];
#define FAST(label, bytes, ...) do { long reps = 1; double a, end; int n_ = 0; \
  for (;; reps *= 2) { a = now(); for (long i = 0; i < reps; i++) { __VA_ARGS__; } if (now() - a > 1e-3) break; } \
  for (end = now() + 0.05; now() < end;) { __VA_ARGS__; } \
  for (end = now() + 0.4; n_ < SAMPLES && now() < end; n_++) { a = now(); for (long i = 0; i < reps; i++) { __VA_ARGS__; } took[n_] = now() - a; } \
  qsort(took, n_, sizeof *took, cmp_d); printf("%-24s %12.1f MB/s\n", label, (bytes) / 1e6 * reps / took[n_ / 20]); fflush(stdout); } while (0)
static int want(const char *label) { return !part || strstr(label, part); }
static void must(int ok, const char *label) { if (ok <= 0) { printf("%s failed\n", label); exit(1); } }
static void message(EVP_CIPHER_CTX *c, const char *name, int enc, int len) {
  int n, aead = strstr(name, "GCM") || strstr(name, "CCM") || strstr(name, "OCB"), ccm = !!strstr(name, "CCM");
  key[5]++;
  if (ccm) { must(EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_IVLEN, 12, 0), name); must(EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, 16, enc ? 0 : tag), name); }
  must(EVP_CipherInit_ex2(c, 0, key, iv, enc, 0), name);
  if (ccm) must(EVP_CipherUpdate(c, 0, &n, 0, len), name);
  must(EVP_CipherUpdate(c, out, &n, in, len), name);
  if (aead && enc) { must(EVP_CipherFinal_ex(c, out + n, &n), name); must(EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, 16, tag), name); }
}
static void cipher(const char *name, int enc) {
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, name, 0); EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new(); char label[80];
  must(ci != 0, name); must(EVP_CipherInit_ex2(c, ci, 0, 0, enc, 0), name); EVP_CIPHER_CTX_set_padding(c, 0);
  for (int s = 0; s < 4; s++) {
    int len = sizes[s]; snprintf(label, sizeof label, "%s %s %d", name, enc ? "in" : "out", len);
    if (want(label)) FAST(label, len, message(c, name, enc, len));
  }
  EVP_CIPHER_CTX_free(c); EVP_CIPHER_free(ci);
}
static void cmac(void) {
  EVP_MAC *m = EVP_MAC_fetch(0, "CMAC", 0); EVP_MAC_CTX *c = EVP_MAC_CTX_new(m); size_t n; char label[80];
  OSSL_PARAM p[2] = {OSSL_PARAM_construct_utf8_string("cipher", (char *)"AES-256-CBC", 0), OSSL_PARAM_construct_end()};
  must(EVP_MAC_CTX_set_params(c, p), "CMAC");
  for (int s = 0; s < 4; s++) {
    int len = sizes[s]; snprintf(label, sizeof label, "AES-256-CMAC %d", len);
    if (want(label)) FAST(label, len, { key[5]++; must(EVP_MAC_init(c, key, 32, 0) && EVP_MAC_update(c, in, len) && EVP_MAC_final(c, tag, &n, 16), "CMAC"); });
  }
}
static void wrap(void) {
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, "AES-256-WRAP", 0); EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new(); int n;
  EVP_CIPHER_CTX_set_flags(c, EVP_CIPHER_CTX_FLAG_WRAP_ALLOW); must(EVP_CipherInit_ex2(c, ci, 0, 0, 1, 0), "wrap");
  if (want("AES-256-WRAP 1024")) FAST("AES-256-WRAP 1024", 1024, { key[5]++; int m = EVP_CipherInit_ex2(c, 0, key, 0, 1, 0); must(m, "wrap"); must(EVP_CipherUpdate(c, out, &n, in, 1024), "wrap"); });
}
int main(int argc, char **argv) {
  part = argc > 1 && *argv[1] ? argv[1] : 0;
  for (int i = 0; i < MAX; i++) in[i] = i * 31;
  static const struct { const char *name; int both; } modes[] = {{"AES-128-GCM", 1}, {"AES-256-GCM", 1}, {"AES-256-CTR", 0}, {"AES-128-CBC", 1}, {"AES-256-CBC", 1}, {"AES-256-ECB", 1}, {"AES-256-CFB", 1},
    {"AES-256-CFB8", 0}, {"AES-256-OFB", 0}, {"AES-256-CCM", 0}, {"AES-256-OCB", 1}, {"AES-256-GCM-SIV", 0}, {"AES-256-XTS", 1}};
  for (size_t i = 0; i < sizeof modes / sizeof *modes; i++) for (int enc = 1; enc >= !modes[i].both; enc--) cipher(modes[i].name, enc);
  cmac(); wrap();
  return 0;
}
