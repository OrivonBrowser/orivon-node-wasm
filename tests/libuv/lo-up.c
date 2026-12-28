/* lo-up <program> args: brings loopback up in this network namespace, then becomes the program. */
#include <net/if.h>
#include <stdio.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <unistd.h>

int main(int argc, char** argv) {
  struct ifreq r;
  int fd = socket(AF_INET, SOCK_DGRAM, 0);
  memset(&r, 0, sizeof(r));
  strcpy(r.ifr_name, "lo");
  r.ifr_flags = IFF_UP | IFF_RUNNING;
  if (fd < 0 || ioctl(fd, SIOCSIFFLAGS, &r)) perror("lo-up");
  close(fd);
  execvp(argv[1], argv + 1);
  perror(argv[1]);
  return 127;
}
