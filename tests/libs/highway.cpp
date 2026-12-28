// Highway's widest target of this build, against the same sums in plain C++.
#include <cstdio>
#include <cstdint>
#include "hwy/highway.h"
namespace hn = hwy::HWY_NAMESPACE;
int main() {
  const hn::ScalableTag<float> f;
  alignas(64) static float a[1024], b[1024], c[1024];
  for (int i = 0; i < 1024; i++) { a[i] = i; b[i] = 0.5f; }
  for (size_t i = 0; i < 1024; i += hn::Lanes(f)) hn::Store(hn::MulAdd(hn::Load(f, a + i), hn::Load(f, b + i), hn::Load(f, a + i)), f, c + i);
  float s = 0;
  for (int i = 0; i < 1024; i++) s += c[i];
  std::printf("sum %.1f\n", s);
  std::fprintf(stderr, "target %s lanes %zu\n", hwy::TargetName(HWY_TARGET), hn::Lanes(f));
}
