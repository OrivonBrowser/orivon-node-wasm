// The bytes every compression program packs: the same on every system.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#define DATA_LEN (4u << 20)
static uint8_t *data(void) {
  uint8_t *d = malloc(DATA_LEN);
  uint32_t x = 1;
  for (size_t i = 0; i < DATA_LEN; i++) {
    x = x * 1103515245u + 12345u;
    d[i] = (i / 4096) % 2 ? (uint8_t)(x >> 24) : "the quick brown fox jumps over the lazy dog\n"[i % 44];
  }
  return d;
}
static uint64_t fnv(const void *p, size_t n) {
  const uint8_t *b = p;
  uint64_t h = 1469598103934665603u;
  while (n--) h = (h ^ *b++) * 1099511628211u;
  return h;
}
