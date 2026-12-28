#include <stdio.h>
#include <string.h>
#include "llhttp.h"
static int out(llhttp_t *p, const char *at, size_t n) { printf("  %s [%.*s]\n", (const char *)p->data, (int)n, at); return 0; }
static int url(llhttp_t *p, const char *at, size_t n) { p->data = "url"; return out(p, at, n); }
static int field(llhttp_t *p, const char *at, size_t n) { p->data = "field"; return out(p, at, n); }
static int value(llhttp_t *p, const char *at, size_t n) { p->data = "value"; return out(p, at, n); }
static int body(llhttp_t *p, const char *at, size_t n) { p->data = "body"; return out(p, at, n); }
static int complete(llhttp_t *p) { printf("  complete %s\n", llhttp_method_name(llhttp_get_method(p))); return 0; }
int main(void) {
  llhttp_t p;
  llhttp_settings_t s;
  llhttp_settings_init(&s);
  s.on_url = url; s.on_header_field = field; s.on_header_value = value; s.on_body = body; s.on_message_complete = complete;
  const char *ok = "POST /a?b=1 HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n0\r\n\r\nGET / HTTP/1.1\r\n\r\n";
  llhttp_init(&p, HTTP_REQUEST, &s);
  printf("%s\n", llhttp_errno_name(llhttp_execute(&p, ok, strlen(ok))));
  llhttp_init(&p, HTTP_REQUEST, &s);
  const char *bad = "GET / HTTP/1.1\r\nContent-Length: 1\r\nContent-Length: 2\r\n\r\n";
  printf("%s\n", llhttp_errno_name(llhttp_execute(&p, bad, strlen(bad))));
  return 0;
}
