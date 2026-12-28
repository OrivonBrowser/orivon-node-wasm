// Random rounds that are the same on every system, and a running hash of what they gave.
#include <stdint.h>
#include <stdio.h>
#ifndef ROUNDS
#define ROUNDS 100000
#endif
static uint64_t state, sum;
static uint32_t rnd(void) { state ^= state << 13; state ^= state >> 7; state ^= state << 17; return (uint32_t)(state >> 16); }
static void seed(const char *name) { state = 1469598103934665603u; for (; *name; name++) state = (state ^ (unsigned char)*name) * 1099511628211u; sum = 0; }
static void fill(unsigned char *p, size_t n) { for (size_t i = 0; i < n; i++) p[i] = (unsigned char)rnd(); }
static void mix(const void *p, size_t n) { const unsigned char *b = (const unsigned char *)p; sum = (sum ^ n) * 1099511628211u; while (n--) sum = (sum ^ *b++) * 1099511628211u; }
// Mostly short, where the ends of a vector loop are; now and then long.
static int length(int max) { int k = rnd() % 16; int n = k == 0 ? (int)(rnd() % (unsigned)max) : k < 6 ? (int)(rnd() % 600) : (int)(rnd() % 180); return n > max ? max : n; }
static void report(const char *name, int round) { if (round % 10000 == 0) { printf("%s %d %016llx\n", name, round, (unsigned long long)sum); fflush(stdout); } }
