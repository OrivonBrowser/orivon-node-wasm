#include <cstdio>
#include <string>
#include <vector>
#include "simdutf.h"
int main() {
  std::string s;
  for (int i = 0; i < 20000; i++) s += "plain, \xc3\xa9, \xe2\x82\xac, \xf0\x9f\x8c\x8d; ";
  std::vector<char16_t> w(s.size());
  size_t n = simdutf::convert_utf8_to_utf16le(s.data(), s.size(), w.data());
  std::string back(s.size(), 0);
  size_t m = simdutf::convert_utf16le_to_utf8(w.data(), n, back.data());
  std::vector<char> b64(simdutf::base64_length_from_binary(s.size()));
  simdutf::binary_to_base64(s.data(), s.size(), b64.data());
  std::printf("utf8 %d, %zu units, back %d, base64 %zu %.24s\n", (int)simdutf::validate_utf8(s.data(), s.size()), n, (int)(m == s.size() && back == s), b64.size(), b64.data());
  std::printf("broken %d, latin1 length %zu\n", (int)simdutf::validate_utf8("\xff\xfe", 2), simdutf::utf8_length_from_latin1("\xe9t\xe9", 3));
  std::fprintf(stderr, "kernel %s\n", std::string(simdutf::get_active_implementation()->name()).c_str());
}
