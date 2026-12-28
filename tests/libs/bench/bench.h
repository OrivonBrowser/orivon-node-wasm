// Time a piece of work: 9 rounds of about 60 ms each after one to warm up, the middle one printed.
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec * 1e-9; }
static int cmp_d(const void *a, const void *b) { double x = *(const double *)a, y = *(const double *)b; return (x > y) - (x < y); }
static const char *only;
#define BENCH(name, unit, per_call, ...) do { if (only && !strstr(name, only)) break; double br_[9]; long bn_ = 1; \
  for (;;) { double bt_ = now(); for (long bi_ = 0; bi_ < bn_; bi_++) { __VA_ARGS__; } bt_ = now() - bt_; if (bt_ > 0.05) break; bn_ *= 2; } \
  for (int bk_ = 0; bk_ < 9; bk_++) { double bt_ = now(); for (long bi_ = 0; bi_ < bn_; bi_++) { __VA_ARGS__; } br_[bk_] = (double)bn_ * (per_call) / (now() - bt_); } \
  qsort(br_, 9, sizeof *br_, cmp_d); printf("%-24s %12.1f %s\n", name, br_[4], unit); fflush(stdout); } while (0)
