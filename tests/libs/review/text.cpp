// The WebAssembly kernels of simdutf (patch 0252) beside the scalar code of the same file, built a second time without vectors under the
// name simdutf_plain, in one program.  text <ROUNDS> : random cases.  text all <part> <of> : UTF-8 checking on every pattern of 4 bytes.
#include "simdutf.h"
#undef SIMDUTF_H
#define simdutf simdutf_plain
#include "plain.h"
#undef simdutf
#include <algorithm>
#include <string>
#include <vector>
#include "edge.h"
#include "../rounds.h"
#define FAIL(...) do { printf("FAIL " __VA_ARGS__); printf("\n"); exit(1); } while (0)
static const int ROOM = 20000, GUARD = 64;
static unsigned char area[2][ROOM + 4 * GUARD], *edge;
static unsigned char *place(int which, size_t n, int al, bool end) {
  unsigned char *p = end ? edge - n : area[which] + GUARD + (16 - ((uintptr_t)(area[which] + GUARD) & 15)) % 16 + al;
  memset(p - GUARD, 0xa5, GUARD); if (!end) memset(p + n, 0x5a, GUARD); return p;
}
static void guards(const char *what, int r, const unsigned char *p, size_t n, bool end) {
  for (int i = 1; i <= GUARD; i++) if (p[-i] != 0xa5) FAIL("%s round %d: byte -%d written", what, r, i);
  if (!end) for (int i = 0; i < GUARD; i++) if (p[n + i] != 0x5a) FAIL("%s round %d: byte +%d written", what, r, i);
}
static void put(std::string &s, uint32_t c) {
  if (c < 0x80) s += char(c);
  else if (c < 0x800) { s += char(0xc0 | c >> 6); s += char(0x80 | (c & 63)); }
  else if (c < 0x10000) { s += char(0xe0 | c >> 12); s += char(0x80 | (c >> 6 & 63)); s += char(0x80 | (c & 63)); }
  else { s += char(0xf0 | c >> 18); s += char(0x80 | (c >> 12 & 63)); s += char(0x80 | (c >> 6 & 63)); s += char(0x80 | (c & 63)); }
}
static uint32_t some(int kind) {
  switch (kind) { case 0: return rnd() % 128; case 1: return 0x80 + rnd() % 0x780; case 2: { uint32_t c = 0x800 + rnd() % 0xf800; return c >= 0xd800 && c < 0xe000 ? 0xd7ff : c; } case 3: return 0x10000 + rnd() % 0x100000;
    default: static const uint32_t e[] = {0, 0x7f, 0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x10ffff}; return e[rnd() % 10]; }
}
static std::string text(size_t len) {
  std::string s; int rare = rnd() % 3 ? 1 + rnd() % 80 : 1000000;
  while (s.size() < len) { if (rnd() % rare == 0) { int k = rnd() % 5, run = 1 + rnd() % 20; while (run--) put(s, some(k)); } else put(s, rnd() % 128); }
  if (rnd() % 2) s.resize(len);   // an end in the middle of a character
  return s;
}
static int size(int r) { return r % 29 == 28 ? 601 + rnd() % 3000 : r % 601; }
static long bad[4];
static void utf8(int rounds) {
  std::vector<char16_t> want(ROOM);
  seed("utf8");
  for (int r = 0; r < rounds; r++) {
    std::string s = text(size(r));
    if (rnd() % 2 && !s.empty()) for (int k = 1 + rnd() % 2; k--;) { static const unsigned char odd[] = {0x80, 0xbf, 0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xed, 0xef, 0xf0, 0xf4, 0xf5, 0xff, 0x9f, 0xa0, 0x8f, 0x90, 0}; s[rnd() % s.size()] = char(rnd() % 3 ? odd[rnd() % sizeof odd] : rnd()); }
    size_t n = s.size(); bool end = rnd() % 4 == 0; int al = r / 601 % 16;
    unsigned char *p = place(0, n, al, end); memcpy(p, s.data(), n); const char *in = (const char *)p;
    bool ok = simdutf_plain::validate_utf8(in, n);
    bad[0] += !ok;
    if (simdutf::validate_utf8(in, n) != ok) FAIL("validate_utf8 round %d", r);
    if (simdutf::validate_ascii(in, n) != simdutf_plain::validate_ascii(in, n)) FAIL("validate_ascii round %d", r);
    auto a = simdutf::validate_utf8_with_errors(in, n); auto b = simdutf_plain::validate_utf8_with_errors(in, n);
    if ((int)a.error != (int)b.error || a.count != b.count) FAIL("validate_utf8_with_errors round %d", r);
    size_t units = simdutf_plain::convert_utf8_to_utf16le(in, n, want.data()), room = ok ? units * 2 : simdutf_plain::utf16_length_from_utf8(in, n) * 2;
    if (ok && simdutf::utf16_length_from_utf8(in, n) != units) FAIL("utf16_length round %d", r);
    bool oend = !end && rnd() % 4 == 0;
    unsigned char *o = place(1, room, (rnd() % 8) * 2, oend);
    if (simdutf::convert_utf8_to_utf16le(in, n, (char16_t *)o) != units || memcmp(o, want.data(), units * 2)) FAIL("convert_utf8_to_utf16le round %d", r);
    guards("utf8 to utf16", r, o, room, oend);
    auto c = simdutf::convert_utf8_to_utf16le_with_errors(in, n, (char16_t *)o); auto d = simdutf_plain::convert_utf8_to_utf16le_with_errors(in, n, want.data());
    if ((int)c.error != (int)d.error || c.count != d.count) FAIL("convert_utf8_to_utf16le_with_errors round %d", r);
    guards("utf8 to utf16 e", r, o, room, oend);
    if (ok && (simdutf::convert_valid_utf8_to_utf16le(in, n, (char16_t *)o) != units || memcmp(o, want.data(), units * 2))) FAIL("convert_valid_utf8_to_utf16le round %d", r);
    guards("input", r, p, n, end);
  }
  printf("utf8 %d right, %ld of them broken text\n", rounds, bad[0]);
}
static void utf16(int rounds) {
  std::vector<char> want(ROOM * 2);
  seed("utf16");
  for (int r = 0; r < rounds; r++) {
    size_t n = size(r); std::vector<char16_t> w(n + 1);
    int rare = rnd() % 3 ? 1 + rnd() % 60 : 1000000;
    for (size_t i = 0; i < n; i++) { uint32_t c = rnd() % rare ? rnd() % 128 : some(rnd() % 5); if (c > 0xffff) { if (i + 1 < n) { w[i++] = char16_t(0xd800 + ((c - 0x10000) >> 10)); w[i] = char16_t(0xdc00 + (c & 0x3ff)); } else w[i] = 'x'; } else w[i] = char16_t(c); }
    if (rnd() % 3 == 0 && n) w[rnd() % n] = char16_t(0xd800 + rnd() % 0x800);
    bool end = rnd() % 4 == 0; unsigned char *p = place(0, n * 2, r / 601 % 8 * 2, end); memcpy(p, w.data(), n * 2); const char16_t *in = (const char16_t *)p;
    size_t m = simdutf_plain::convert_utf16le_to_utf8(in, n, want.data()); bad[1] += m == 0 && n;
    size_t room = simdutf::utf8_length_from_utf16le(in, n); bool oend = !end && rnd() % 4 == 0;
    unsigned char *o = place(1, room, rnd() % 16, oend);
    if (simdutf::convert_utf16le_to_utf8(in, n, (char *)o) != m || memcmp(o, want.data(), m)) FAIL("convert_utf16le_to_utf8 round %d", r);
    guards("utf16 to utf8", r, o, room, oend);
    auto a = simdutf::convert_utf16le_to_utf8_with_errors(in, n, (char *)o); auto b = simdutf_plain::convert_utf16le_to_utf8_with_errors(in, n, want.data());
    if ((int)a.error != (int)b.error || a.count != b.count) FAIL("convert_utf16le_to_utf8_with_errors round %d", r);
    guards("utf16 to utf8 e", r, o, room, oend);
  }
  printf("utf16 %d right, %ld of them broken text\n", rounds, bad[1]);
}
static void base64(int rounds) {
  static const uint64_t opts[] = {simdutf::base64_default, simdutf::base64_url, simdutf::base64_default_no_padding, simdutf::base64_url_with_padding, simdutf::base64_default_accept_garbage, simdutf::base64_url_accept_garbage, simdutf::base64_default_or_url, simdutf::base64_default_or_url_accept_garbage};
  std::vector<char> want(ROOM * 2); long full = 0;
  seed("base64");
  for (int r = 0; r < rounds; r++) {
    size_t n = size(r); uint64_t o = opts[rnd() % 4];
    bool end = rnd() % 4 == 0; unsigned char *p = place(0, n, r / 601 % 16, end); fill(p, n); if (rnd() % 8 == 0) memset(p, rnd() % 2 ? 0xff : 0xfb, n);
    size_t m = simdutf_plain::binary_to_base64((const char *)p, n, want.data(), (simdutf_plain::base64_options)o);
    bool oend = !end && rnd() % 4 == 0; unsigned char *q = place(1, m, rnd() % 16, oend);
    if (simdutf::binary_to_base64((const char *)p, n, (char *)q, (simdutf::base64_options)o) != m || memcmp(q, want.data(), m)) FAIL("binary_to_base64 round %d", r);
    guards("to base64", r, q, m, oend); guards("to base64 in", r, p, n, end);
    std::string s(want.data(), m);
    int k = rnd() % 2 ? 1 + rnd() % 8 : 0;
    while (k-- && !s.empty()) {
      size_t at = rnd() % s.size(); static const char odd[] = " \n\t\r\f=+/-_*.,\x80\xff\0\v" "Aa09Zz@[`{:"; char c = rnd() % 4 ? odd[rnd() % (sizeof odd - 1)] : char(rnd());
      switch (rnd() % 6) { case 0: s[at] = c; break; case 1: s.insert(at, 1 + rnd() % 3, c); break; case 2: s.erase(at, 1 + rnd() % 3); break; case 3: s.resize(at); break; case 4: s.append(rnd() % 70, rnd() % 2 ? ' ' : '='); break; default: s.insert(at, rnd() % 60, " \n="[rnd() % 3]); }
    }
    uint64_t back = opts[rnd() % 8]; int last = rnd() % 4;
    size_t l = s.size(); p = place(0, l, r / 601 % 16, end); memcpy(p, s.data(), l); const char *in = (const char *)p;
    size_t room = simdutf_plain::maximal_binary_length_from_base64(in, l); oend = !end && rnd() % 4 == 0; q = place(1, room, rnd() % 16, oend);
    std::fill(want.begin(), want.end(), 0x33); memset(q, 0x33, room);
    auto a = simdutf::base64_to_binary(in, l, (char *)q, (simdutf::base64_options)back, (simdutf::last_chunk_handling_options)last);
    auto b = simdutf_plain::base64_to_binary(in, l, want.data(), (simdutf_plain::base64_options)back, (simdutf_plain::last_chunk_handling_options)last);
    if ((int)a.error != (int)b.error || a.count != b.count) FAIL("base64_to_binary round %d: %d %zu, scalar %d %zu, options %d last %d length %zu", r, (int)a.error, a.count, (int)b.error, b.count, (int)back, last, l);
    if (b.error == simdutf_plain::error_code::SUCCESS) { full++; if (memcmp(q, want.data(), b.count)) FAIL("base64_to_binary round %d: bytes", r); }
    guards("from base64", r, q, room, oend);
    auto c = simdutf::get_active_implementation()->base64_to_binary_details(in, l, (char *)q, (simdutf::base64_options)back, (simdutf::last_chunk_handling_options)last);
    auto d = simdutf_plain::get_active_implementation()->base64_to_binary_details(in, l, want.data(), (simdutf_plain::base64_options)back, (simdutf_plain::last_chunk_handling_options)last);
    if ((int)c.error != (int)d.error || c.input_count != d.input_count || c.output_count != d.output_count || memcmp(q, want.data(), d.output_count)) FAIL("base64_to_binary_details round %d: %d %zu %zu, scalar %d %zu %zu", r, (int)c.error, c.input_count, c.output_count, (int)d.error, d.input_count, d.output_count);
    // Into a buffer that may be too small.
    size_t g = rnd() % 2 ? room : rnd() % (room + 1), h = g; q = place(1, g, rnd() % 16, oend);
    auto e = simdutf::base64_to_binary_safe(in, l, (char *)q, g, (simdutf::base64_options)back, (simdutf::last_chunk_handling_options)last);
    size_t was = h; auto f = simdutf_plain::base64_to_binary_safe(in, l, want.data(), h, (simdutf_plain::base64_options)back, (simdutf_plain::last_chunk_handling_options)last);
    if ((int)e.error != (int)f.error || e.count != f.count || g != h || memcmp(q, want.data(), h)) FAIL("base64_to_binary_safe round %d: %d %zu %zu, scalar %d %zu %zu, room %zu", r, (int)e.error, e.count, g, (int)f.error, f.count, h, was);
    guards("from base64, small", r, q, was, oend); guards("from base64 in", r, p, l, end);
  }
  printf("base64 %d right, %ld of them whole\n", rounds, full);
}
// The rules of UTF-8 (RFC 3629) written out once more, for a pattern followed by ASCII.
static bool good(const uint8_t *b) {
  for (int i = 0; i < 4;) {
    int left = 4 - i; uint8_t c = b[i];
#define C(k) (left > k && (b[i + k] & 0xc0) == 0x80)
    if (c < 0x80) i++;
    else if (c >= 0xc2 && c < 0xe0 && C(1)) i += 2;
    else if ((c & 0xf0) == 0xe0 && C(1) && C(2) && !(c == 0xe0 && b[i + 1] < 0xa0) && !(c == 0xed && b[i + 1] >= 0xa0)) i += 3;
    else if (c >= 0xf0 && c < 0xf5 && C(1) && C(2) && C(3) && !(c == 0xf0 && b[i + 1] < 0x90) && !(c == 0xf4 && b[i + 1] >= 0x90)) i += 4;
    else return false;
  }
  return true;
}
static void all(unsigned part, unsigned of) {
  static uint8_t b[96]; memset(b, 'a', sizeof b); long valid = 0, n = 0; const simdutf::implementation *impl = simdutf::get_active_implementation();
  for (uint64_t v = part; v < 1ull << 32; v += of) {
    // Every place across the seams of 16 and of 64 comes up for every class of pattern; the text ends there, or goes on.
    uint32_t p = (uint32_t)v, h = p * 2654435761u >> 16; int at = h % 77, len = h & 0x4000 ? at + 4 : 81;
    memcpy(b + at, &p, 4); bool want = good(b + at);
    if (impl->validate_utf8((const char *)b, len) != want) FAIL("pattern %08x at %d of %d: %d", p, at, len, !want);
    memset(b + at, 'a', 4); valid += want; n++;
  }
  printf("patterns %lu right, %ld of them valid\n", (unsigned long)n, valid);
}
int main(int argc, char **argv) {
  edge = edge_end(ROOM + 4 * GUARD);
  if (argc > 3) { all(atoi(argv[2]), atoi(argv[3])); return 0; }
  int rounds = argc > 1 ? atoi(argv[1]) : 200000;
  utf8(rounds); utf16(rounds); base64(rounds);
  return 0;
}
