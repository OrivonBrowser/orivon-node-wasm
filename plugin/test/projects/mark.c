/* Marks each path read from the input as one that may be started: the host keeps the mode of a file in its own record.
   A line `path<tab>target` is a link it makes, which the host keeps there too. */
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
int main(void) {
  char path[8192];
  int red = 0;
  while (fgets(path, sizeof path, stdin)) {
    path[strcspn(path, "\n")] = 0;
    char *target = strchr(path, '\t');
    if (target) *target++ = 0;
    if (*path && (target ? symlink(target, path) : chmod(path, 0755))) { perror(path); red = 1; }
  }
  return red;
}
