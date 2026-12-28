#include <stdio.h>
#include <pthread.h>
#include "hdr/hdr_histogram.h"
static struct hdr_histogram *h;
static void *add(void *arg) {
  for (int i = 1; i <= 100000; i++) hdr_record_value_atomic(h, i);
  return 0;
}
int main(void) {
  if (hdr_init(1, 3600000000LL, 3, &h)) return 1;
  pthread_t a, b;
  pthread_create(&a, 0, add, 0);
  pthread_create(&b, 0, add, 0);
  pthread_join(a, 0);
  pthread_join(b, 0);
  printf("count %lld min %lld max %lld p50 %lld p99 %lld mean %.2f\n", (long long)h->total_count, (long long)hdr_min(h), (long long)hdr_max(h),
         (long long)hdr_value_at_percentile(h, 50), (long long)hdr_value_at_percentile(h, 99), hdr_mean(h));
  hdr_close(h);
  return 0;
}
