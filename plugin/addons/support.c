/* What an add-on has of its own beside C++'s library: `syscall`, which the program cannot offer, since the C library's own brings the memory that processes share and a program with
 * that is rewritten whole. Here a number goes to the function of the C library that does it, else to the host, which has Linux's numbers. */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/futex.h>
#include <stdarg.h>
#include <sys/mman.h>
#include <sys/random.h>
#include <sys/syscall.h>
#include <time.h>
#include <unistd.h>

__attribute__((import_module("orivon_32v1"), import_name("syscall")))
long long ask_host(int number, long long a, long long b, long long c, long long d, long long e, long long f);

#define OF_HOST(name) __attribute__((import_module("wasix_32v1"), import_name(#name)))
OF_HOST(futex_wait) int host_wait(const int *at, int value, const void *timeout, unsigned char *woken);
OF_HOST(futex_wake) int host_wake(const int *at, unsigned char *woken);

/* Waiting and waking alone, as libraries with locks of their own use them. A thread waits in the host, so that it still takes signals and the libraries that others open. */
static long futex(const int *at, int operation, int value, const struct timespec *timeout) {
	unsigned char woken = 0;
	long count = 0;
	switch (operation & ~(FUTEX_PRIVATE_FLAG | FUTEX_CLOCK_REALTIME)) {
	case FUTEX_WAIT:;
		struct { unsigned char given; unsigned long long nanoseconds; } within = { timeout != 0, timeout ? timeout->tv_sec * 1000000000ull + timeout->tv_nsec : 0 };
		if (__atomic_load_n(at, __ATOMIC_SEQ_CST) != value) return errno = EAGAIN, -1;
		int failed = host_wait(at, value, &within, &woken);
		if (failed == 0 && woken) return 0;
		errno = failed == 0 ? ETIMEDOUT : __atomic_load_n(at, __ATOMIC_SEQ_CST) != value ? EAGAIN : EINTR;
		return -1;
	case FUTEX_WAKE:
		for (; count < value && host_wake(at, &woken) == 0 && woken; count++) {}
		return count;
	}
	errno = ENOSYS;
	return -1;
}

long __orivon_syscall_fn(long number, ...) {
	long a[6];
	va_list list;
	va_start(list, number);
	for (int i = 0; i < 6; i++) a[i] = va_arg(list, long);
	va_end(list);
	switch (number) {
	case SYS_read: return read((int)a[0], (void *)a[1], (size_t)a[2]);
	case SYS_write: return write((int)a[0], (void *)a[1], (size_t)a[2]);
	case SYS_close: return close((int)a[0]);
	case SYS_getpid: return getpid();
	case SYS_getppid: return getppid();
	case SYS_gettid: return gettid();
	case SYS_getrandom: return getrandom((void *)a[0], (size_t)a[1], (unsigned)a[2]);
	case SYS_futex:
	case SYS_futex_time64: return futex((const int *)a[0], (int)a[1], (int)a[2], (const struct timespec *)a[3]);
	case SYS_munmap: return munmap((void *)a[0], (size_t)a[1]);
	case SYS_mprotect: return mprotect((void *)a[0], (size_t)a[1], (int)a[2]);
	case SYS_madvise: return madvise((void *)a[0], (size_t)a[1], (int)a[2]);
	}
	long long said = ask_host((int)number, a[0], a[1], a[2], a[3], a[4], a[5]);
	if (said >= 0 || said < -4095) return (long)said;
	errno = (int)-said;
	return -1;
}
