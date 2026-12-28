// A c-ares lookup against a DNS server of the program's own, on the loopback.
#include <arpa/inet.h>
#include <netinet/in.h>
#include <pthread.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>
#include "ares.h"
static int server_fd;
static void *serve(void *arg) {
  unsigned char q[512];
  struct sockaddr_in from;
  socklen_t len = sizeof from;
  ssize_t n = recvfrom(server_fd, q, sizeof q, 0, (struct sockaddr *)&from, &len);
  if (n < 17) return 0;
  size_t end = 12;
  while (end < (size_t)n && q[end]) end += q[end] + 1;
  end += 5;
  int type = q[end - 3];
  unsigned char a[512];
  memcpy(a, q, end);
  a[2] = 0x81; a[3] = 0x80; a[7] = type == 1; a[9] = 0; a[11] = 0;
  if (type == 1) {
    static const unsigned char rr[] = {0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, 192, 0, 2, 7};
    memcpy(a + end, rr, sizeof rr);
    end += sizeof rr;
  }
  sendto(server_fd, a, end, 0, (struct sockaddr *)&from, len);
  return 0;
}
static void done(void *arg, int status, int timeouts, struct ares_addrinfo *r) {
  if (status != ARES_SUCCESS) { printf("lookup: %s\n", ares_strerror(status)); return; }
  for (struct ares_addrinfo_node *n = r->nodes; n; n = n->ai_next) {
    char ip[64];
    inet_ntop(n->ai_family, &((struct sockaddr_in *)n->ai_addr)->sin_addr, ip, sizeof ip);
    printf("example.test is %s\n", ip);
  }
  ares_freeaddrinfo(r);
}
int main(void) {
  struct sockaddr_in addr = {.sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK)};
  server_fd = socket(AF_INET, SOCK_DGRAM, 0);
  socklen_t len = sizeof addr;
  if (bind(server_fd, (struct sockaddr *)&addr, len) || getsockname(server_fd, (struct sockaddr *)&addr, &len)) { perror("bind"); return 1; }
  pthread_t t;
  pthread_create(&t, 0, serve, 0);
  ares_library_init(ARES_LIB_INIT_ALL);
  ares_channel_t *ch;
  struct ares_options o = {0};
  o.evsys = ARES_EVSYS_DEFAULT;
  if (ares_init_options(&ch, &o, ARES_OPT_EVENT_THREAD) != ARES_SUCCESS) { puts("init failed"); return 2; }
  char server[64];
  snprintf(server, sizeof server, "127.0.0.1:%d", ntohs(addr.sin_port));
  ares_set_servers_ports_csv(ch, server);
  struct ares_addrinfo_hints h = {.ai_family = AF_INET};
  ares_getaddrinfo(ch, "example.test", 0, &h, done, 0);
  ares_queue_wait_empty(ch, 10000);
  ares_destroy(ch);
  pthread_join(t, 0);
  printf("c-ares %s\n", ares_version(0));
  return 0;
}
