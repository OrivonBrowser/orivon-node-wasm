// The published vectors as OpenSSL's own tests hold them (test/recipes/30-test_evp_data/*.txt: NIST CAVP, SP 800-38A, IEEE 1619, RFC 8439, RFC 8452, Wycheproof...).
// kat <file>...: runs every stanza this knows how to run and compares with the answer in the file; prints what was right, wrong and not tried.
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <openssl/evp.h>
#include <openssl/pem.h>
#include <openssl/core_names.h>
#include <openssl/provider.h>
#include <openssl/err.h>
#define KV 64
static char *names[KV], *vals[KV], pem[20000];
static int nkv, line;
struct key { char name[120]; EVP_PKEY *k; } *keys; static int nkeys;
static const char *get(const char *n) { for (int i = 0; i < nkv; i++) if (!strcmp(names[i], n)) return vals[i]; return 0; }
struct bytes { unsigned char *p; size_t n; int there; };
static struct bytes hex(const char *v) {
  struct bytes b = {0, 0, 0};
  if (!v) return b;
  size_t l = strlen(v); b.there = 1; b.p = malloc(l + 32);
  if (*v == '"') { b.n = l - 2; memcpy(b.p, v + 1, b.n); return b; }
  for (size_t i = 0; i + 1 < l; i += 2) { unsigned x; sscanf(v + i, "%2x", &x); b.p[b.n++] = x; }
  return b;
}
static struct bytes val(const char *n) { return hex(get(n)); }
static EVP_PKEY *key(const char *n, size_t l) { for (int i = 0; i < nkeys; i++) if (strlen(keys[i].name) == l && !memcmp(keys[i].name, n, l)) return keys[i].k; return 0; }
static const char *why;
static int same(struct bytes want, const unsigned char *got, size_t n) { return want.n == n && !memcmp(want.p, got, n); }
// 1 the answer of the file, 0 not, -1 refused by the library on the way.
static int cipher1(const EVP_CIPHER *ci, int enc, int inplace, int cut) {
  struct bytes k = val("Key"), iv = val("IV"), pt = val("Plaintext"), ct = val("Ciphertext"), tag = val("Tag");
  struct bytes in = enc ? pt : ct, want = enc ? ct : pt;
  int mode = EVP_CIPHER_get_mode(ci), n = 0, m = 0, r = -1, aead = !!(EVP_CIPHER_get_flags(ci) & EVP_CIPH_FLAG_AEAD_CIPHER) && tag.there;
  int siv = mode == EVP_CIPH_SIV_MODE || mode == EVP_CIPH_GCM_SIV_MODE, once = siv || mode == EVP_CIPH_CCM_MODE || mode == EVP_CIPH_XTS_MODE || mode == EVP_CIPH_WRAP_MODE || get("CTSMode");
  unsigned char *buf = malloc(in.n + 128), *out = inplace ? buf : malloc(in.n + 128), t[32];
  EVP_CIPHER_CTX *c = EVP_CIPHER_CTX_new();
  memcpy(buf, in.p, in.n);
  EVP_CIPHER_CTX_set_flags(c, EVP_CIPHER_CTX_FLAG_WRAP_ALLOW);
  if (!EVP_CipherInit_ex2(c, ci, 0, 0, enc, 0)) goto end;
  if (get("CTSMode")) { OSSL_PARAM p[2] = {OSSL_PARAM_construct_utf8_string("cts_mode", (char *)get("CTSMode"), 0), OSSL_PARAM_construct_end()}; if (!EVP_CIPHER_CTX_set_params(c, p)) goto end; }
  if (iv.there && aead && !siv && EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_IVLEN, (int)iv.n, 0) <= 0) goto end;
  // A tag shorter than 16 bytes is announced before it is set.
  if (mode == EVP_CIPH_OCB_MODE && !enc && tag.there && EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, (int)tag.n, 0) <= 0) goto end;
  if (iv.there && (!aead || siv) && (size_t)EVP_CIPHER_CTX_get_iv_length(c) != iv.n) goto end;
  if (tag.there && (!enc || mode == EVP_CIPH_CCM_MODE || mode == EVP_CIPH_OCB_MODE) && EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_SET_TAG, (int)tag.n, enc ? 0 : tag.p) <= 0) goto end;
  if ((size_t)EVP_CIPHER_CTX_get_key_length(c) != k.n && EVP_CIPHER_CTX_set_key_length(c, (int)k.n) <= 0) goto end;
  if (!EVP_CipherInit_ex2(c, 0, k.p, iv.there ? iv.p : 0, enc, 0)) goto end;
  EVP_CIPHER_CTX_set_padding(c, 0);
  if (mode == EVP_CIPH_CCM_MODE && !EVP_CipherUpdate(c, 0, &m, 0, (int)in.n)) goto end;
  for (int i = 0; i < nkv; i++) if (!strcmp(names[i], "AAD")) {
    struct bytes a = hex(vals[i]);
    int half = cut && !once ? (int)a.n / 2 : 0;
    if (half && !EVP_CipherUpdate(c, 0, &m, a.p, half)) goto end;
    if ((a.n || siv) && !EVP_CipherUpdate(c, 0, &m, a.p + half, (int)a.n - half)) goto end;
  }
  if (cut && !once) { for (size_t d = 0; d < in.n;) { size_t p = 1 + (d * 7 + in.n) % 37; if (p > in.n - d) p = in.n - d; if (!EVP_CipherUpdate(c, out + n, &m, buf + d, (int)p)) goto end; n += m; d += p; } }
  else if ((in.n || once) && !EVP_CipherUpdate(c, out, &m, buf, (int)in.n)) goto end; else if (in.n || once) n = m;
  if (!(mode == EVP_CIPH_CCM_MODE && !enc)) { if (!EVP_CipherFinal_ex(c, out + n, &m)) goto end; n += m; }
  r = same(want, out, n);
  if (get("NextIV")) { struct bytes next = val("NextIV"); unsigned char u[16]; if (!EVP_CIPHER_CTX_get_updated_iv(c, u, sizeof u) || memcmp(u, next.p, next.n)) r = 0; }
  if (enc && tag.there && (EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_AEAD_GET_TAG, (int)tag.n, t) <= 0 || memcmp(t, tag.p, tag.n))) r = 0;
