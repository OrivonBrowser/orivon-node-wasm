/* `forkpty` for an add-on. The program cannot be copied, so there is no fork; the child of vfork runs in the memory of its parent, with files, signals and a folder of its own, until it
 * executes a program or calls _exit, which is what a child of forkpty does. vfork has to stand in the function that forks, so this is a macro. What the child sets `environ` to is put back. */
#ifndef _ORIVON_ADDON_PTY_H
#define _ORIVON_ADDON_PTY_H
#include_next <pty.h>
#include <errno.h>
#include <setjmp.h>
#include <unistd.h>
#include <utmp.h>

#ifdef __cplusplus
extern "C" {
#endif
extern char **environ;
/* The C library's vfork() is a macro over a variable of each thread's own, which only the program itself can name: it says where that lies (deps/uv/src/unix/dl.c). */
extern void *uv__vfork_place(void);

/* The parent goes on by a longjmp out of these. C++ would first destroy the variables of the function they are called in, which are the parent's too, unless they are said not to throw. */
#define __ORIVON_ENDS_CHILD(name) __asm__(#name) __attribute__((__nothrow__))
int __orivon_addon_execl(const char *, const char *, ...) __ORIVON_ENDS_CHILD(execl);
int __orivon_addon_execle(const char *, const char *, ...) __ORIVON_ENDS_CHILD(execle);
int __orivon_addon_execlp(const char *, const char *, ...) __ORIVON_ENDS_CHILD(execlp);
int __orivon_addon_execv(const char *, char *const[]) __ORIVON_ENDS_CHILD(execv);
int __orivon_addon_execve(const char *, char *const[], char *const[]) __ORIVON_ENDS_CHILD(execve);
int __orivon_addon_execvp(const char *, char *const[]) __ORIVON_ENDS_CHILD(execvp);
int __orivon_addon_execvpe(const char *, char *const[], char *const[]) __ORIVON_ENDS_CHILD(execvpe);
void __orivon_addon_exit(int) __ORIVON_ENDS_CHILD(_exit);
#define execl __orivon_addon_execl
#define execle __orivon_addon_execle
#define execlp __orivon_addon_execlp
#define execv __orivon_addon_execv
#define execve __orivon_addon_execve
#define execvp __orivon_addon_execvp
#define execvpe __orivon_addon_execvpe
#define _exit __orivon_addon_exit

static inline pid_t __orivon_addon_forked(pid_t pid, int master, int slave, char **before) {
	int why = errno;
	if (pid == 0) {
		close(master);
		if (login_tty(slave) != 0) _exit(1);
		return 0;
	}
	environ = before;
	close(slave);
	if (pid < 0) close(master);
	errno = why;
	return pid;
}
#ifdef __cplusplus
}
#endif

#define forkpty(master, name, settings, size) __extension__({ \
	int *__orivon_master = (master), __orivon_slave; \
	char **volatile __orivon_environ = environ; \
	pid_t __orivon_pid = openpty(__orivon_master, &__orivon_slave, (name), (settings), (size)); \
	if (__orivon_pid == 0) { \
		__orivon_pid = __vfork_internal(setjmp(*(jmp_buf *)uv__vfork_place())); \
		__orivon_pid = __orivon_addon_forked(__orivon_pid, *__orivon_master, __orivon_slave, __orivon_environ); \
	} \
	__orivon_pid; })
#endif
