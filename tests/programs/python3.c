// Stands on the tests' disk as /usr/bin/python3, for the tests that start a program on a terminal: `python3 tools/pseudo-tty.py <program> <arguments>`. It does what that script does
// (tools/pseudo-tty.py of Node.js, line for line) and nothing else of Python.
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <pty.h>
#include <spawn.h>
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <termios.h>
#include <unistd.h>

extern char **environ;

// Returns 1 at the end of `from`.
static int copy(int from, int to) {
	char data[256];
	ssize_t size = read(from, data, sizeof data), kept = 0;
	if (size <= 0) return 1;
	if (to == 1) {
		// As the script: a terminal may echo ^D as one byte, which is no output of the program.
		for (ssize_t i = 0; i < size; i++)
			if ((unsigned char)data[i] >= ' ' || strchr("\t\n\r\f", data[i])) data[kept++] = data[i];
	} else kept = size;
	for (ssize_t done = 0; done < kept;) {
		ssize_t n = write(to, data + done, kept - done);
		if (n < 0) return 1;
		done += n;
	}
	return 0;
}

int main(int argc, char **argv) {
	size_t length = argc > 1 ? strlen(argv[1]) : 0;
	if (argc < 3 || length < 13 || strcmp(argv[1] + length - 13, "pseudo-tty.py")) {
		fprintf(stderr, "python3: there is no Python here, only what tools/pseudo-tty.py does\n");
		return 127;
	}
	int parent, child;
	if (openpty(&parent, &child, NULL, NULL, NULL)) { perror("openpty"); return 1; }
	struct termios mode;
	tcgetattr(child, &mode);
	mode.c_oflag &= ~ONLCR;
	mode.c_lflag &= ~ECHOCTL;
	tcsetattr(child, TCSANOW, &mode);
	char name[64];
	if (ttyname_r(child, name, sizeof name)) { perror("ttyname"); return 1; }

	// A session of its own, whose terminal is the first one it opens.
	posix_spawn_file_actions_t actions;
	posix_spawnattr_t how;
	posix_spawn_file_actions_init(&actions);
	posix_spawn_file_actions_addclose(&actions, parent);
	posix_spawn_file_actions_addopen(&actions, 0, name, O_RDWR, 0);
	posix_spawn_file_actions_adddup2(&actions, 0, 1);
	posix_spawn_file_actions_adddup2(&actions, 0, 2);
	posix_spawn_file_actions_addclose(&actions, child);
	posix_spawnattr_init(&how);
	posix_spawnattr_setflags(&how, POSIX_SPAWN_SETSID);
	pid_t pid;
	int failed = posix_spawn(&pid, argv[2], &actions, &how, argv + 2, environ);
	if (failed) { fprintf(stderr, "%s: %s\n", argv[2], strerror(failed)); return 1; }
	close(child);

	struct pollfd fds[2] = {{.fd = 0, .events = POLLIN}, {.fd = parent, .events = POLLIN}};
	for (;;) {
		if (poll(fds, 2, -1) < 0) {
			if (errno == EINTR) continue;
			perror("poll");
			return 1;
		}
		if (fds[0].revents && copy(0, parent)) fds[0].fd = -1;
		if (fds[1].revents && copy(parent, 1)) return 0;
	}
}
