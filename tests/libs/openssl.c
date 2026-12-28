// Digests, signatures, AEAD ciphers and a TLS handshake over a real socket.
#include <arpa/inet.h>
#include <netinet/in.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>
#include <openssl/err.h>
#include <openssl/evp.h>
#include <openssl/pem.h>
#include <openssl/provider.h>
#include <openssl/ssl.h>
#include "keys.h"
#define CHECK(x) do { if (!(x)) { printf("failed at line %d: %s\n", __LINE__, #x); ERR_print_errors_fp(stdout); exit(1); } } while (0)
static void hex(const char *name, const unsigned char *p, size_t n) {
  printf("%s ", name);
  for (size_t i = 0; i < n; i++) printf("%02x", p[i]);
  puts("");
}
static const unsigned char msg[] = "node in a tab: the same bytes everywhere";
static EVP_PKEY *key(const char *pem) {
  BIO *b = BIO_new_mem_buf(pem, -1);
  EVP_PKEY *k = PEM_read_bio_PrivateKey(b, 0, 0, 0);
  BIO_free(b);
  CHECK(k);
  return k;
}
static void sign(const char *name, const char *pem, const char *md, int show) {
  EVP_PKEY *k = key(pem);
  unsigned char sig[512];
  size_t n = sizeof sig;
  EVP_MD_CTX *c = EVP_MD_CTX_new();
  CHECK(EVP_DigestSignInit_ex(c, 0, md, 0, 0, k, 0) == 1);
  CHECK(EVP_DigestSign(c, sig, &n, msg, sizeof msg) == 1);
  if (show) hex(name, sig, n);
  EVP_MD_CTX_reset(c);
  CHECK(EVP_DigestVerifyInit_ex(c, 0, md, 0, 0, k, 0) == 1);
  printf("%s verifies %d", name, EVP_DigestVerify(c, sig, n, msg, sizeof msg));
  sig[n / 2] ^= 1;
  EVP_MD_CTX_reset(c);
  CHECK(EVP_DigestVerifyInit_ex(c, 0, md, 0, 0, k, 0) == 1);
  printf(", altered %d\n", EVP_DigestVerify(c, sig, n, msg, sizeof msg) == 1);
  ERR_clear_error();
  EVP_MD_CTX_free(c);
  EVP_PKEY_free(k);
}
static void aead(const char *name) {
  unsigned char k[32] = {1, 2, 3}, iv[12] = {4, 5}, out[128], tag[16], back[128];
  int n, m;
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, name, 0);
  CHECK(ci);
  EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new();
  CHECK(EVP_EncryptInit_ex2(c, ci, k, iv, 0) && EVP_EncryptUpdate(c, out, &n, msg, sizeof msg) && EVP_EncryptFinal_ex(c, out + n, &m));
  CHECK(EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, 16, tag));
  hex(name, out, n);
  hex("  tag", tag, 16);
  CHECK(EVP_DecryptInit_ex2(c, ci, k, iv, 0) && EVP_DecryptUpdate(c, back, &m, out, n));
  CHECK(EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, 16, tag));
  printf("  opens %d\n", EVP_DecryptFinal_ex(c, back + m, &n) == 1 && !memcmp(back, msg, sizeof msg));
  EVP_CIPHER_CTX_free(c);
  EVP_CIPHER_free(ci);
}
static int listener;
static void *server(void *ctx) {
  int fd = accept(listener, 0, 0);
  CHECK(fd >= 0);
  SSL *s = SSL_new(ctx);
  SSL_set_fd(s, fd);
  CHECK(SSL_accept(s) == 1);
  char buf[64];
  int n = SSL_read(s, buf, sizeof buf);
  CHECK(n > 0);
  SSL_write(s, buf, n);
  SSL_shutdown(s);
  SSL_free(s);
  close(fd);
  return 0;
}
static void tls(int version, const char *group) {
  SSL_CTX *sc = SSL_CTX_new(TLS_server_method()), *cc = SSL_CTX_new(TLS_client_method());
  BIO *b = BIO_new_mem_buf(cert_pem, -1);
  X509 *cert = PEM_read_bio_X509(b, 0, 0, 0);
  EVP_PKEY *k = key(ec_pem);
  CHECK(SSL_CTX_use_certificate(sc, cert) == 1 && SSL_CTX_use_PrivateKey(sc, k) == 1);
  CHECK(X509_STORE_add_cert(SSL_CTX_get_cert_store(cc), cert) == 1);
  SSL_CTX_set_verify(cc, SSL_VERIFY_PEER, 0);
  SSL_CTX_set_min_proto_version(cc, version);
  SSL_CTX_set_max_proto_version(cc, version);
  struct sockaddr_in a = {.sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK)};
  socklen_t len = sizeof a;
  listener = socket(AF_INET, SOCK_STREAM, 0);
  CHECK(!bind(listener, (void *)&a, len) && !listen(listener, 1) && !getsockname(listener, (void *)&a, &len));
  pthread_t t;
  pthread_create(&t, 0, server, sc);
  int fd = socket(AF_INET, SOCK_STREAM, 0);
  CHECK(!connect(fd, (void *)&a, len));
  SSL *s = SSL_new(cc);
  SSL_set_fd(s, fd);
  CHECK(SSL_set1_groups_list(s, group) == 1 && SSL_set1_dnsname(s, "localhost") == 1);
  CHECK(SSL_connect(s) == 1);
  char buf[64] = {0};
  CHECK(SSL_write(s, "over tls", 8) == 8 && SSL_read(s, buf, sizeof buf) == 8);
  printf("%s %s %s verify %ld echo [%s]\n", SSL_get_version(s), SSL_get_cipher_name(s), SSL_get0_group_name(s), SSL_get_verify_result(s), buf);
  pthread_join(t, 0);
  SSL_free(s);
  close(fd);
  close(listener);
  SSL_CTX_free(sc);
  SSL_CTX_free(cc);
  X509_free(cert);
  EVP_PKEY_free(k);
  BIO_free(b);
}
int main(void) {
  printf("%s\n", OpenSSL_version(OPENSSL_VERSION));
  CHECK(OSSL_PROVIDER_load(0, "default"));
  static const char *mds[] = {"md5", "sha1", "sha224", "sha256", "sha384", "sha512", "sha512-224", "sha512-256",
    "sha3-224", "sha3-256", "sha3-384", "sha3-512", "shake128", "shake256", "blake2s256", "blake2b512", "ripemd160", "sm3", "md5-sha1"};
  static unsigned char big[1 << 20];
  for (size_t i = 0; i < sizeof big; i++) big[i] = i * 31;
  for (size_t i = 0; i < sizeof mds / sizeof *mds; i++) {
    unsigned char d[64];
    size_t n = 0;
    EVP_MD *md = EVP_MD_fetch(0, mds[i], 0);
    CHECK(md);
    EVP_MD_CTX *c = EVP_MD_CTX_new();
    unsigned int len = 0;
    int xof = !strncmp(mds[i], "shake", 5);
    CHECK(EVP_DigestInit_ex2(c, md, 0) && EVP_DigestUpdate(c, big, sizeof big));
    if (xof) CHECK(EVP_DigestFinalXOF(c, d, n = 32)); else { CHECK(EVP_DigestFinal_ex(c, d, &len)); n = len; }
    hex(mds[i], d, n);
    EVP_MD_CTX_free(c);
    EVP_MD_free(md);
  }
  sign("rsa-sha256", rsa_pem, "sha256", 1);
  sign("ecdsa-p256", ec_pem, "sha256", 0);
  sign("ed25519", ed_pem, 0, 1);
  aead("aes-256-gcm");
  aead("chacha20-poly1305");
  static const char *fresh[] = {"ML-KEM-768", "ML-DSA-65", "X25519", "X448"};
  for (int i = 0; i < 4; i++) {
    EVP_PKEY *k = EVP_PKEY_Q_keygen(0, 0, fresh[i]);
    printf("%s keygen %d\n", fresh[i], k != 0);
    EVP_PKEY_free(k);
  }
  tls(TLS1_3_VERSION, "X25519MLKEM768");
  tls(TLS1_3_VERSION, "P-256");
  tls(TLS1_2_VERSION, "X25519:P-256");
  return 0;
}
