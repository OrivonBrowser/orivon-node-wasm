// Buffers that end where memory ends: a read or write one byte past traps in WebAssembly and faults on Linux.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#if defined(__wasm__)
static unsigned char *edge_end(size_t size) {
  size_t pages = (size + 65535) / 65536, old = __builtin_wasm_memory_grow(0, pages);
  if (old == (size_t)-1) { puts("no memory"); exit(3); }
  return (unsigned char *)((old + pages) * 65536);
}
static int edge_is(const unsigned char *end) { return (uintptr_t)end == (uintptr_t)__builtin_wasm_memory_size(0) * 65536; }
#else
#include <sys/mman.h>
static unsigned char *edge_end(size_t size) {
  size = (size + 4095) & ~(size_t)4095;
  unsigned char *p = mmap(0, size + 4096, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
  mprotect(p + size, 4096, PROT_NONE);
  return p + size;
}
static int edge_is(const unsigned char *end) { (void)end; return 1; }
#endif
