// A QUIC handshake and a stream between an ngtcp2 client and server whose datagrams are carried in memory, then an HTTP/3 request over nghttp3.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <openssl/pem.h>
#include <openssl/rand.h>
#include <openssl/ssl.h>
#include <ngtcp2/ngtcp2.h>
#include <ngtcp2/ngtcp2_crypto.h>
#include <ngtcp2/ngtcp2_crypto_ossl.h>
#include <nghttp3/nghttp3.h>
#include "keys.h"
#define CHECK(x) do { if (!(x)) { printf("failed at line %d: %s\n", __LINE__, #x); exit(1); } } while (0)

static ngtcp2_tstamp now = 1000000000u;
typedef struct {
  ngtcp2_conn *conn;
  SSL *ssl;
  ngtcp2_crypto_ossl_ctx *ossl;
  ngtcp2_crypto_conn_ref ref;
  struct sockaddr_in me, peer;
  int done;
  char got[64];
  size_t len;
} Side;
static Side cli, srv;

static ngtcp2_conn *get_conn(ngtcp2_crypto_conn_ref *r) { return ((Side *)r->user_data)->conn; }
static void rnd(uint8_t *d, size_t n, const ngtcp2_rand_ctx *c) { (void)c; RAND_bytes(d, (int)n); }
static int new_cid(ngtcp2_conn *c, ngtcp2_cid *cid, uint8_t *token, size_t len, void *u) {
  RAND_bytes(cid->data, (int)len);
  cid->datalen = len;
  RAND_bytes(token, NGTCP2_STATELESS_RESET_TOKENLEN);
  return 0;
}
static int completed(ngtcp2_conn *c, void *u) { ((Side *)u)->done = 1; return 0; }
static int stream_data(ngtcp2_conn *c, uint32_t flags, int64_t id, uint64_t off, const uint8_t *d, size_t n, void *u, void *su) {
  Side *s = u;
  CHECK(s->len + n < sizeof s->got);
  memcpy(s->got + s->len, d, n);
  s->len += n;
  return 0;
}
static int alpn(SSL *ssl, const unsigned char **out, unsigned char *outlen, const unsigned char *in, unsigned int inlen, void *arg) {
  static const unsigned char h3[] = "h3";
  *out = h3;
  *outlen = 2;
  return SSL_TLSEXT_ERR_OK;
}

static ngtcp2_path path(Side *s) {
  ngtcp2_path p = {{(ngtcp2_sockaddr *)&s->me, sizeof s->me}, {(ngtcp2_sockaddr *)&s->peer, sizeof s->peer}, 0};
  return p;
}

static int transfer(Side *from, Side *to, int64_t stream, const char **text) {
  int moved = 0;
  for (;;) {
    uint8_t buf[1500];
    ngtcp2_path_storage ps;
    ngtcp2_path_storage_zero(&ps);
    ngtcp2_pkt_info pi;
    ngtcp2_vec v = {0, 0};
    ngtcp2_ssize used = -1;
    int write = text && *text && stream >= 0 && ngtcp2_conn_get_handshake_completed(from->conn);
    if (write) { v.base = (uint8_t *)*text; v.len = strlen(*text); }
    ngtcp2_ssize n = ngtcp2_conn_writev_stream(from->conn, &ps.path, &pi, buf, sizeof buf, &used, write ? NGTCP2_WRITE_STREAM_FLAG_FIN : 0, write ? stream : -1, &v, write ? 1 : 0, now);
    CHECK(n >= 0);
    if (write && used >= 0) *text = 0;
    if (n == 0) return moved;
    ngtcp2_path p = path(to);
    int rv = ngtcp2_conn_read_pkt(to->conn, &p, &pi, buf, (size_t)n, now);
    if (rv) { printf("read_pkt: %s\n", ngtcp2_strerror(rv)); exit(1); }
    moved = 1;
    now += 1000000;
  }
}

static ngtcp2_callbacks callbacks(int server) {
  ngtcp2_callbacks cb = {0};
  cb.client_initial = server ? 0 : ngtcp2_crypto_client_initial_cb;
  cb.recv_client_initial = server ? ngtcp2_crypto_recv_client_initial_cb : 0;
  cb.recv_retry = server ? 0 : ngtcp2_crypto_recv_retry_cb;
  cb.recv_crypto_data = ngtcp2_crypto_recv_crypto_data_cb;
  cb.encrypt = ngtcp2_crypto_encrypt_cb;
  cb.decrypt = ngtcp2_crypto_decrypt_cb;
  cb.hp_mask = ngtcp2_crypto_hp_mask_cb;
  cb.update_key = ngtcp2_crypto_update_key_cb;
  cb.delete_crypto_aead_ctx = ngtcp2_crypto_delete_crypto_aead_ctx_cb;
  cb.delete_crypto_cipher_ctx = ngtcp2_crypto_delete_crypto_cipher_ctx_cb;
  cb.get_path_challenge_data = ngtcp2_crypto_get_path_challenge_data_cb;
  cb.version_negotiation = ngtcp2_crypto_version_negotiation_cb;
  cb.rand = rnd;
  cb.get_new_connection_id = new_cid;
  cb.handshake_completed = completed;
  cb.recv_stream_data = stream_data;
  return cb;
}

