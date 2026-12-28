// A database in a file, written by two threads with a connection each.
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include "sqlite3.h"
static const char *path = "/tmp/node-build-sqlite.db";
static void run(sqlite3 *db, const char *sql) {
  char *e = 0;
  if (sqlite3_exec(db, sql, 0, 0, &e) != SQLITE_OK) { printf("%s: %s\n", sql, e); exit(1); }
}
static int show(void *u, int n, char **v, char **names) {
  for (int i = 0; i < n; i++) printf("%s=%s ", names[i], v[i] ? v[i] : "NULL");
  puts("");
  return 0;
}
static void *writer(void *arg) {
  sqlite3 *db;
  if (sqlite3_open(path, &db)) exit(2);
  sqlite3_busy_timeout(db, 30000);
  for (int i = 0; i < 100; i++) {
    char sql[128];
    snprintf(sql, sizeof sql, "insert into t(who, n) values(%d, %d)", (int)(long)arg, i);
    run(db, sql);
  }
  sqlite3_close(db);
  return 0;
}
int main(int argc, char **argv) {
  printf("sqlite %s threadsafe %d\n", sqlite3_libversion(), sqlite3_threadsafe());
  for (int wal = 0; wal < 2; wal++) {
    unlink(path);
    sqlite3 *db;
    if (sqlite3_open(path, &db)) return 1;
    run(db, wal ? "pragma journal_mode=wal" : "pragma journal_mode=delete");
    run(db, "create table t(who int, n int)");
    pthread_t a, b;
    pthread_create(&a, 0, writer, (void *)1);
    pthread_create(&b, 0, writer, (void *)2);
    pthread_join(a, 0);
    pthread_join(b, 0);
    sqlite3_exec(db, "select count(*) c, sum(n) s, count(distinct who) w from t", show, 0, 0);
    sqlite3_exec(db, "pragma integrity_check", show, 0, 0);
    sqlite3_exec(db, "pragma journal_mode", show, 0, 0);
    sqlite3_exec(db, "select json_extract('{\"a\":[1,2]}', '$.a[1]') j, sin(1.0) m", show, 0, 0);
    run(db, "create virtual table f using fts5(x); insert into f values('one two three')");
    sqlite3_exec(db, "select * from f where f match 'two'", show, 0, 0);
    sqlite3_close(db);
  }
  unlink(path);
  return 0;
}
