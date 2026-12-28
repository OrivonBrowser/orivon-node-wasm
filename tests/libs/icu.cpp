// Collation, numbers, dates, line breaks and a converter: all read ICU's data.
#include <cstdio>
#include <memory>
#include <string>
#include "unicode/brkiter.h"
#include "unicode/coll.h"
#include "unicode/datefmt.h"
#include "unicode/numfmt.h"
#include "unicode/ucnv.h"
#include "unicode/ulocdata.h"
#include "unicode/unistr.h"
using namespace icu;
static std::string u8(const UnicodeString &s) { std::string o; s.toUTF8String(o); return o; }
int main() {
  UErrorCode e = U_ZERO_ERROR;
  std::unique_ptr<Collator> c(Collator::createInstance(Locale("sv", "SE"), e));
  if (U_FAILURE(e)) { std::printf("collator: %s\n", u_errorName(e)); return 1; }
  std::printf("sv %d\n", (int)c->compare(UnicodeString::fromUTF8("\xc3\xb6"), UnicodeString("z"), e));
  for (const char *loc : {"de_DE", "ja_JP", "ar_EG", "fr_FR"}) {
    UnicodeString n, d;
    std::unique_ptr<NumberFormat> f(NumberFormat::createCurrencyInstance(Locale(loc), e));
    f->format(1234567.5, n);
    std::unique_ptr<DateFormat> df(DateFormat::createDateTimeInstance(DateFormat::kFull, DateFormat::kShort, Locale(loc)));
    df->adoptTimeZone(TimeZone::createTimeZone("Asia/Tokyo"));
    df->format(1800000000000.0, d);
    std::printf("%s %s | %s\n", loc, u8(n).c_str(), u8(d).c_str());
  }
  std::unique_ptr<BreakIterator> b(BreakIterator::createWordInstance(Locale("th"), e));
  UnicodeString th = UnicodeString::fromUTF8("\xe0\xb8\xaa\xe0\xb8\xa7\xe0\xb8\xb1\xe0\xb8\xaa\xe0\xb8\x94\xe0\xb8\xb5\xe0\xb8\x84\xe0\xb8\xa3\xe0\xb8\xb1\xe0\xb8\x9a");
  b->setText(th);
  int words = 0;
  for (int32_t i = b->first(); b->next() != BreakIterator::DONE; i++) words++;
  UConverter *cv = ucnv_open("Shift_JIS", &e);
  UChar out[8];
  int32_t n = ucnv_toUChars(cv, out, 8, "\x93\xfa\x96\x7b", 4, &e);
  ucnv_close(cv);
  std::printf("thai words %d, sjis %d %04x %04x, %s\n", words, n, out[0], out[1], u_errorName(e));
}
