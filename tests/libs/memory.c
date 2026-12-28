#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>
/* the answers of the byte loop, at every length and offset, at the end of a page */
static int c0(const unsigned char*a,const unsigned char*b,size_t n){for(volatile size_t i=0;i<n;i++)if(a[i]!=b[i])return a[i]-b[i];return 0;}
static const void*h0(const unsigned char*a,int v,size_t n){for(volatile size_t i=0;i<n;i++)if(a[i]==(unsigned char)v)return a+i;return 0;}
static int s(int x){return (x>0)-(x<0);} 
int (*volatile mc)(const void*,const void*,size_t)=memcmp; void*(*volatile mh)(const void*,int,size_t)=memchr;
int main(){unsigned char*p=mmap(0,65536*2,3,MAP_PRIVATE|MAP_ANONYMOUS,-1,0),*q=malloc(70000);long bad=0,n=0;srand(5);
 for(int len=0;len<200;len++)for(int off=0;off<17;off++)for(int k=0;k<12;k++){unsigned char*a=p+65536*2-len-off,*b=q+off+k;for(int i=0;i<len;i++)a[i]=b[i]=rand()&3;if(len&&k>2){a[rand()%len]^=rand()&255;if(k>8)b[rand()%len]^=128;}
  n++;if(s(mc(a,b,len))!=s(c0(a,b,len)))bad++;int v=k<6?rand()&3:200|0x700;if(k>8&&len)a[rand()%len]=200;if(mh(a,v,len)!=h0(a,v,len))bad++;}
 printf("%ld cases, %ld wrong\n",n,bad);
 unsigned char*x=malloc(65536),*y=malloc(65536);memset(x,7,65536);memset(y,7,65536);struct timespec t,u;for(int w=0;w<2;w++){clock_gettime(CLOCK_MONOTONIC,&t);long r=0;for(int i=0;i<4000;i++)r+=mc(x,y,65536)+(mh(x,9,65536)!=0);clock_gettime(CLOCK_MONOTONIC,&u);if(getenv("T"))printf("%ld: %.2f us both\n",r,((u.tv_sec-t.tv_sec)*1e9+u.tv_nsec-t.tv_nsec)/4e6);}
 return bad!=0;}
