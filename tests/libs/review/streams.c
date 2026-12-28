// zlib with patch 0250: inflate on cut and hostile streams, and adler32, crc32 and deflate, with guard bytes and buffers that end where memory ends.
// streams make <file> : on Linux, the corpus.  streams run <file> <ROUNDS> : reads it; what it prints has to be the same everywhere.
#include <zlib.h>
#include "edge.h"
#include "../rounds.h"
#undef ROUNDS
#define FAIL(...) do { printf("FAIL " __VA_ARGS__); printf("\n"); exit(1); } while (0)
#define BIG 70000
#define GUARD 64
static unsigned char data[BIG * 2], packed[BIG * 2], area[2][BIG + 4 * GUARD], *edge;
static unsigned char *place(int which, int n, int al, int end) {
  unsigned char *p = end ? edge - n : area[which] + GUARD + (16 - ((uintptr_t)(area[which] + GUARD) & 15)) % 16 + al;
  memset(p - GUARD, 0xa5, GUARD); if (!end) memset(p + n, 0x5a, GUARD); return p;
}
static void guards(const char *what, int r, const unsigned char *p, int n, int end) {
  for (int i = 1; i <= GUARD; i++) if (p[-i] != 0xa5) FAIL("%s round %d: byte -%d written", what, r, i);
  if (!end) for (int i = 0; i < GUARD; i++) if (p[n + i] != 0x5a) FAIL("%s round %d: byte +%d written, of %d", what, r, i, n);
}
// Runs with every short period, copies from near and far, text and noise.
static void compose(unsigned char *d, int n) {
  int i = 0;
  while (i < n) {
    int run = rnd() % 8 ? 1 + rnd() % 40 : 1 + rnd() % 700, kind = rnd() % 5;
    if (run > n - i) run = n - i;
    if (kind == 0) fill(d + i, run);
    else if (kind == 1) for (int k = 0; k < run; k++) d[i + k] = "etaoin shrdlu,.\n"[rnd() % 16];
    else { int dist = kind == 2 ? 1 + rnd() % 40 : kind == 3 ? 1 + rnd() % 600 : 1 + rnd() % 34000; if (dist > i) { d[i] = rnd(); run = 1; } else for (int k = 0; k < run; k++) d[i + k] = d[i + k - dist]; }
    i += run;
  }
}
static void put32(FILE *f, unsigned v) { unsigned char b[4] = {v, v >> 8, v >> 16, v >> 24}; fwrite(b, 1, 4, f); }
static unsigned get32(const unsigned char *b) { return b[0] | b[1] << 8 | b[2] << 16 | (unsigned)b[3] << 24; }
static int make(const char *name) {
  FILE *f = fopen(name, "wb");
  seed("corpus");
  for (int r = 0; r < 4000; r++) {
    int n = r % 40 == 0 ? rnd() % BIG : rnd() % 4 ? rnd() % 900 : rnd() % 6000, bits = 9 + rnd() % 7, wrap = rnd() % 3;
    compose(data, n);
    z_stream s = {0};
    if (deflateInit2(&s, rnd() % 10, Z_DEFLATED, wrap == 0 ? -bits : wrap == 1 ? bits : bits + 16, 1 + rnd() % 9, rnd() % 5) != Z_OK) FAIL("deflateInit2");
    s.next_in = data; s.next_out = packed; s.avail_out = sizeof packed;
    for (int d = 0; d < n;) { int p = rnd() % 4 ? n - d : 1 + rnd() % (n - d); s.avail_in = p; if (deflate(&s, p == n - d ? Z_NO_FLUSH : rnd() % 4 + 1 == 4 ? Z_SYNC_FLUSH : (int)(rnd() % 4)) != Z_OK) FAIL("deflate"); d += p; }
    if (deflate(&s, Z_FINISH) != Z_STREAM_END) FAIL("deflate end");
    put32(f, wrap); put32(f, bits); put32(f, n); put32(f, (unsigned)s.total_out); fwrite(data, 1, n, f); fwrite(packed, 1, s.total_out, f);
    deflateEnd(&s);
  }
  fclose(f); return 0;
}
static long whole, broken;
static void one(int r, const unsigned char *in, int len, int wrap, int bits, const unsigned char *want, int n, int hostile) {
  z_stream s = {0}; int ret = Z_OK, done = 0, total = 0, cap = n + 700, cutin = rnd() % 2, cutout = rnd() % 2, step = 1 + rnd() % (rnd() % 2 ? 40 : 1200);
  static unsigned char all[BIG + 1000];
  s.next_in = Z_NULL;
  if (inflateInit2(&s, wrap == 0 ? -bits : wrap == 1 ? bits : bits + 32) != Z_OK) FAIL("inflateInit2");
  while (ret == Z_OK && total < cap) {
    int p = cutin ? 1 + rnd() % (rnd() % 2 ? 20 : 500) : len - done, q = cutout ? step : cap - total;
    if (p > len - done) p = len - done; if (q > cap - total) q = cap - total;
    int ie = rnd() % 4 == 0, oe = !ie && rnd() % 2;
    unsigned char *i = place(0, p, rnd() % 16, ie), *o = place(1, q, rnd() % 16, oe);
    memcpy(i, in + done, p); memset(o, 0xcc, q);
    s.next_in = i; s.avail_in = p; s.next_out = o; s.avail_out = q;
    ret = inflate(&s, rnd() % 4 ? Z_NO_FLUSH : rnd() % 2 ? Z_SYNC_FLUSH : Z_FINISH);
    guards("inflate out", r, o, q, oe); guards("inflate in", r, i, p, ie);
    int used = p - (int)s.avail_in, got = q - (int)s.avail_out;
    if (used < 0 || got < 0 || used > p || got > q) FAIL("inflate round %d counts", r);
    memcpy(all + total, o, got); done += used; total += got;
    if (ret == Z_BUF_ERROR) { if ((used || got || done < len) && total < cap) ret = Z_OK; else break; }
    if (ret == Z_OK && !used && !got && done == len) break;
  }
  if (!hostile) { if (ret != Z_STREAM_END || total != n || memcmp(all, want, n) || done != len) FAIL("round %d: %d, %d of %d bytes, %d of %d read: %s", r, ret, total, n, done, len, s.msg ? s.msg : ""); }
  // What came out before an error is a matter of how the input was cut, which is the same everywhere.
  if (ret == Z_STREAM_END) whole++; else broken++;
  mix(&ret, 4); mix(&total, 4); mix(all, total); if (s.msg) mix(s.msg, strlen(s.msg));
  inflateEnd(&s);
}
static void sums(int rounds) {
  static const unsigned starts[] = {1, 0, 0xfff0fff0, 0xfff00000, 0xfff0};
  static unsigned table[256];
  for (unsigned i = 0; i < 256; i++) { unsigned c = i; for (int k = 0; k < 8; k++) c = c & 1 ? c >> 1 ^ 0xedb88320 : c >> 1; table[i] = c; }
  for (int r = 0; r < rounds; r++) {
    int n = r % 50 == 49 ? rnd() % BIG : r % 601, end = rnd() % 4 == 0;
    unsigned char *p = place(0, n, r / 601 % 16, end); unsigned start = r % 3 ? starts[rnd() % 5] : rnd() % 65521 << 16 | rnd() % 65521;
    if (rnd() % 4 == 0) memset(p, 0xff, n); else fill(p, n);
    unsigned a = start & 0xffff, b = start >> 16, c = ~start;
    for (int i = 0; i < n; i++) a = (a + p[i]) % 65521, b = (b + a) % 65521, c = table[(c ^ p[i]) & 255] ^ c >> 8;
    if (adler32(start, p, n) != (b << 16 | a)) FAIL("adler32 round %d length %d", r, n);
    if (crc32(start, p, n) != ~c) FAIL("crc32 round %d length %d", r, n);
  }
  printf("adler32 and crc32 %d right\n", rounds);
}
static void round_trip(int rounds) {
  static unsigned char back[BIG];
  for (int r = 0; r < rounds; r++) {
    int n = r % 40 == 0 ? rnd() % BIG : rnd() % 5000; compose(data, n);
    z_stream s = {0}; int bits = 9 + rnd() % 7, raw = rnd() % 2;
    if (deflateInit2(&s, rnd() % 10, Z_DEFLATED, raw ? -bits : bits, 1 + rnd() % 9, rnd() % 5) != Z_OK) FAIL("deflateInit2");
    int bound = (int)deflateBound(&s, n), done = 0, out = 0, ret;
    do {
      int p = 1 + rnd() % (rnd() % 2 ? 300 : 40000), q = 1 + rnd() % 3000, ie = rnd() % 4 == 0; if (p > n - done) p = n - done;
      unsigned char *i = place(0, p, rnd() % 16, ie), *o = place(1, q, rnd() % 16, 0); memcpy(i, data + done, p);
      s.next_in = i; s.avail_in = p; s.next_out = o; s.avail_out = q;
      ret = deflate(&s, done + p == n ? Z_FINISH : Z_NO_FLUSH); guards("deflate out", r, o, q, 0); guards("deflate in", r, i, p, ie);
      if (ret == Z_BUF_ERROR) ret = Z_OK; if (ret != Z_OK && ret != Z_STREAM_END) FAIL("deflate round %d gave %d", r, ret);
      done += p - s.avail_in; memcpy(packed + out, o, q - s.avail_out); out += q - s.avail_out;
      if (done + p >= n && done < n) continue;
    } while (ret != Z_STREAM_END);
    deflateEnd(&s);
    z_stream u = {0}; if (inflateInit2(&u, raw ? -bits : bits) != Z_OK) FAIL("inflateInit2");
    u.next_in = packed; u.avail_in = out; u.next_out = back; u.avail_out = sizeof back;
    if (inflate(&u, Z_FINISH) != Z_STREAM_END || u.total_out != (uLong)n || memcmp(back, data, n)) FAIL("round trip %d: %d bytes", r, n);
    inflateEnd(&u); (void)bound;
  }
  printf("deflate and back %d right\n", rounds);
}
int main(int argc, char **argv) {
  if (argc < 3) return 2;
  if (!strcmp(argv[1], "make")) return make(argv[2]);
  FILE *f = fopen(argv[2], "rb"); fseek(f, 0, SEEK_END); long size = ftell(f); rewind(f);
  unsigned char *c = malloc(size); if (fread(c, 1, size, f) != (size_t)size) return 2; fclose(f);
  static unsigned char *at[4000]; int count = 0, rounds = argc > 3 ? atoi(argv[3]) : 100000;
  for (long p = 0; p < size; count++) { at[count] = c + p; p += 16 + get32(c + p + 8) + get32(c + p + 12); }
  { z_stream s = {0}; inflateInit(&s); inflateEnd(&s); }
  static unsigned char m[BIG * 2]; free(malloc(400000));
  edge = edge_end(BIG + 4 * GUARD);
  seed("whole");
  for (int r = 0; r < rounds / 4; r++) { unsigned char *e = at[r % count]; int n = get32(e + 8); one(r, e + 16 + n, get32(e + 12), get32(e), get32(e + 4), e + 16, n, 0); }
  printf("whole streams %ld %016llx\n", whole, (unsigned long long)sum); fflush(stdout); whole = 0;
  seed("hostile");
  for (int r = 0; r < rounds; r++) {
    unsigned char *e = at[rnd() % count]; int n = get32(e + 8), len = get32(e + 12), wrap = get32(e), bits = get32(e + 4);
    if (n > 8000 && rnd() % 8) { r--; continue; }
    memcpy(m, e + 16 + n, len);
    for (int k = 1 + rnd() % 3; k--;) { int p = rnd() % len; if (rnd() % 2) p %= 80; if (p >= len) continue;
      switch (rnd() % 5) { case 0: m[p] = rnd(); break; case 1: m[p] ^= 1 << rnd() % 8; break; case 2: len = p + 1; break; case 3: { int q = rnd() % len, l = 1 + rnd() % 30; if (l > len - p) l = len - p; if (l > len - q) l = len - q; memmove(m + p, m + q, l); } break; default: if (rnd() % 2) fill(m + p, len - p < 40 ? len - p : 40); else m[p] = 0xff; } }
    // A window smaller than the stream was made with makes its far distances an error.
    if (rnd() % 6 == 0) bits = 8 + rnd() % 8;
    one(r, m, len, wrap, bits, 0, n, 1);
  }
  printf("hostile streams %d %016llx: %ld came to an end, %ld did not\n", rounds, (unsigned long long)sum, whole, broken); fflush(stdout);
  sums(rounds); round_trip(rounds / 10);
  return 0;
}
