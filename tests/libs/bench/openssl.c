// Speeds of OpenSSL: bench/run.sh openssl
#include <string.h>
#include <openssl/evp.h>
#include <openssl/pem.h>
#include "keys.h"
#include "bench.h"
#define N 16384
static unsigned char in[N + 64], out[N + 64], key[64] = {1, 2, 3}, iv[16] = {4, 5}, tag[16];
static void cipher(const char *name, const char *label, int enc, int aead) {
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, name, 0);
  EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new();
  int n;
  EVP_CipherInit_ex2(c, ci, key, iv, enc, 0);
  EVP_CIPHER_CTX_set_padding(c, 0);
  BENCH(label, "MB/s", N / 1e6, { EVP_CipherInit_ex2(c, 0, 0, iv, enc, 0); EVP_CipherUpdate(c, out, &n, in, N); if (aead && enc) { EVP_CipherFinal_ex(c, out, &n); EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, 16, tag); } });
  EVP_CIPHER_CTX_free(c);
  EVP_CIPHER_free(ci);
}
static void digest(const char *name) {
  EVP_MD *md = EVP_MD_fetch(0, name, 0);
  unsigned char d[64];
  unsigned len;
  BENCH(name, "MB/s", N / 1e6, EVP_Digest(in, N, d, &len, md, 0));
  EVP_MD_free(md);
}
static void sig(const char *label, const char *pem, const char *md) {
  BIO *b = BIO_new_mem_buf(pem, -1);
  EVP_PKEY *k = PEM_read_bio_PrivateKey(b, 0, 0, 0);
  unsigned char s[512];
  size_t n;
  char name[64];
  EVP_MD_CTX *c = EVP_MD_CTX_new();
  snprintf(name, sizeof name, "%s sign", label);
  BENCH(name, "/s", 1, { n = sizeof s; EVP_MD_CTX_reset(c); EVP_DigestSignInit_ex(c, 0, md, 0, 0, k, 0); EVP_DigestSign(c, s, &n, in, 40); });
  snprintf(name, sizeof name, "%s verify", label);
  BENCH(name, "/s", 1, { EVP_MD_CTX_reset(c); EVP_DigestVerifyInit_ex(c, 0, md, 0, 0, k, 0); if (EVP_DigestVerify(c, s, n, in, 40) != 1) exit(3); });
}
static void exchange(const char *label, const char *type) {
  EVP_PKEY *a = strcmp(type, "X25519") ? EVP_PKEY_Q_keygen(0, 0, "EC", type) : EVP_PKEY_Q_keygen(0, 0, type);
  EVP_PKEY *b = strcmp(type, "X25519") ? EVP_PKEY_Q_keygen(0, 0, "EC", type) : EVP_PKEY_Q_keygen(0, 0, type);
  unsigned char secret[133];
  size_t len;
  BENCH(label, "/s", 1, { EVP_PKEY_CTX *c = EVP_PKEY_CTX_new(a, 0); len = sizeof secret; if (EVP_PKEY_derive_init(c) != 1 || EVP_PKEY_derive_set_peer(c, b) != 1 || EVP_PKEY_derive(c, secret, &len) != 1) exit(4); EVP_PKEY_CTX_free(c); });
  EVP_PKEY_free(a);
  EVP_PKEY_free(b);
}
int main(int argc, char **argv) {
  only = argc > 1 ? argv[1] : 0;
  for (int i = 0; i < N; i++) in[i] = i * 31;
  cipher("aes-256-gcm", "aes-256-gcm", 1, 1);
  cipher("aes-128-gcm", "aes-128-gcm", 1, 1);
  cipher("aes-256-ctr", "aes-256-ctr", 1, 0);
  cipher("aes-256-cbc", "aes-256-cbc encrypt", 1, 0);
  cipher("aes-256-cbc", "aes-256-cbc decrypt", 0, 0);
  cipher("aes-256-xts", "aes-256-xts", 1, 0);
  cipher("chacha20", "chacha20", 1, 0);
  cipher("chacha20-poly1305", "chacha20-poly1305", 1, 1);
  digest("sha1");
  digest("sha256");
  digest("sha512");
  digest("sha3-256");
  sig("rsa-2048", rsa_pem, "sha256");
  sig("ecdsa-p256", ec_pem, "sha256");
  sig("ed25519", ed_pem, 0);
  exchange("ecdh x25519", "X25519");
  exchange("ecdh p-256", "P-256");
  exchange("ecdh p-384", "P-384");
  return 0;
}
