#include <string.h>
#include "data.h"
#include "zstd.h"
int main(void) {
  uint8_t *d = data(), *out = malloc(DATA_LEN * 2), *back = malloc(DATA_LEN);
  printf("zstd %s\n", ZSTD_versionString());
  for (int level = 1; level <= 19; level += 9) {
    size_t n = ZSTD_compress(out, DATA_LEN * 2, d, DATA_LEN, level);
    if (ZSTD_isError(n)) return 1;
    size_t m = ZSTD_decompress(back, DATA_LEN, out, n);
    if (m != DATA_LEN || memcmp(back, d, m)) return 2;
    printf("level %d: %zu bytes %016llx round trip ok\n", level, n, (unsigned long long)fnv(out, n));
  }
  ZSTD_CCtx *c = ZSTD_createCCtx();
  ZSTD_CCtx_setParameter(c, ZSTD_c_nbWorkers, 2);
  size_t n = ZSTD_compress2(c, out, DATA_LEN * 2, d, DATA_LEN);
  if (ZSTD_isError(n) || ZSTD_decompress(back, DATA_LEN, out, n) != DATA_LEN || memcmp(back, d, DATA_LEN)) return 3;
  printf("two workers: round trip ok\n");
  return 0;
}
