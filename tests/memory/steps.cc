// steps.cc: what memory.grow is in the program that ships (deps/v8/src/base/platform/memory-grow-wasm.h), alone, under eight threads that ask for pages while malloc and mmap of the C library grow the same memory:
// by the instruction itself as it is linked, which is what a host may do, and by the program's own once scripts/ship.mjs has gone over it. No page is given out twice, each is zero, what a thread gets lies above
// what it had, and the last page that the engine has is still given out. steps.sh makes and runs it.
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include "src/base/platform/memory-grow-wasm.h"
constexpr size_t kPage = 65536;
static std::atomic<int> overlaps, dirty, backwards; static std::atomic<unsigned> given;
static void take(size_t pages, unsigned mark) { const size_t at = __orivon_memory_grow(pages); static __thread size_t last; if (at == ~size_t{0}) { printf("refused early\n"); exit(1); }
  if (at < last) backwards++; last = at; given += pages;
  for (size_t p = at; p < at + pages; p++) { auto* word = reinterpret_cast<std::atomic<unsigned>*>(p * kPage + 128); if (word->exchange(mark) != 0) overlaps++; for (size_t i = 0; i < kPage / 4; i += 97) if (i != 32 && reinterpret_cast<unsigned*>(p * kPage)[i] != 0) { dirty++; break; } } }
static void* work(void* arg) { const unsigned me = reinterpret_cast<uintptr_t>(arg); unsigned seed = me * 77;
  for (int i = 0; i < 400; i++) { seed = seed * 1103515245 + 12345; take(1 + (seed >> 16) % 5, me);
    if (i % 16 == 0) { void* m = mmap(nullptr, 3 * kPage, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS, -1, 0); if (m == MAP_FAILED) exit(2); memset(m, 0xee, 3 * kPage); void* q = malloc(200000); memset(q, 0xdd, 200000); } }
  return nullptr; }
int main(int count, char**) {
  const size_t first = __orivon_memory_size(); if (first != __builtin_wasm_memory_size(0)) return 3;
  pthread_t t[8]; for (uintptr_t i = 0; i < 8; i++) pthread_create(&t[i], nullptr, work, reinterpret_cast<void*>(i + 1)); for (auto& one : t) pthread_join(one, nullptr);
  printf("overlaps %d dirty %d backwards %d\n", overlaps.load(), dirty.load(), backwards.load());
  // One page at a time to the end of what the engine gives.
  const size_t rest = __orivon_memory_size(), most = MOST; size_t got = 0, at; while ((at = __orivon_memory_grow(1)) != ~size_t{0}) got++;
  // Others that grow the memory may make the program give up at most a step each time; where nobody does, no page is lost. An argument says that.
  printf("to the end: %s\n", got >= most - rest ? "every page" : "pages are missing"); if (count > 1 && got != most - rest) return 5;
  return __builtin_wasm_memory_size(0) == most && __orivon_memory_size() == most ? 0 : 4; }
