#include <cstdio>
#include <string>
#include "simdjson.h"
int main() {
  std::string j = "{\"items\":[";
  for (int i = 0; i < 5000; i++) j += std::string(i ? "," : "") + "{\"id\":" + std::to_string(i) + ",\"name\":\"item \\u00e9 " + std::to_string(i) + "\",\"v\":" + std::to_string(i) + ".5}";
  j += "]}";
  simdjson::dom::parser p;
  simdjson::dom::element doc = p.parse(simdjson::padded_string(j));
  long long ids = 0;
  double sum = 0;
  for (auto it : doc["items"].get_array()) { ids += int64_t(it["id"]); sum += double(it["v"]); }
  std::printf("%zu bytes, ids %lld, v %.1f, last %s\n", j.size(), ids, sum, std::string(std::string_view(doc["items"].at(4999)["name"])).c_str());
  std::printf("%s\n", simdjson::error_message(p.parse(simdjson::padded_string(std::string("{\"a\":}"))).error()));
  std::printf("minified %s\n", simdjson::to_string(p.parse(simdjson::padded_string(std::string(" [1, 2.5 , \"x\" ] ")))).c_str());
  std::fprintf(stderr, "kernel %s\n", std::string(simdjson::get_active_implementation()->name()).c_str());
}
