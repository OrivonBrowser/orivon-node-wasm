#include <cstdio>
#include <string>
#include "merve.h"
int main() {
  auto r = lexer::parse_commonjs("exports.a = 1; module.exports.b = 2; Object.defineProperty(exports, 'c', { value: 3 }); __export(require('./d'))");
  if (!r) { std::puts("no result"); return 1; }
  for (auto &e : r->exports) std::printf("export %s\n", std::string(lexer::get_string_view(e)).c_str());
  for (auto &e : r->re_exports) std::printf("reexport %s\n", std::string(lexer::get_string_view(e)).c_str());
  std::printf("bad %d\n", (int)!lexer::parse_commonjs("import x from 'y'"));
}
