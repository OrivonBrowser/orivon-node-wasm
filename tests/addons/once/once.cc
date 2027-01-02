// Static objects of a function and std::call_once, asked by eight threads at once: each is made once and seen whole by all; one whose maker throws is made by the next.
#include <node_api.h>
#include <atomic>
#include <chrono>
#include <mutex>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>
static std::atomic<int> made, wrong, threw;
template <int N> struct Object { int value = 0; std::string text; Object() { made++; if (N % 7 == 0) std::this_thread::sleep_for(std::chrono::milliseconds(2)); text = std::string(40, 'a' + N % 26); value = N; } };
template <int N> const Object<N>& get() { static Object<N> one; return one; }
template <int N> void ask() { if constexpr (N > 0) { const auto& o = get<N>(); if (o.value != N || o.text != std::string(40, 'a' + N % 26)) wrong++; ask<N - 1>(); } }
static std::atomic<int> tries; static int bad() { static int x = [] { if (tries++ < 3) { std::this_thread::sleep_for(std::chrono::milliseconds(3)); throw std::runtime_error("no"); } return 5; }(); return x; }
static std::once_flag flag; static std::atomic<int> ran, tried;
static napi_value Run(napi_env env, napi_callback_info) {
  std::atomic<bool> go{false}; std::vector<std::thread> all; std::atomic<int> five{0};
  for (int i = 0; i < 8; i++) all.emplace_back([&] { while (!go) {} ask<200>();
    for (;;) try { if (bad() == 5) five++; break; } catch (const std::runtime_error&) { threw++; }
    for (;;) try { std::call_once(flag, [] { if (tried++ < 2) throw 1; std::this_thread::sleep_for(std::chrono::milliseconds(2)); ran++; }); break; } catch (int) { threw++; } if (ran != 1) wrong++; });
  go = true; for (auto& t : all) t.join();
  std::string s = "made " + std::to_string(made) + " wrong " + std::to_string(wrong) + " threw " + std::to_string(threw) + " five " + std::to_string(five) + " ran " + std::to_string(ran);
  napi_value r; napi_create_string_utf8(env, s.c_str(), s.size(), &r); return r; }
NAPI_MODULE_INIT() { napi_value f; napi_create_function(env, "run", 3, Run, nullptr, &f); return f; }
