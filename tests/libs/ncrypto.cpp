#include <cstdio>
#include "ncrypto.h"
int main() {
  const unsigned char msg[] = "node in a tab";
  ncrypto::Buffer<const unsigned char> in{msg, sizeof msg - 1};
  auto d = ncrypto::hashDigest(in, ncrypto::Digest::SHA256);
  std::printf("sha256 ");
  for (size_t i = 0; i < d.size(); i++) std::printf("%02x", static_cast<unsigned char *>(d.get())[i]);
  ncrypto::BignumPointer n(BN_new());
  BN_set_word(n.get(), 0xfeedface);
  std::printf("\nbignum %zu bytes\n", n.byteLength());
  unsigned char r[32] = {0};
  std::printf("csprng %d, cipher %d\n", ncrypto::CSPRNG(r, sizeof r), ncrypto::Cipher::FromName("aes-256-gcm").getKeyLength());
}
