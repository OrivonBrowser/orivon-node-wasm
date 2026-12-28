#include <cstdio>
#include <string>
#include <thread>
#include <vector>
#include "absl/container/btree_map.h"
#include "absl/container/flat_hash_map.h"
#include "absl/strings/str_cat.h"
#include "absl/strings/str_join.h"
#include "absl/synchronization/mutex.h"
#include "absl/time/clock.h"
#include "absl/time/time.h"
int main() {
  absl::flat_hash_map<std::string, int> m;
  absl::btree_map<int, int> t;
  absl::Mutex mu;
  std::vector<std::thread> threads;
  for (int k = 0; k < 4; k++) threads.emplace_back([&, k] {
    for (int i = 0; i < 2000; i++) { absl::MutexLock l(mu); m[absl::StrCat("k", i)] += 1; t[i * 4 + k] = i; }
  });
  for (auto &th : threads) th.join();
  absl::Time a = absl::Now();
  absl::SleepFor(absl::Milliseconds(20));
  std::vector<int> v = {1, 2, 3};
  std::printf("%zu keys, k7 %d, tree %zu first %d, slept %d, %s\n", m.size(), m["k7"], t.size(), t.begin()->first, absl::Now() - a >= absl::Milliseconds(19), absl::StrJoin(v, "-").c_str());
  std::printf("%s\n", absl::FormatTime("%Y-%m-%d", absl::FromUnixSeconds(1800000000), absl::UTCTimeZone()).c_str());
}
