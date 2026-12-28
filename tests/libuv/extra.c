/* What libuv's tests need to be linked for Orivon: test-fork.c and test-pipe-close-stdout-read-stdin.c call fork(), which the build with
 * C++ exceptions does not have. They get this one, so the program links and those tests fail, as they must. */
#include <errno.h>
#include <sys/types.h>

pid_t orivon_no_fork(void) {
  errno = ENOSYS;
  return -1;
}
