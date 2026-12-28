// Reads an ELF program, adds a section and reads it again: what LIEF does for single executable applications.
#include <cstdio>
#include <string>
#include "LIEF/ELF.hpp"
int main(int argc, char **argv) {
  auto b = LIEF::ELF::Parser::parse(argv[1]);
  if (!b) { std::puts("no parse"); return 1; }
  std::printf("entry %llx, %zu sections, %zu segments\n", (unsigned long long)b->entrypoint(), b->sections().size(), b->segments().size());
  LIEF::ELF::Section s(".orivon");
  s.content({'h', 'i'});
  b->add(s, false);
  b->write(argv[2]);
  auto again = LIEF::ELF::Parser::parse(argv[2]);
  auto *got = again ? again->get_section(".orivon") : nullptr;
  std::printf("added section: %zu bytes\n", got ? (size_t)got->content().size() : 0);
}
