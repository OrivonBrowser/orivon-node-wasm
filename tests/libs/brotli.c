#include <string.h>
#include "data.h"
#include "brotli/decode.h"
#include "brotli/encode.h"
int main(void) {
  uint8_t *d = data(), *out = malloc(DATA_LEN * 2), *back = malloc(DATA_LEN);
  for (int q = 1; q <= 9; q += 4) {
    size_t n = DATA_LEN * 2, m = DATA_LEN;
    if (!BrotliEncoderCompress(q, 22, BROTLI_MODE_GENERIC, DATA_LEN, d, &n, out)) return 1;
    if (BrotliDecoderDecompress(n, out, &m, back) != BROTLI_DECODER_RESULT_SUCCESS || memcmp(back, d, m) || m != DATA_LEN) return 2;
    printf("quality %d: %zu bytes %016llx round trip ok\n", q, n, (unsigned long long)fnv(out, n));
  }
  return 0;
}
