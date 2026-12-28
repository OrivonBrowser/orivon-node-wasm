// Stands in for node.wasm in the plugin's tests: runs no JavaScript. It reads the lines `// standin: <word> <rest>` of the
// script it is given and does them, so a real project that native Node runs also says what this program should do.
//   print <text> | env <NAME> | cat <file> | size <file> | count <dir> | write <file> <text> | args | cwd
//   echo (a line of input) | spawn-self | listen <port> [file to answer with] | exit <code>
#include <arpa/inet.h>
#include <dirent.h>
#include <netinet/in.h>
#include <spawn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>

extern char **environ;

static void show(const char *path) {
	FILE *file = fopen(path, "rb");
	if (!file) { perror(path); return; }
	char bytes[4096];
	for (size_t got; (got = fread(bytes, 1, sizeof bytes, file)) > 0;) fwrite(bytes, 1, got, stdout);
	fclose(file);
}

static void count(const char *dir, long *files, long *bytes) {
	DIR *d = opendir(dir);
	if (!d) return;
	for (struct dirent *entry; (entry = readdir(d));) {
		if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, "..")) continue;
		char path[4096];
		struct stat s;
		snprintf(path, sizeof path, "%s/%s", dir, entry->d_name);
		if (stat(path, &s)) continue;
		if (S_ISDIR(s.st_mode)) count(path, files, bytes);
		else { ++*files; *bytes += s.st_size; }
	}
	closedir(d);
}

static int serve(int port, const char *file) {
	int server = socket(AF_INET, SOCK_STREAM, 0);
	struct sockaddr_in at = { .sin_family = AF_INET, .sin_port = htons(port), .sin_addr.s_addr = htonl(INADDR_ANY) };
	if (server < 0 || bind(server, (struct sockaddr *)&at, sizeof at) || listen(server, 16)) { perror("listen"); return 1; }
	printf("listening on http://localhost:%d\n", port);
	fflush(stdout);
	for (;;) {
		int client = accept(server, 0, 0);
		if (client < 0) { perror("accept"); return 1; }
		char request[4096];
		ssize_t got = read(client, request, sizeof request - 1);
		if (got > 0) {
			static char body[65536];
			size_t length = 0;
			FILE *in = file[0] ? fopen(file, "rb") : 0;
			if (in) { length = fread(body, 1, sizeof body, in); fclose(in); }
			else length = (size_t)snprintf(body, sizeof body, "hello from the stand-in\n");
			dprintf(client, "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: %zu\r\nConnection: close\r\n\r\n", length);
			write(client, body, length);
		}
		close(client);
	}
}

int main(int argc, char **argv) {
	setvbuf(stdout, 0, _IOLBF, 0);
	if (argc > 1 && !strcmp(argv[1], "--child")) { puts("child: started"); return 7; }
	int at = 1;
	while (at < argc && argv[at][0] == '-') at++;
	if (at >= argc) { fputs("standin: no script\n", stderr); return 9; }
	FILE *script = fopen(argv[at], "r");
	if (!script) { perror(argv[at]); return 1; }
	static char lines[64][512];
	int n = 0;
	for (char line[512]; n < 64 && fgets(line, sizeof line, script);) {
		if (strncmp(line, "// standin: ", 12)) continue;
		line[strcspn(line, "\r\n")] = 0;
		strcpy(lines[n++], line + 12);
	}
	fclose(script);
	for (int i = 0; i < n; i++) {
		char *rest = strchr(lines[i], ' ');
		if (rest) *rest++ = 0;
		else rest = "";
		const char *word = lines[i];
		if (!strcmp(word, "print")) puts(rest);
		else if (!strcmp(word, "env")) printf("%s=%s\n", rest, getenv(rest) ? getenv(rest) : "(unset)");
		else if (!strcmp(word, "cat")) show(rest);
		else if (!strcmp(word, "size")) { struct stat s; if (stat(rest, &s)) perror(rest); else printf("%s: %lld bytes\n", rest, (long long)s.st_size); }
		else if (!strcmp(word, "count")) { long files = 0, bytes = 0; count(rest, &files, &bytes); printf("%s: %ld files, %ld bytes\n", rest, files, bytes); }
		else if (!strcmp(word, "write")) {
			char *text = strchr(rest, ' ');
			if (text) *text++ = 0;
			FILE *out = fopen(rest, "a");
			if (!out) perror(rest);
			else { fprintf(out, "%s\n", text ? text : ""); fclose(out); }
		} else if (!strcmp(word, "args")) { for (int a = 0; a < argc; a++) printf("argv[%d]=%s\n", a, argv[a]); }
		else if (!strcmp(word, "cwd")) { char cwd[1024]; printf("cwd=%s\n", getcwd(cwd, sizeof cwd) ? cwd : "?"); }
		else if (!strcmp(word, "echo")) { char line[512]; if (fgets(line, sizeof line, stdin)) printf("read: %s", line); }
		else if (!strcmp(word, "spawn-self")) {
			pid_t pid;
			char *child[] = { "node", "--child", 0 };
			int error = posix_spawn(&pid, "/usr/bin/node", 0, 0, child, environ);
			if (error) printf("spawn-self: %s\n", strerror(error));
			else { int status; waitpid(pid, &status, 0); printf("spawn-self: child exited %d\n", WEXITSTATUS(status)); }
		} else if (!strcmp(word, "listen")) {
			char *file = strchr(rest, ' ');
			if (file) *file++ = 0;
			return serve(atoi(rest), file ? file : "");
		} else if (!strcmp(word, "exit")) return atoi(rest);
	}
	return 0;
}