static void quic(void) {
  SSL_CTX *cc = SSL_CTX_new(TLS_client_method()), *sc = SSL_CTX_new(TLS_server_method());
  SSL_CTX_set_min_proto_version(cc, TLS1_3_VERSION);
  SSL_CTX_set_min_proto_version(sc, TLS1_3_VERSION);
  BIO *b = BIO_new_mem_buf(cert_pem, -1), *k = BIO_new_mem_buf(ec_pem, -1);
  X509 *cert = PEM_read_bio_X509(b, 0, 0, 0);
  CHECK(SSL_CTX_use_certificate(sc, cert) == 1 && SSL_CTX_use_PrivateKey(sc, PEM_read_bio_PrivateKey(k, 0, 0, 0)) == 1);
  X509_STORE_add_cert(SSL_CTX_get_cert_store(cc), cert);
  SSL_CTX_set_verify(cc, SSL_VERIFY_PEER, 0);
  SSL_CTX_set_alpn_select_cb(sc, alpn, 0);
  cli.me.sin_family = srv.me.sin_family = AF_INET;
  cli.me.sin_addr.s_addr = srv.me.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
  cli.me.sin_port = htons(1000);
  srv.me.sin_port = htons(2000);
  cli.peer = srv.me;
  srv.peer = cli.me;
  Side *sides[2] = {&cli, &srv};
  for (int i = 0; i < 2; i++) {
    Side *s = sides[i];
    CHECK(ngtcp2_crypto_ossl_ctx_new(&s->ossl, 0) == 0);
    s->ssl = SSL_new(i ? sc : cc);
    ngtcp2_crypto_ossl_ctx_set_ssl(s->ossl, s->ssl);
    CHECK((i ? ngtcp2_crypto_ossl_configure_server_session(s->ssl) : ngtcp2_crypto_ossl_configure_client_session(s->ssl)) == 0);
    s->ref.get_conn = get_conn;
    s->ref.user_data = s;
    SSL_set_app_data(s->ssl, &s->ref);
    if (i) SSL_set_accept_state(s->ssl);
    else {
      SSL_set_connect_state(s->ssl);
      SSL_set_alpn_protos(s->ssl, (const unsigned char *)"\x02h3", 3);
      SSL_set_tlsext_host_name(s->ssl, "localhost");
      SSL_set1_dnsname(s->ssl, "localhost");
    }
  }
  ngtcp2_settings settings;
  ngtcp2_settings_default(&settings);
  settings.initial_ts = now;
  ngtcp2_transport_params tp;
  ngtcp2_transport_params_default(&tp);
  tp.initial_max_streams_bidi = 8;
  tp.initial_max_streams_uni = 8;
  tp.initial_max_data = 1 << 20;
  tp.initial_max_stream_data_bidi_local = tp.initial_max_stream_data_bidi_remote = tp.initial_max_stream_data_uni = 1 << 18;
  ngtcp2_cid dcid = {18, {1}}, scid = {8, {2}};
  ngtcp2_callbacks cbc = callbacks(0), cbs = callbacks(1);
  ngtcp2_path pc = path(&cli), ps = path(&srv);
  CHECK(ngtcp2_conn_client_new(&cli.conn, &dcid, &scid, &pc, NGTCP2_PROTO_VER_V1, &cbc, &settings, &tp, 0, &cli) == 0);
  ngtcp2_conn_set_tls_native_handle(cli.conn, cli.ossl);
  uint8_t first[1500];
  ngtcp2_path_storage st;
  ngtcp2_path_storage_zero(&st);
  ngtcp2_pkt_info pi;
  ngtcp2_ssize n = ngtcp2_conn_write_pkt(cli.conn, &st.path, &pi, first, sizeof first, now);
  CHECK(n > 0);
  ngtcp2_pkt_hd hd;
  CHECK(ngtcp2_accept(&hd, first, (size_t)n) == 0);
  tp.original_dcid = hd.dcid;
  tp.original_dcid_present = 1;
  ngtcp2_cid sscid = {8, {3}};
  CHECK(ngtcp2_conn_server_new(&srv.conn, &hd.scid, &sscid, &ps, hd.version, &cbs, &settings, &tp, 0, &srv) == 0);
  ngtcp2_conn_set_tls_native_handle(srv.conn, srv.ossl);
  CHECK(ngtcp2_conn_read_pkt(srv.conn, &ps, &pi, first, (size_t)n, now) == 0);
  for (int i = 0; i < 20 && !(cli.done && srv.done); i++) { transfer(&srv, &cli, -1, 0); transfer(&cli, &srv, -1, 0); }
  CHECK(cli.done && srv.done);
  printf("handshake %s %s verify %ld\n", SSL_get_version(cli.ssl), SSL_get_cipher_name(cli.ssl), SSL_get_verify_result(cli.ssl));
  int64_t id;
  CHECK(ngtcp2_conn_open_bidi_stream(cli.conn, &id, 0) == 0);
  const char *text = "hello over quic";
  for (int i = 0; i < 10; i++) { transfer(&cli, &srv, id, &text); transfer(&srv, &cli, -1, 0); }
  printf("server got [%s] on stream %lld\n", srv.got, (long long)id);
}

