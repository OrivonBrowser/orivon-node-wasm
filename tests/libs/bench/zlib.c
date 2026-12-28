// Speeds of zlib: bench/run.sh zlib
#include <string.h>
#include "data.h"
#include "zlib.h"
#include "bench.h"
int main(int argc, char **argv) {
  only = argc > 1 ? argv[1] : 0;
  uint8_t *d = data(), *out = malloc(DATA_LEN * 2), *back = malloc(DATA_LEN);
  static uint8_t text[1 << 20];
  uint32_t x = 7;
  static const char *words[] = {"const ", "function ", "return ", "the ", "value", "(", ");\n", "  ", "if ", "node", "module.exports = ", "{ ", "} "};
  for (size_t i = 0; i < sizeof text;) { x = x * 1103515245u + 12345u; const char *w = words[(x >> 16) % 13]; size_t l = strlen(w); if (l > sizeof text - i) l = sizeof text - i; memcpy(text + i, w, l); i += l; if (x >> 30 == 0 && i < sizeof text) text[i++] = 'a' + (x >> 5) % 26; }
  BENCH("crc32", "MB/s", DATA_LEN / 1e6, out[0] ^= crc32(out[0], d, DATA_LEN));
  BENCH("adler32", "MB/s", DATA_LEN / 1e6, out[0] ^= adler32(1 + out[0], d, DATA_LEN));
  for (int level = 1; level <= 6; level += 5) {
    uLongf n;
    char name[32];
    snprintf(name, sizeof name, "deflate level %d", level);
    BENCH(name, "MB/s", sizeof text / 1e6, { n = DATA_LEN * 2; compress2(out, &n, text, sizeof text, level); });
    n = DATA_LEN * 2; compress2(out, &n, text, sizeof text, level);
    snprintf(name, sizeof name, "inflate of level %d", level);
    BENCH(name, "MB/s", sizeof text / 1e6, { uLongf m = DATA_LEN; if (uncompress(back, &m, out, n) || m != sizeof text) exit(2); });
  }
  return 0;
}