end:
  EVP_CIPHER_CTX_free(c); return r;
}
static int docipher(void) {
  const char *op = get("Operation"), *res = get("Result");
  if (get("SetTagLate") || get("TLSAAD") || get("Rounds") || get("KeyBits") || get("Speed")) { why = "a way to call that this does not have"; return 2; }
  EVP_CIPHER *ci = EVP_CIPHER_fetch(0, get("Cipher"), 0);
  if (!ci) { why = "no such cipher here"; return 2; }
  int right = 1;
  for (int enc = 0; enc < 2; enc++) {
    if (op && (strncasecmp(op, "ENC", 3) == 0) != enc) continue;
    for (int w = 0; w < 4; w++) {
      if ((w & 1) && EVP_CIPHER_get_mode(ci) == EVP_CIPH_WRAP_MODE) continue;
      int r = cipher1(ci, enc, w & 1, w >> 1);
      if (res ? r == 1 && !strstr(res, "MISMATCH") : r != 1) { right = 0; printf("  %s %s, way %d: %d\n", get("Cipher"), enc ? "encrypt" : "decrypt", w, r); }
    }
    // An error the file expects only one way round is not asked for the other way.
    if (res && !op && enc == 0) break;
  }
  EVP_CIPHER_free(ci); return right;
}
static int dodigest(void) {
  EVP_MD *md = EVP_MD_fetch(0, get("Digest"), 0);
  if (!md || get("Result")) { why = "no such hash here"; return 2; }
  struct bytes want = val("Output"); int count = get("Count") ? atoi(get("Count")) : 1;
  EVP_MD_CTX *c = EVP_MD_CTX_new(); unsigned char out[4096]; unsigned n = 0; OSSL_PARAM p[3], *q = p;
  for (int i = 0; i < nkv; i++) if (!strcmp(names[i], "Ctrl")) {
    char *v = strchr(vals[i], ':'); int l = (int)(v - vals[i]);
    if (l == 13 && !strncmp(vals[i], "function-name", 13)) *q++ = OSSL_PARAM_construct_utf8_string("function-name", v + 1, 0);
    else if (l == 13 && !strncmp(vals[i], "customization", 13)) *q++ = OSSL_PARAM_construct_utf8_string("customization", v + 1, 0);
  }
  *q = OSSL_PARAM_construct_end();
  if (!EVP_DigestInit_ex2(c, md, p)) return 0;
  // Input is followed by how many copies of it there are; Count is how often all of them go in, where the first Input stands.
  int first = 1;
  for (int i = 0; i < nkv; i++) if (!strcmp(names[i], "Input")) {
    struct bytes in = hex(vals[i]); int copies = i + 1 < nkv && !strcmp(names[i + 1], "Ncopy") ? atoi(vals[i + 1]) : 1;
    if (first) copies *= count; first = 0;
    while (copies--) EVP_DigestUpdate(c, in.p, in.n);
  }
  if (get("XOF") || EVP_MD_xof(md)) { n = (unsigned)want.n; if (!EVP_DigestFinalXOF(c, out, n)) return 0; } else EVP_DigestFinal_ex(c, out, &n);
  EVP_MD_CTX_free(c); return same(want, out, n);
}
static int domac(void) {
  for (int i = 0; i < nkv; i++) if (!strcmp(names[i], "Ctrl") && strncmp(vals[i], "xof:", 4) && strncmp(vals[i], "size:", 5)) { why = "a way to call that this does not have"; return 2; }
  if (get("Ctrl") && !strcmp(get("Ctrl"), "size:2097152")) { why = "an answer of 2 MB"; return 2; }
  if (get("Result")) { why = "an error of the arguments"; return 2; }
  const char *name = get("MAC"), *alg = get("Algorithm"); 
  if (!strcasecmp(name, "SipHash") || !strcasecmp(name, "BLAKE2BMAC") || !strcasecmp(name, "BLAKE2SMAC")) { why = "not touched"; return 2; }
  EVP_MAC *mac = EVP_MAC_fetch(0, name, 0); if (!mac) { why = "no such mac here"; return 2; }
  EVP_MAC_CTX *c = EVP_MAC_CTX_new(mac); OSSL_PARAM p[8], *q = p;
  struct bytes k = val("Key"), in = val("Input"), want = val("Output"), iv = val("IV"), cu = val("Custom"); size_t n = 0, size = want.n; unsigned char out[4096]; int xof = 1;
  if (alg) *q++ = OSSL_PARAM_construct_utf8_string(!strcasecmp(name, "HMAC") ? "digest" : "cipher", (char *)alg, 0);
  if (iv.there) *q++ = OSSL_PARAM_construct_octet_string("iv", iv.p, iv.n);
  if (cu.there) *q++ = OSSL_PARAM_construct_octet_string("custom", cu.p, cu.n);
  for (int i = 0; i < nkv; i++) if (!strcmp(names[i], "Ctrl")) {
    if (!strncmp(vals[i], "xof:", 4)) xof = atoi(vals[i] + 4), *q++ = OSSL_PARAM_construct_int("xof", &xof); else if (!strncmp(vals[i], "size:", 5)) size = atoi(vals[i] + 5); }
  if (get("XOF")) *q++ = OSSL_PARAM_construct_int("xof", &xof);
  if (!strncasecmp(name, "KMAC", 4)) *q++ = OSSL_PARAM_construct_size_t("size", &size);
  *q = OSSL_PARAM_construct_end();
  if (!EVP_MAC_init(c, k.p, k.n, p) || !EVP_MAC_update(c, in.p, in.n) || !EVP_MAC_final(c, out, &n, sizeof out)) return 0;
  EVP_MAC_CTX_free(c); return same(want, out, n);
}
static int ctrls(EVP_PKEY_CTX *c) {
  for (int i = 0; i < nkv; i++) if (!strcmp(names[i], "Ctrl")) { char b[300]; snprintf(b, sizeof b, "%s", vals[i]); char *v = strchr(b, ':'); if (!v) return 0; *v++ = 0; if (EVP_PKEY_CTX_ctrl_str(c, b, v) <= 0) return 0; }
  return 1;
}
static int dopkey(const char *op) {
  const char *name = get(op), *res = get("Result"), *colon = strchr(name, ':'); EVP_PKEY *k = key(name, strlen(name));
  if (!strcmp(op, "PrivPubKeyPair")) { EVP_PKEY *a = key(name, colon - name), *b = key(colon + 1, strlen(colon + 1)); if (!a || !b) { why = "no key"; return 2; } return (EVP_PKEY_eq(a, b) == 1) == !res; }
  if (!k) { why = "key of a kind left out here"; return 2; }
  if (get("CtrlInit") || get("KeyVersion")) { why = "a way to call that this does not have"; return 2; }
  EVP_PKEY_CTX *c = EVP_PKEY_CTX_new_from_pkey(0, k, 0); unsigned char out[5000]; size_t n = sizeof out; int r = -1;
  struct bytes in = val("Input"), want = val("Output");
  if (!strcmp(op, "Derive")) {
    want = val("SharedSecret"); if (!want.there) want = val("Output");
    EVP_PKEY *p = get("PeerKey") ? key(get("PeerKey"), strlen(get("PeerKey"))) : 0;
    if (p && EVP_PKEY_derive_init(c) > 0 && ctrls(c) && EVP_PKEY_derive_set_peer(c, p) > 0 && EVP_PKEY_derive(c, out, &n) > 0) r = same(want, out, n);
  } else if (!strcmp(op, "Verify")) { if (EVP_PKEY_verify_init(c) > 0 && ctrls(c)) r = EVP_PKEY_verify(c, want.p, want.n, in.p, in.n) == 1 ? 1 : -1; }
  else if (!strcmp(op, "VerifyRecover")) { if (EVP_PKEY_verify_recover_init(c) > 0 && ctrls(c) && EVP_PKEY_verify_recover(c, out, &n, in.p, in.n) > 0) r = same(want, out, n); }
  else if (!strcmp(op, "Decrypt")) { if (EVP_PKEY_decrypt_init(c) > 0 && ctrls(c) && EVP_PKEY_decrypt(c, out, &n, in.p, in.n) > 0) r = same(want, out, n); }
  else if (!strcmp(op, "Sign")) { if (EVP_PKEY_sign_init(c) > 0 && ctrls(c) && EVP_PKEY_sign(c, out, &n, in.p, in.n) > 0) r = same(want, out, n); }
  EVP_PKEY_CTX_free(c); ERR_clear_error();
  return res ? r != 1 : r == 1;
}
static int stanza(void) {
  if (get("Availablein") && !strstr(get("Availablein"), "default") && !strstr(get("Availablein"), "legacy")) { why = "for the FIPS provider alone"; return 2; }
  if (get("PrivateKey") || get("PublicKey") || get("PrivateKeyRaw") || get("PublicKeyRaw") || get("ParamKey")) {
    const char *pr = get("PrivateKey"), *pu = get("PublicKey"); EVP_PKEY *k = 0;
    if (!pr && !pu) { why = "raw key"; return 2; }
    if (*pem) { BIO *b = BIO_new_mem_buf(pem, -1); k = pr ? PEM_read_bio_PrivateKey(b, 0, 0, 0) : PEM_read_bio_PUBKEY(b, 0, 0, 0); BIO_free(b); ERR_clear_error(); }
    if (!k) { why = "key of a kind left out here"; return 2; }
    keys = realloc(keys, (nkeys + 1) * sizeof *keys); snprintf(keys[nkeys].name, 120, "%s", pr ? pr : pu); keys[nkeys++].k = k; return 3;
  }
  if (get("Cipher")) return docipher();
  if (get("Digest")) return dodigest();
  if (get("MAC")) return domac();
  for (int v = 0; v < 2; v++) { const char *name = get(v ? "DigestVerify" : "DigestSign"), *kn = get("Key"); if (!name) continue;
    EVP_PKEY *k = kn ? key(kn, strlen(kn)) : 0; if (!k || get("CtrlInit")) { why = "a way to call that this does not have"; return 2; }
    EVP_MD_CTX *c = EVP_MD_CTX_new(); EVP_PKEY_CTX *pc = 0; const char *d = *name && strcmp(name, "NULL") ? name : 0; struct bytes in = val("Input"), want = val("Output"); unsigned char out[5000]; size_t n = sizeof out; int r = -1;
    if (v) { if (EVP_DigestVerifyInit_ex(c, &pc, d, 0, 0, k, 0) > 0 && ctrls(pc)) r = EVP_DigestVerify(c, want.p, want.n, in.p, in.n) == 1 ? 1 : -1; }
    else if (EVP_DigestSignInit_ex(c, &pc, d, 0, 0, k, 0) > 0 && ctrls(pc) && EVP_DigestSign(c, out, &n, in.p, in.n) > 0) r = same(want, out, n);
    EVP_MD_CTX_free(c); ERR_clear_error(); return get("Result") ? r != 1 : r == 1; }
  static const char *ops[] = {"Derive", "PrivPubKeyPair", "Verify", "VerifyRecover", "Decrypt", "Sign"};
  for (int i = 0; i < 6; i++) if (get(ops[i])) return dopkey(ops[i]);
  why = "another kind of test"; return 2;
}
int main(int argc, char **argv) {
  int bad = 0; static char l[200000];
  OSSL_PROVIDER_load(0, "default"); OSSL_PROVIDER_load(0, "legacy");
  for (int f = 1; f < argc; f++) {
    FILE *in = fopen(argv[f], "r"); int n[4] = {0}, at = 0, more = 1; struct { const char *w; int n; } skip[20] = {{0, 0}}; char first[80] = "";
    if (!in) { printf("no %s\n", argv[f]); return 2; }
    line = nkv = 0; *pem = 0;
    while (more) {
      more = fgets(l, sizeof l, in) != 0; line++;
      if (!more) *l = 0;
      l[strcspn(l, "\r\n")] = 0;
      if (*l == '#') continue;
      if (*l == 0) {
        if (!nkv) { *pem = 0; continue; }
        if (nkv == 1 && !strcmp(names[0], "Title")) ; else {
          why = ""; int r = stanza(); n[r]++;
          if (r == 0) { bad = 1; snprintf(first, sizeof first, "%s", names[0]); printf("WRONG %s:%d %s = %s\n", argv[f], at, names[0], vals[0]); }
          if (r == 2) for (int i = 0; i < 20; i++) if (!skip[i].w || !strcmp(skip[i].w, why)) { skip[i].w = why; skip[i].n++; break; }
        }
        for (int i = 0; i < nkv; i++) free(names[i]); 
        nkv = 0; *pem = 0; continue;
      }
      if (!strncmp(l, "-----BEGIN", 10) || *pem) { strcat(strcat(pem, l), "\n"); continue; }
      char *e = strchr(l, '='); if (!e || nkv == KV) continue;
      if (!nkv) at = line;
      names[nkv] = strdup(l); vals[nkv] = names[nkv] + (e - l) + 1; names[nkv][e - l] = 0;
      for (char *q = names[nkv] + strlen(names[nkv]); q > names[nkv] && q[-1] == ' ';) *--q = 0;
      while (*vals[nkv] == ' ') vals[nkv]++;
      for (char *q = vals[nkv] + strlen(vals[nkv]); q > vals[nkv] && q[-1] == ' ';) *--q = 0;
      // A Title in a stanza of its own lines says nothing.
      if (!strcmp(names[nkv], "Title")) { free(names[nkv]); continue; }
      nkv++;
    }
    fclose(in);
    const char *base = strrchr(argv[f], '/'); base = base ? base + 1 : argv[f];
    printf("%-28s right %d wrong %d keys %d not tried %d", base, n[1], n[0], n[3], n[2]);
    for (int i = 0; i < 20 && skip[i].w; i++) printf("%s %d %s", i ? "," : ":", skip[i].n, skip[i].w);
    puts(""); fflush(stdout);
  }
  return bad;
}
