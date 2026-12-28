// Speeds of simdutf: bench/run.sh simdutf
#include <cstring>
#include <string>
#include <vector>
#include "simdutf.h"
#include "bench.h"
int main(int argc, char **argv) {
  only = argc > 1 ? argv[1] : nullptr;
  std::string a, m;
  while (a.size() < (1 << 16)) a += "plain ascii text of the usual kind, ";
  while (m.size() < (1 << 16)) m += "plain, \xc3\xa9, \xe2\x82\xac, \xf0\x9f\x8c\x8d; ";
  std::vector<char16_t> w(a.size() + m.size());
  std::vector<char> b64(a.size() * 2), back(a.size() * 4);
  volatile size_t sink = 0;
  BENCH("utf8 check, ascii", "MB/s", a.size() / 1e6, sink = sink + simdutf::validate_utf8(a.data(), a.size()));
  BENCH("utf8 check, mixed", "MB/s", m.size() / 1e6, sink = sink + simdutf::validate_utf8(m.data(), m.size()));
  BENCH("utf8 to utf16, ascii", "MB/s", a.size() / 1e6, sink = sink + simdutf::convert_utf8_to_utf16le(a.data(), a.size(), w.data()));
  BENCH("utf8 to utf16, mixed", "MB/s", m.size() / 1e6, sink = sink + simdutf::convert_utf8_to_utf16le(m.data(), m.size(), w.data()));
  size_t n = simdutf::convert_utf8_to_utf16le(a.data(), a.size(), w.data());
  BENCH("utf16 to utf8, ascii", "MB/s", n * 2 / 1e6, sink = sink + simdutf::convert_utf16le_to_utf8(w.data(), n, back.data()));
  BENCH("base64 encode", "MB/s", a.size() / 1e6, sink = sink + simdutf::binary_to_base64(a.data(), a.size(), b64.data()));
  size_t e = simdutf::binary_to_base64(a.data(), a.size(), b64.data());
  BENCH("base64 decode", "MB/s", e / 1e6, sink = sink + simdutf::base64_to_binary(b64.data(), e, back.data()).count);
}