// HTTP/3: what one side writes of a stream, the other reads.
static int h3_done;
static int h3_header(nghttp3_conn *c, int64_t id, int32_t token, nghttp3_rcbuf *name, nghttp3_rcbuf *value, uint8_t flags, void *u, void *su) {
  nghttp3_vec n = nghttp3_rcbuf_get_buf(name), v = nghttp3_rcbuf_get_buf(value);
  printf("%s header %.*s: %.*s\n", (const char *)u, (int)n.len, n.base, (int)v.len, v.base);
  return 0;
}
static int h3_end(nghttp3_conn *c, int64_t id, void *u, void *su) { h3_done |= !strcmp(u, "server") ? 1 : 2; return 0; }
static int h3_pump(nghttp3_conn *from, nghttp3_conn *to) {
  int moved = 0;
  for (;;) {
    nghttp3_vec vec[16];
    int64_t id = -1;
    int fin = 0;
    nghttp3_ssize n = nghttp3_conn_writev_stream(from, &id, &fin, vec, 16);
    CHECK(n >= 0);
    if (id < 0) return moved;
    size_t total = 0;
    for (int i = 0; i < n; i++) total += vec[i].len;
    uint8_t *all = malloc(total + 1), *at = all;
    for (int i = 0; i < n; i++) { memcpy(at, vec[i].base, vec[i].len); at += vec[i].len; }
    CHECK(nghttp3_conn_read_stream2(to, id, all, total, fin, now) >= 0);
    CHECK(nghttp3_conn_add_write_offset(from, id, total) == 0);
    CHECK(nghttp3_conn_add_ack_offset(from, id, total) == 0);
    free(all);
    if (!total && !fin) return moved;
    moved = 1;
  }
}
#define NV(n, v) {(const uint8_t *)n, (const uint8_t *)v, strlen(n), strlen(v), NGHTTP3_NV_FLAG_NONE}
static void http3(void) {
  nghttp3_callbacks cb = {0};
  cb.recv_header = h3_header;
  cb.end_stream = h3_end;
  nghttp3_settings st;
  nghttp3_settings_default(&st);
  nghttp3_conn *c, *s;
  CHECK(nghttp3_conn_client_new(&c, &cb, &st, 0, "client") == 0 && nghttp3_conn_server_new(&s, &cb, &st, 0, "server") == 0);
  CHECK(nghttp3_conn_bind_control_stream(c, 2) == 0 && nghttp3_conn_bind_qpack_streams(c, 6, 10) == 0);
  CHECK(nghttp3_conn_bind_control_stream(s, 3) == 0 && nghttp3_conn_bind_qpack_streams(s, 7, 11) == 0);
  nghttp3_conn_set_max_client_streams_bidi(s, 8);
  nghttp3_nv req[] = {NV(":method", "GET"), NV(":scheme", "https"), NV(":authority", "x"), NV(":path", "/h3")};
  CHECK(nghttp3_conn_submit_request(c, 0, req, 4, 0, 0) == 0);
  while (h3_pump(c, s) | h3_pump(s, c)) {}
  nghttp3_nv res[] = {NV(":status", "204")};
  CHECK(nghttp3_conn_submit_response(s, 0, res, 1, 0) == 0);
  while (h3_pump(s, c) | h3_pump(c, s)) {}
  printf("http3 %s, ends %d\n", nghttp3_version(0)->version_str, h3_done);
}

int main(void) {
  CHECK(ngtcp2_crypto_ossl_init() == 0);
  printf("ngtcp2 %s\n", ngtcp2_version(0)->version_str);
  quic();
  http3();
  return 0;
}
