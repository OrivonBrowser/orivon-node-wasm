#include <string.h>
#include "data.h"
#include "zlib.h"
int main(void) {
  uint8_t *d = data(), *out = malloc(DATA_LEN * 2), *back = malloc(DATA_LEN);
  printf("zlib %s\n", zlibVersion());
  for (int level = 1; level <= 9; level += 4) {
    uLongf n = DATA_LEN * 2, m = DATA_LEN;
    if (compress2(out, &n, d, DATA_LEN, level) != Z_OK) return 1;
    if (uncompress(back, &m, out, n) != Z_OK || m != DATA_LEN || memcmp(back, d, m)) return 2;
    printf("level %d: %lu bytes %016llx round trip ok\n", level, (unsigned long)n, (unsigned long long)fnv(out, n));
  }
  z_stream s = {0};
  deflateInit2(&s, 6, Z_DEFLATED, 31, 8, Z_DEFAULT_STRATEGY);
  s.next_in = d; s.avail_in = DATA_LEN; s.next_out = out; s.avail_out = DATA_LEN * 2;
  if (deflate(&s, Z_FINISH) != Z_STREAM_END) return 3;
  printf("gzip: %lu bytes\n", (unsigned long)s.total_out);
  printf("crc32 %08lx adler32 %08lx\n", crc32(0, d, DATA_LEN), adler32(1, d, DATA_LEN));
  return 0;
}
