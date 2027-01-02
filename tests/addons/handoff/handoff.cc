// Two threads that take turns in one V8, each handing it to the other in the
// middle of its own calls, as isolated-vm does.
//   start(f)  another thread that calls f() once it has its turn
//   pass()    the turn goes to the other thread, and comes back
//   finish()  gives turns until the other thread is through; its exception, or
//             undefined
#include <node.h>

#include <condition_variable>
#include <mutex>
#include <string>
#include <thread>

namespace {

std::mutex mutex;
std::condition_variable changed;
int turn = 0;
bool other_runs = false;
std::string failure;
v8::Global<v8::Function> body;
v8::Global<v8::Context> realm;
std::thread other;
thread_local int me = 0;

void Give(int to) {
  std::lock_guard<std::mutex> hold(mutex);
  turn = to;
  changed.notify_all();
}

void Await() {
  std::unique_lock<std::mutex> hold(mutex);
  changed.wait(hold, [] { return turn == me; });
}

void Pass(v8::Isolate* isolate) {
  if (!other_runs) return;
  isolate->Exit();
  {
    v8::Unlocker unlocked(isolate);
    Give(1 - me);
    Await();
  }
  isolate->Enter();
}

void Other(v8::Isolate* isolate) {
  me = 1;
  Await();
  {
    v8::Locker locked(isolate);
    v8::Isolate::Scope isolate_scope(isolate);
    v8::HandleScope handles(isolate);
    v8::Local<v8::Context> context = realm.Get(isolate);
    v8::Context::Scope context_scope(context);
    v8::TryCatch caught(isolate);
    v8::Local<v8::Value> result;
    if (!body.Get(isolate)
             ->Call(context, v8::Undefined(isolate), 0, nullptr)
             .ToLocal(&result)) {
      failure = *v8::String::Utf8Value(isolate, caught.Exception());
    }
    body.Reset();
    realm.Reset();
    other_runs = false;
  }
  Give(0);
}

void Start(const v8::FunctionCallbackInfo<v8::Value>& args) {
  v8::Isolate* isolate = args.GetIsolate();
  body.Reset(isolate, args[0].As<v8::Function>());
  realm.Reset(isolate, isolate->GetCurrentContext());
  failure.clear();
  other_runs = true;
  other = std::thread(Other, isolate);
}

void PassTurn(const v8::FunctionCallbackInfo<v8::Value>& args) {
  Pass(args.GetIsolate());
}

void Finish(const v8::FunctionCallbackInfo<v8::Value>& args) {
  v8::Isolate* isolate = args.GetIsolate();
  while (other_runs) Pass(isolate);
  other.join();
  if (!failure.empty()) {
    args.GetReturnValue().Set(
        v8::String::NewFromUtf8(isolate, failure.c_str()).ToLocalChecked());
  }
}

void Init(v8::Local<v8::Object> exports) {
  NODE_SET_METHOD(exports, "start", Start);
  NODE_SET_METHOD(exports, "pass", PassTurn);
  NODE_SET_METHOD(exports, "finish", Finish);
}

}  // namespace

NODE_MODULE(NODE_GYP_MODULE_NAME, Init)
