// The vector code of zlib (adler32, the hash slide, chunk copies in inflate, crc32) beside the scalar code of Linux's build where it has
// none for this: 100,000 rounds of random data, lengths, offsets, levels and cuts. Compressed bytes, sums and the round trip.
#include <stdlib.h>
#include <string.h>
#include "zlib.h"
#include "rounds.h"
#define MAX (200 * 1024)
static unsigned char in[MAX + 64], out[MAX * 2 + 1024], back[MAX + 64];
static void data(unsigned char *p, int n) {
  int kind = rnd() % 4;
  for (int i = 0; i < n;) {
    if (kind == 0) p[i++] = rnd();
    else if (kind == 1) p[i++] = 'a' + rnd() % 4;
    else if (i > 4 && rnd() % 3) { int d = 1 + rnd() % (rnd() % 2 ? 32 : i < 32768 ? i : 32768); if (d > i) d = i; int l = 3 + rnd() % (rnd() % 4 ? 30 : 258); while (l-- && i < n) p[i] = p[i - d], i++; }
    else p[i++] = 32 + rnd() % (kind == 2 ? 16 : 90);
  }
}
int main(void) {
  seed("sums");
  fill(in, MAX);
  for (int r = 1; r <= ROUNDS; r++) {
    int len = length(r % 100 ? 6000 : MAX), off = rnd() % 64;
    if (rnd() % 64 == 0) memset(in + off, 0xff, len); else fill(in + off, len < 64 ? len : 64);
    uLong a = adler32(rnd() % 65521 | (rnd() % 65521) << 16, in + off, len), c = crc32(rnd(), in + off, len);
    mix(&a, 4); mix(&c, 4);
    report("sums", r);
  }
  seed("pack");
  for (int r = 1; r <= ROUNDS; r++) {
    int len = length(r % 200 ? 3000 : MAX), off = rnd() % 16, level = rnd() % 10, wbits = 9 + rnd() % 7, wrap = rnd() % 3;
    data(in + off, len);
    z_stream s = {0};
    if (deflateInit2(&s, level, Z_DEFLATED, wrap == 0 ? wbits : wrap == 1 ? wbits + 16 : -wbits, 1 + rnd() % 9, rnd() % 5) != Z_OK) return 1;
    s.next_in = in + off; s.next_out = out;
    int cuts = rnd() % 3 == 0, err = Z_OK;
    while (err == Z_OK) {
      uInt left = len - (s.next_in - (in + off));
      s.avail_in = cuts && left > 1 ? 1 + rnd() % left : left;
      s.avail_out = cuts ? 1 + rnd() % 700 : sizeof out - s.total_out;
      err = deflate(&s, s.avail_in == left ? Z_FINISH : rnd() % 4 ? Z_NO_FLUSH : Z_SYNC_FLUSH);
    }
    if (err != Z_STREAM_END) return 2;
    uLong n = s.total_out;
    mix(out, n);
    deflateEnd(&s);
    z_stream u = {0};
    if (inflateInit2(&u, wrap == 0 ? 15 : wrap == 1 ? 31 : -15) != Z_OK) return 3;
    u.next_in = out; u.next_out = back + off;
    int pieces = rnd() % 2;
    for (err = Z_OK; err == Z_OK;) {
      u.avail_in = pieces ? 1 + rnd() % 900 : n - u.total_in;
      if (u.avail_in > n - u.total_in) u.avail_in = n - u.total_in;
      u.avail_out = pieces ? 1 + rnd() % 900 : len + 1 - u.total_out;
      if (u.avail_out > len + 1 - u.total_out) u.avail_out = len + 1 - u.total_out;
      err = inflate(&u, Z_NO_FLUSH);
    }
    if (err != Z_STREAM_END || u.total_out != (uLong)len || memcmp(back + off, in + off, len)) { printf("round %d: inflate %d, %lu of %d\n", r, err, u.total_out, len); return 4; }
    inflateEnd(&u);
    report("pack", r);
  }
  return 0;
}
