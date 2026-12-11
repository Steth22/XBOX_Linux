#include <dlfcn.h>
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
typedef void *h_t;
int main(void){void*h=dlopen("libdrm_amdgpu.so.1",RTLD_NOW);
int(*init)(int,uint32_t*,uint32_t*,h_t*)=dlsym(h,"amdgpu_device_initialize");
int(*va)(h_t,int,uint64_t,uint64_t,uint64_t,uint64_t*,h_t*,uint64_t)=dlsym(h,"amdgpu_va_range_alloc");
int(*vf)(h_t)=dlsym(h,"amdgpu_va_range_free");
h_t d,v;uint32_t a,b;init(open("/dev/dri/renderD128",O_RDWR),&a,&b,&d);
uint64_t lo=0x200000000ull,hi=0x10000000000ull,g; /* find the highest 2 MB block that can be placed */
while(hi-lo>0x200000){uint64_t m=((lo+hi)/2)&~0x1fffffull;if(!va(d,0,0x200000,0x200000,m,&g,&v,0)&&g==m){vf(v);lo=m;}else hi=m;}
printf("max GPU VA ~ 0x%llx (%llu GB)\n",(unsigned long long)lo,(unsigned long long)(lo>>30));
uint64_t lows[]={0x1000ull,0x100000ull,0x800000ull,0x10000000ull};
for(int i=0;i<4;i++){int r=va(d,0,0x1000,0x1000,lows[i],&g,&v,0);printf("low 0x%llx: %s\n",(unsigned long long)lows[i],!r&&g==lows[i]?"ok":"no");if(!r)vf(v);}
return 0;}
