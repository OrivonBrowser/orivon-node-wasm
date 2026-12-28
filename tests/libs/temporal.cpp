// The Rust library V8 takes Temporal from, called from C++ through its own headers, on two threads.
#include <cstdio>
#include <string>
#include <thread>
#include "temporal_rs/Duration.hpp"
#include "temporal_rs/PlainDate.hpp"
static void one(const char *from, const char *plus) {
  auto d = temporal_rs::PlainDate::from_utf8(from);
  auto p = temporal_rs::Duration::from_utf8(plus);
  auto date = std::move(d).ok().value();
  auto dur = std::move(p).ok().value();
  auto sum = date->add(*dur, std::nullopt);
  std::printf("%s + %s = %s\n", from, plus, std::move(sum).ok().value()->to_ixdtf_string(temporal_rs::DisplayCalendar::Auto).c_str());
}
int main() {
  one("2026-01-31", "P1M");
  std::thread t([] { one("2024-02-28[u-ca=hebrew]", "P1Y2D"); });
  t.join();
  std::printf("bad date is error %d\n", (int)!temporal_rs::PlainDate::from_utf8("2026-02-30").is_ok());
}
