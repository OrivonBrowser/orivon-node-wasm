// A request and its answer between a client and a server session, the bytes carried in memory.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "nghttp2/nghttp2.h"
#define NV(n, v) {(uint8_t *)n, (uint8_t *)v, strlen(n), strlen(v), NGHTTP2_NV_FLAG_NONE}
static int done;
static nghttp2_ssize read_body(nghttp2_session *s, int32_t id, uint8_t *buf, size_t len, uint32_t *flags, nghttp2_data_source *src, void *u) {
  memcpy(buf, "hello h2", 8);
  *flags |= NGHTTP2_DATA_FLAG_EOF;
  return 8;
}
static int on_header(nghttp2_session *s, const nghttp2_frame *f, const uint8_t *n, size_t nl, const uint8_t *v, size_t vl, uint8_t fl, void *u) {
  printf("%s header %s: %s\n", (const char *)u, n, v);
  return 0;
}
static int on_chunk(nghttp2_session *s, uint8_t fl, int32_t id, const uint8_t *d, size_t l, void *u) {
  printf("%s data %.*s\n", (const char *)u, (int)l, d);
  return 0;
}
static int on_frame(nghttp2_session *s, const nghttp2_frame *f, void *u) {
  if (!strcmp(u, "server") && f->hd.type == NGHTTP2_HEADERS && (f->hd.flags & NGHTTP2_FLAG_END_STREAM)) {
    nghttp2_nv nv[] = {NV(":status", "200")};
    nghttp2_data_provider2 body = {.read_callback = read_body};
    nghttp2_submit_response2(s, f->hd.stream_id, nv, 1, &body);
  }
  if (!strcmp(u, "client") && f->hd.type == NGHTTP2_DATA && (f->hd.flags & NGHTTP2_FLAG_END_STREAM)) done = 1;
  return 0;
}
static int pump(nghttp2_session *a, nghttp2_session *b) {
  int moved = 0;
  const uint8_t *p;
  nghttp2_ssize n;
  while ((n = nghttp2_session_mem_send2(a, &p)) > 0) {
    if (nghttp2_session_mem_recv2(b, p, n) != n) exit(2);
    moved = 1;
  }
  return moved;
}
int main(void) {
  nghttp2_session_callbacks *cb;
  nghttp2_session_callbacks_new(&cb);
  nghttp2_session_callbacks_set_on_header_callback(cb, on_header);
  nghttp2_session_callbacks_set_on_data_chunk_recv_callback(cb, on_chunk);
  nghttp2_session_callbacks_set_on_frame_recv_callback(cb, on_frame);
  nghttp2_session *c, *s;
  nghttp2_session_client_new(&c, cb, "client");
  nghttp2_session_server_new(&s, cb, "server");
  nghttp2_submit_settings(c, 0, 0, 0);
  nghttp2_submit_settings(s, 0, 0, 0);
  nghttp2_nv nv[] = {NV(":method", "GET"), NV(":scheme", "https"), NV(":authority", "x"), NV(":path", "/p")};
  nghttp2_submit_request2(c, 0, nv, 4, 0, 0);
  while (pump(c, s) | pump(s, c)) {}
  printf("%s %s\n", nghttp2_version(0)->version_str, done ? "exchange done" : "NOT done");
  return !done;
}
