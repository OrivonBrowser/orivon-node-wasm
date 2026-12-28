// Speeds of simdjson: bench/run.sh simdjson
#include <cstring>
#include <string>
#include "simdjson.h"
#include "bench.h"
int main(int argc, char **argv) {
  only = argc > 1 ? argv[1] : nullptr;
  std::string j = "{\"items\":[";
  for (int i = 0; i < 1000; i++) j += std::string(i ? ",\n  " : "") + "{\"id\": " + std::to_string(i) + ", \"name\": \"a longer item name number " + std::to_string(i) + "\", \"v\": " + std::to_string(i) + ".5, \"tags\": [\"x\", \"y\"]}";
  j += "]}";
  simdjson::padded_string p(j);
  simdjson::dom::parser parser;
  BENCH("parse", "MB/s", j.size() / 1e6, { if (parser.parse(p).error()) exit(1); });
}
