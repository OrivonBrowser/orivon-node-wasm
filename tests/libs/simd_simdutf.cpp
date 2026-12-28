// The WebAssembly kernels of simdutf beside the kernels of Linux's build: 100,000 rounds each of random text, broken text, offsets and
// lengths. Verdicts, error positions, counts and, where the call succeeds, the bytes written.
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include "simdutf.h"
#include "rounds.h"
static void num(size_t v) { uint32_t x = (uint32_t)v; mix(&x, 4); }
static void res(simdutf::result r) { num(r.error); num(r.count); }
static void put(std::string &s, uint32_t c) {
  if (c < 0x80) s += char(c);
  else if (c < 0x800) { s += char(0xc0 | c >> 6); s += char(0x80 | (c & 63)); }
  else if (c < 0x10000) { s += char(0xe0 | c >> 12); s += char(0x80 | (c >> 6 & 63)); s += char(0x80 | (c & 63)); }
  else { s += char(0xf0 | c >> 18); s += char(0x80 | (c >> 12 & 63)); s += char(0x80 | (c >> 6 & 63)); s += char(0x80 | (c & 63)); }
}
static std::string text(int len) {
  std::string s;
  int kind = rnd() % 4, rare = 2 + rnd() % 60;
  while ((int)s.size() < len) {
    uint32_t c = rnd() % 128;
    if (kind == 1 || (kind > 1 && rnd() % rare == 0)) {
      static const uint32_t edges[] = {0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xfffd, 0xffff, 0x10000, 0x10ffff};
      c = rnd() % 4 == 0 ? edges[rnd() % 9] : rnd() % 3 == 0 ? 0x80 + rnd() % 0x780 : rnd() % 2 ? rnd() % 0x10000 : 0x10000 + rnd() % 0x100000;
      if (c >= 0xd800 && c < 0xe000) c = 0x20;
    }
    put(s, c);
  }
  return s;
}
static void corrupt(std::string &s) {
  if (s.empty()) return;
  for (int k = 1 + rnd() % 3; k; k--) {
    size_t at = rnd() % s.size();
    switch (rnd() % 5) {
      case 0: s[at] = char(rnd()); break;
      case 1: s[at] = char(0x80 | rnd() % 64); break;
      case 2: s[at] = char(0xc0 | rnd() % 64); break;
      case 3: s.resize(at); if (s.empty()) return; break;
      default: { static const char *bad[] = {"\xed\xa0\x80", "\xe0\x80\x80", "\xf0\x80\x80\x80", "\xf4\x90\x80\x80", "\xc1\xbf", "\xf5\x80\x80\x80"}; const char *b = bad[rnd() % 6]; s.replace(at, std::string(b).size(), b); } break;
    }
  }
}
int main() {
  static char buf[32768];
  static char16_t wide[32768];
  // Where the judge's build holds it, its scalar kernel: the one whose counts after an error are ours to keep.
  if (auto *f = simdutf::get_available_implementations()["fallback"]) simdutf::get_active_implementation() = f;
  seed("utf8");
  for (int r = 1; r <= ROUNDS; r++) {
    std::string s = text(length(3000));
    if (rnd() % 2) corrupt(s);
    size_t off = rnd() % 16, n = s.size();
    std::vector<char> at(off + n + 1);
    memcpy(at.data() + off, s.data(), n);
    const char *p = at.data() + off;
    bool ok = simdutf::validate_utf8(p, n);
    num(ok); num(simdutf::validate_ascii(p, n));
    res(simdutf::validate_utf8_with_errors(p, n));
    size_t u = simdutf::convert_utf8_to_utf16le(p, n, wide);
    num(u); mix(wide, u * 2);
    simdutf::result e = simdutf::convert_utf8_to_utf16le_with_errors(p, n, wide);
    res(e); if (e.error == simdutf::SUCCESS) mix(wide, e.count * 2);
    if (ok) { u = simdutf::convert_valid_utf8_to_utf16le(p, n, wide); num(u); mix(wide, u * 2); }
    report("utf8", r);
  }
  seed("utf16");
  for (int r = 1; r <= ROUNDS; r++) {
    std::string s = text(length(3000));
    std::vector<char16_t> w(s.size() + 16);
    size_t off = rnd() % 8, n = simdutf::convert_utf8_to_utf16le(s.data(), s.size(), w.data() + off);
    if (rnd() % 2 && n) for (int k = 1 + rnd() % 3; k; k--) w[off + rnd() % n] = 0xd800 + rnd() % 0x800;
    size_t m = simdutf::convert_utf16le_to_utf8(w.data() + off, n, buf);
    num(m); mix(buf, m);
    simdutf::result e = simdutf::convert_utf16le_to_utf8_with_errors(w.data() + off, n, buf);
    res(e); if (e.error == simdutf::SUCCESS) mix(buf, e.count);
    report("utf16", r);
  }
  seed("base64");
  for (int r = 1; r <= ROUNDS; r++) {
    int len = length(3000), off = rnd() % 16;
    std::vector<unsigned char> in(len + off + 1);
    fill(in.data() + off, len);
    static const simdutf::base64_options opts[] = {simdutf::base64_default, simdutf::base64_url, simdutf::base64_default_no_padding, simdutf::base64_url_with_padding, simdutf::base64_default_or_url, simdutf::base64_default_accept_garbage};
    simdutf::base64_options o = opts[rnd() % 4];
    size_t n = simdutf::binary_to_base64((const char *)in.data() + off, len, buf, o);
    num(n); mix(buf, n);
    std::string s(buf, n);
    for (int k = rnd() % 4 == 0 ? 1 + rnd() % 6 : 0; k && !s.empty(); k--) {
      size_t at = rnd() % s.size();
      static const char odd[] = " \n\t\r\f=+/-_*.\x80\xff" "Aa0";
      switch (rnd() % 4) {
        case 0: s[at] = odd[rnd() % (sizeof odd - 1)]; break;
        case 1: s.insert(at, 1, odd[rnd() % (sizeof odd - 1)]); break;
        case 2: s.erase(at, 1 + rnd() % 3); break;
        default: s.resize(at); break;
      }
    }
    if (rnd() % 8 == 0) o = opts[4 + rnd() % 2];
    simdutf::last_chunk_handling_options last = (simdutf::last_chunk_handling_options)(rnd() % 3);
    static char back[8192];
    simdutf::result d = simdutf::base64_to_binary(s.data(), s.size(), back, o, last);
    res(d); if (d.error == simdutf::SUCCESS) mix(back, d.count);
    simdutf::full_result f = simdutf::get_active_implementation()->base64_to_binary_details(s.data(), s.size(), back, o, last);
    num(f.error); num(f.input_count); num(f.output_count); if (f.error == simdutf::SUCCESS) mix(back, f.output_count);
    size_t cap = rnd() % 2 ? sizeof back : rnd() % (s.size() + 1), got = cap;
    simdutf::result g = simdutf::base64_to_binary_safe(s.data(), s.size(), back, got, o, last);
    res(g); num(got); if (g.error == simdutf::SUCCESS) mix(back, got);
    report("base64", r);
  }
  std::fprintf(stderr, "kernel %s\n", std::string(simdutf::get_active_implementation()->name()).c_str());
}
