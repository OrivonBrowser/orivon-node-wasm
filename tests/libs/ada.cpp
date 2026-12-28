#include <cstdio>
#include <string>
#include "ada.h"
int main() {
  const char *urls[] = {"HTTP://user:pw@Ex\xc3\xa4mple.com:80/a/./b/../c?q=1#f", "file:///etc/passwd", "ws://[::1]:8080/", "not a url", "https://0x7f.1/"};
  for (const char *u : urls) {
    auto r = ada::parse<ada::url_aggregator>(u);
    std::printf("%s -> %s\n", u, r ? std::string(r->get_href()).c_str() : "invalid");
  }
}
