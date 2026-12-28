// What node:wasi stands on: a preopened folder, a file written, read back and listed through WASI calls.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include "uvwasi.h"
#define OK(x) do { uvwasi_errno_t e = (x); if (e) { printf("line %d: %s\n", __LINE__, uvwasi_embedder_err_code_to_string(e)); exit(1); } } while (0)
int main(void) {
  mkdir("/tmp/node-build-uvwasi", 0700);
  uvwasi_t w;
  uvwasi_options_t o;
  uvwasi_options_init(&o);
  uvwasi_preopen_t dirs[1] = {{"/box", "/tmp/node-build-uvwasi"}};
  o.preopenc = 1;
  o.preopens = dirs;
  o.fd_table_size = 8;
  OK(uvwasi_init(&w, &o));
  uvwasi_fd_t fd;
  uvwasi_rights_t r = UVWASI_RIGHT_FD_READ | UVWASI_RIGHT_FD_WRITE | UVWASI_RIGHT_FD_SEEK;
  OK(uvwasi_path_open(&w, 3, 0, "a.txt", 5, UVWASI_O_CREAT | UVWASI_O_TRUNC, r, r, 0, &fd));
  uvwasi_ciovec_t out = {"through wasi", 12};
  uvwasi_size_t n;
  OK(uvwasi_fd_write(&w, fd, &out, 1, &n));
  uvwasi_filesize_t at;
  OK(uvwasi_fd_seek(&w, fd, 0, UVWASI_WHENCE_SET, &at));
  char buf[64] = {0};
  uvwasi_iovec_t in = {buf, sizeof buf};
  OK(uvwasi_fd_read(&w, fd, &in, 1, &n));
  uvwasi_filestat_t st;
  OK(uvwasi_path_filestat_get(&w, 3, 0, "a.txt", 5, &st));
  printf("wrote and read %u [%s], size %llu, type %u\n", (unsigned)n, buf, (unsigned long long)st.st_size, (unsigned)st.st_filetype);
  uvwasi_timestamp_t t = 0;
  OK(uvwasi_clock_time_get(&w, UVWASI_CLOCK_MONOTONIC, 1, &t));
  printf("clock %d, outside %s\n", t > 0, uvwasi_embedder_err_code_to_string(uvwasi_path_open(&w, 3, 0, "../x", 4, 0, r, r, 0, &fd)));
  uvwasi_destroy(&w);
  unlink("/tmp/node-build-uvwasi/a.txt");
  rmdir("/tmp/node-build-uvwasi");
  return 0;
}
