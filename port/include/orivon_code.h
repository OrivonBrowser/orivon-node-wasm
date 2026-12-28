// WebAssembly that a program writes while it runs: what Orivon's WASIX host offers a compiler inside a program. The whole
// contract is in the README of the host (src/shim/wasix/README.md, "Code a program makes"). For C and C++.
//
// Answers are 0 or more, or minus an errno: -EINVAL (refused, and one console line says why), -EFAULT, -ENOMEM, -ENOTSUP
// (the program is linked without --growable-table). None of them takes a signal; only orivon_code_slots waits for other threads.
//
// A module's bytes import from "e": "m" the memory, "t" the function table, "0", "1", ... what the calling thread's table holds
// at `imports[0]`, `imports[1]`, ...; and from "x", by name, what the program or a kept module exports. A program exports what
// its assembler declares (a global, a table, a tag) when it is linked with -Wl,--export=<name>; "memory", "__stack_pointer" and
// "__indirect_function_table" are always there.

#ifndef ORIVON_CODE_H_
#define ORIVON_CODE_H_

#ifndef __orivon__
#error "orivon_code.h is for programs compiled for Orivon"
#endif

#ifdef __cplusplus
extern "C" {
#endif

#define ORIVON_CODE_IMPORT_(name) __attribute__((import_module("orivon_32v1"), import_name(name)))

/** Adds `count` slots to the function table, at the same numbers in every thread, and answers the first. Reserve many at once. */
ORIVON_CODE_IMPORT_("code_slots") int orivon_code_slots(int count);

/** Puts one function of the program in `count` slots from `first` on, in the calling thread alone. */
ORIVON_CODE_IMPORT_("code_fill") int orivon_code_fill(int first, int count, void* function);

/**
 * Compiles a module and puts its exports "0", "1", ... in `slots[0]`, `slots[1]`, ... of the calling thread's table. With no slots the
 * module puts its functions in tables itself: by a segment, or in its start function, which may call what it imports but not suspend.
 */
ORIVON_CODE_IMPORT_("code_install")
int orivon_code_install(const void* bytes, int length, const unsigned* imports, int import_count, const unsigned* slots, int slot_count);

/** Compiles a module and keeps its exports under "x" for the modules this thread makes after it, for as long as it runs. */
ORIVON_CODE_IMPORT_("code_keep") int orivon_code_keep(const void* bytes, int length);

ORIVON_CODE_IMPORT_("syscall")
long long orivon_code_ask_(int number, long long a, long long b, long long c, long long d, long long e, long long f);

/**
 * 1 where the host has all four, 0 where it is older: calling one of them there ends the program, so this is asked first. The answer never
 * changes while a program runs.
 */
static inline int orivon_code_available(void) {
  const long long bits = orivon_code_ask_(1000000, 0, 0, 0, 0, 0, 0);
  // Bit 8: slots, fill and install. Bit 16: keep, and imports from "x". A host older than the question answers minus an errno.
  return bits > 0 && (bits & 24) == 24;
}

#undef ORIVON_CODE_IMPORT_

#ifdef __cplusplus
}
#endif

#endif  // ORIVON_CODE_H_
