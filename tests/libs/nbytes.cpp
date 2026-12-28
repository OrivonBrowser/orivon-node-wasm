#include <cstdio>
#include <cstring>
#include "nbytes.h"
int main() {
  char out[64];
  size_t n = nbytes::Base64Decode(out, sizeof out, "aGVsbG8gbmJ5dGVz", (size_t)16);
  std::printf("base64 %.*s\n", (int)n, out);
  char h[] = "ab12cd34";
  nbytes::SwapBytes16(h, 8);
  std::printf("swap %s\n", h);
  nbytes::SwapBytes32(h, 8);
  std::printf("swap32 %s\n", h);
}
