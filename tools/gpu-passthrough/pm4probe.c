// Feasibility probe for running PS4 GPU command buffers on the PS4's own GPU (Liverpool, GFX7)
// through the Linux amdgpu driver, without translating them to Vulkan.
//
// Checks, in order:
//   1. a raw PM4 indirect buffer (WRITE_DATA) submitted with amdgpu_cs_submit runs on the GFX ring;
//   2. a buffer can be mapped at a GPU virtual address we choose (guest addresses stay valid);
//   3. ordinary process memory (userptr) can be mapped at the SAME GPU address as its CPU address,
//      so the GPU sees guest memory where the game thinks it is, with no copies.
// Build on the PS4: gcc -O2 -o pm4probe pm4probe.c -ldl   (no libdrm headers needed)
#define _GNU_SOURCE
#include <dlfcn.h>
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/ioctl.h>
#include <time.h>
#include <unistd.h>

// --- libdrm_amdgpu ABI (amdgpu.h), declared here because the PS4 image has no headers ---
typedef void *dev_t_, *bo_t, *ctx_t, *list_t, *va_t;
struct bo_alloc { uint64_t size, align; uint32_t heap; uint64_t flags; };
struct ib_info { uint64_t flags, mc_addr; uint32_t size; };
struct fence_info { bo_t handle; uint32_t offset; };
struct cs_fence { ctx_t ctx; uint32_t ip_type, ip_instance, ring; uint64_t fence; };
struct cs_request {
    uint64_t flags; unsigned ip_type, ip_instance; uint32_t ring; list_t resources;
    uint32_t ndeps; struct cs_fence *deps; uint32_t nibs; struct ib_info *ibs; uint64_t seq_no;
    struct fence_info fence_info;
};
static int (*dev_init)(int, uint32_t *, uint32_t *, dev_t_ *);
static int (*bo_alloc)(dev_t_, struct bo_alloc *, bo_t *);
static int (*bo_cpu_map)(bo_t, void **);
static int (*bo_va_op)(bo_t, uint64_t, uint64_t, uint64_t, uint64_t, uint32_t);
static int (*bo_from_user)(dev_t_, void *, uint64_t, bo_t *);
static int (*va_alloc)(dev_t_, int, uint64_t, uint64_t, uint64_t, uint64_t *, va_t *, uint64_t);
static int (*bo_export)(bo_t, int, uint32_t *);
static int (*ctx_create)(dev_t_, ctx_t *);
static int (*list_create)(dev_t_, uint32_t, bo_t *, uint8_t *, list_t *);
static int (*cs_submit)(ctx_t, uint64_t, struct cs_request *, uint32_t);
static int (*fence_status)(struct cs_fence *, uint64_t, uint64_t, uint32_t *);

#define GEM_GTT 0x2
#define VA_MAP 1
#define PAGE_RWX (2 | 4 | 8)
#define PKT3(op, n) ((3u << 30) | (((n) & 0x3fff) << 16) | ((op) << 8))
#define WRITE_DATA 0x37

static dev_t_ dev;
static ctx_t ctx;

static void *sym(void *h, const char *n) {
    void *p = dlsym(h, n);
    if (!p) { fprintf(stderr, "missing %s\n", n); exit(2); }
    return p;
}

// One IB that writes `value` to GPU address `dst`; returns 0 when the CPU then sees it.
static int run_write(bo_t ib_bo, uint32_t *ib, uint64_t ib_va, bo_t *bos, int nbos,
                     uint64_t dst, volatile uint32_t *cpu_dst, uint32_t value) {
    *cpu_dst = 0;
    int n = 0;
    ib[n++] = PKT3(WRITE_DATA, 3);
    ib[n++] = (5u << 8) | (1u << 20);  // DST_SEL = memory, WR_CONFIRM
    ib[n++] = (uint32_t)dst;
    ib[n++] = (uint32_t)(dst >> 32);
    ib[n++] = value;
    while (n & 7) ib[n++] = 0xffff1000;  // type-2 NOP padding
    list_t list;
    if (list_create(dev, nbos, bos, NULL, &list)) return -1;
    struct ib_info ii = { 0, ib_va, (uint32_t)n };
    struct cs_request rq = { 0 };
    rq.ip_type = 0; rq.resources = list; rq.nibs = 1; rq.ibs = &ii;
    int r = cs_submit(ctx, 0, &rq, 1);
    if (r) { printf("  submit failed: %d\n", r); return -1; }
    struct cs_fence f = { ctx, 0, 0, 0, rq.seq_no };
    uint32_t done = 0;
    r = fence_status(&f, 2000000000ull, 0, &done);
    if (r || !done) { printf("  fence: r=%d done=%u\n", r, done); return -1; }
    return *cpu_dst == value ? 0 : -1;
}

int main(void) {
    void *h = dlopen("libdrm_amdgpu.so.1", RTLD_NOW);
    if (!h) { fprintf(stderr, "%s\n", dlerror()); return 2; }
    dev_init = sym(h, "amdgpu_device_initialize"); bo_alloc = sym(h, "amdgpu_bo_alloc");
    bo_cpu_map = sym(h, "amdgpu_bo_cpu_map"); bo_va_op = sym(h, "amdgpu_bo_va_op");
    bo_from_user = sym(h, "amdgpu_create_bo_from_user_mem"); va_alloc = sym(h, "amdgpu_va_range_alloc");
    ctx_create = sym(h, "amdgpu_cs_ctx_create"); bo_export = sym(h, "amdgpu_bo_export"); list_create = sym(h, "amdgpu_bo_list_create");
    cs_submit = sym(h, "amdgpu_cs_submit"); fence_status = sym(h, "amdgpu_cs_query_fence_status");

    int fd = open("/dev/dri/renderD128", O_RDWR | O_CLOEXEC);
    uint32_t maj, min;
    if (fd < 0 || dev_init(fd, &maj, &min, &dev) || ctx_create(dev, &ctx)) { puts("FAIL init"); return 1; }
    printf("amdgpu %u.%u\n", maj, min);

    // IB buffer, mapped wherever the driver likes.
    struct bo_alloc a = { 4096, 4096, GEM_GTT, 0 };
    bo_t ib_bo; void *ib_cpu; uint64_t ib_va; va_t vh;
    if (bo_alloc(dev, &a, &ib_bo) || bo_cpu_map(ib_bo, &ib_cpu) ||
        va_alloc(dev, 0, 4096, 4096, 0, &ib_va, &vh, 0) || bo_va_op(ib_bo, 0, 4096, ib_va, PAGE_RWX, VA_MAP)) {
        puts("FAIL ib buffer"); return 1;
    }

    // 1. plain target buffer
    bo_t t_bo; void *t_cpu; uint64_t t_va;
    bo_alloc(dev, &a, &t_bo); bo_cpu_map(t_bo, &t_cpu);
    va_alloc(dev, 0, 4096, 4096, 0, &t_va, &vh, 0); bo_va_op(t_bo, 0, 4096, t_va, PAGE_RWX, VA_MAP);
    bo_t l1[2] = { ib_bo, t_bo };
    printf("1 raw PM4 WRITE_DATA      : %s\n",
           run_write(ib_bo, ib_cpu, ib_va, l1, 2, t_va, t_cpu, 0xC0FFEE01) ? "FAIL" : "OK");

    // 2. buffer at a GPU address we pick
    uint64_t fixed = 0x200000000ull, got = 0;
    bo_t f_bo; void *f_cpu;
    bo_alloc(dev, &a, &f_bo); bo_cpu_map(f_bo, &f_cpu);
    int r2 = va_alloc(dev, 0, 4096, 4096, fixed, &got, &vh, 0);
    int ok2 = !r2 && got == fixed && !bo_va_op(f_bo, 0, 4096, fixed, PAGE_RWX, VA_MAP);
    bo_t l2[2] = { ib_bo, f_bo };
    printf("2 fixed GPU address 0x%llx: %s\n", (unsigned long long)fixed,
           ok2 && !run_write(ib_bo, ib_cpu, ib_va, l2, 2, fixed, f_cpu, 0xC0FFEE02) ? "OK" : "FAIL");

    // 3. process memory at GPU address == CPU address (identity map of guest memory)
    size_t sz = 1 << 20;
    void *want = (void *)0x7e0000000ull;  // below 40 bits, like shadPS4's guest area
    void *mem = mmap(want, sz, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANONYMOUS | MAP_FIXED_NOREPLACE, -1, 0);
    bo_t u_bo;
    int ok3 = mem == want && !bo_from_user(dev, mem, sz, &u_bo);
    uint64_t ua = (uint64_t)(uintptr_t)mem, ugot = 0;
    ok3 = ok3 && !va_alloc(dev, 0, sz, 4096, ua, &ugot, &vh, 0) && ugot == ua &&
          !bo_va_op(u_bo, 0, sz, ua, PAGE_RWX, VA_MAP);
    bo_t l3[2] = { ib_bo, u_bo };
    printf("3 userptr at its own addr : %s\n",
           ok3 && !run_write(ib_bo, ib_cpu, ib_va, l3, 2, ua + 64, (uint32_t *)((char *)mem + 64), 0xC0FFEE03)
               ? "OK" : "FAIL");

    // 4. shared memfd memory (shadPS4 backs PS4 "direct memory" with a memfd) high in the
    //    40-bit range, again at GPU address == CPU address. Tries several guest-like addresses.
    uint64_t highs[] = { 0x600000000ull, 0x680000000ull, 0x700000000ull };  // inside the 32 GB GPU VA
    int mfd = memfd_create("probe-dmem", 0);
    ftruncate(mfd, sz);
    for (int i = 0; i < 3; i++) {
        void *w = (void *)(uintptr_t)highs[i];
        void *m = mmap(w, sz, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_FIXED_NOREPLACE, mfd, 0);
        bo_t m_bo; uint64_t mg = 0;
        int ok = m == w && !bo_from_user(dev, m, sz, &m_bo) &&
                 !va_alloc(dev, 0, sz, 4096, highs[i], &mg, &vh, 0) && mg == highs[i] &&
                 !bo_va_op(m_bo, 0, sz, highs[i], PAGE_RWX, VA_MAP);
        bo_t l4[2] = { ib_bo, m_bo };
        printf("4 memfd at 0x%010llx     : %s\n", (unsigned long long)highs[i],
               ok && !run_write(ib_bo, ib_cpu, ib_va, l4, 2, highs[i] + 128, (uint32_t *)((char *)m + 128), 0xC0FFEE04)
                   ? "OK" : "FAIL");
    }

    // 6. the other way round: GPU memory first (a GTT buffer), exported as a dma-buf and mapped
    //    into the process at the guest address, and into the GPU at the same address. shadPS4
    //    would back PS4 direct memory with this instead of a plain memfd.
    for (int i = 0; i < 3; i++) {
        struct bo_alloc g = { sz, 4096, GEM_GTT, 0 };
        bo_t g_bo; uint32_t dfd = 0; uint64_t gg = 0;
        void *w = (void *)(uintptr_t)(highs[i] + 0x10000000ull);
        int st = bo_alloc(dev, &g, &g_bo) ? 1 : bo_export(g_bo, 2 /* dma_buf_fd */, &dfd) ? 2 : 0;
        void *m = st ? MAP_FAILED : mmap(w, sz, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_FIXED_NOREPLACE, (int)dfd, 0);
        if (!st && m != w) st = 3;
        if (!st && (va_alloc(dev, 0, sz, 4096, (uint64_t)(uintptr_t)w, &gg, &vh, 0) || gg != (uint64_t)(uintptr_t)w)) st = 4;
        if (!st && bo_va_op(g_bo, 0, sz, gg, PAGE_RWX, VA_MAP)) st = 5;
        bo_t l6[2] = { ib_bo, g_bo };
        if (!st && run_write(ib_bo, ib_cpu, ib_va, l6, 2, gg + 256, (uint32_t *)((char *)m + 256), 0xC0FFEE06)) st = 6;
        printf("6 GPU bo at 0x%010llx    : %s (step %d)\n", (unsigned long long)(uintptr_t)w, st ? "FAIL" : "OK", st);
    }

    // 7. shared memfd through the raw USERPTR ioctl without ANONONLY (libdrm always sets it):
    //    this is how shadPS4's existing memfd-backed direct memory could be mirrored as it is.
    {
        int (*get_fd)(dev_t_) = sym(dlopen("libdrm_amdgpu.so.1", RTLD_NOW), "amdgpu_device_get_fd");
        int (*bo_import)(dev_t_, int, uint32_t, void *) = sym(dlopen("libdrm_amdgpu.so.1", RTLD_NOW), "amdgpu_bo_import");
        struct { uint64_t addr, size; uint32_t flags, handle; } up = { 0 };
        uint64_t at = 0x780000000ull, ug = 0;
        int st = 0;
        void *m = mmap((void *)(uintptr_t)at, sz, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_FIXED_NOREPLACE, mfd, 0);
        if (m != (void *)(uintptr_t)at) st = 1;
        up.addr = at; up.size = sz; up.flags = 4 | 8;  // VALIDATE | REGISTER
        if (!st && ioctl(get_fd(dev), 0xC0186451, &up)) { st = 2; perror("  userptr ioctl"); }
        struct { bo_t bo; uint64_t size; } imp = { 0 };
        if (!st && bo_import(dev, 1 /* kms */, up.handle, &imp)) st = 3;
        if (!st && (va_alloc(dev, 0, sz, 4096, at, &ug, &vh, 0) || ug != at)) st = 4;
        if (!st && bo_va_op(imp.bo, 0, sz, at, PAGE_RWX, VA_MAP)) st = 5;
        bo_t l7[2] = { ib_bo, imp.bo };
        if (!st && run_write(ib_bo, ib_cpu, ib_va, l7, 2, at + 512, (uint32_t *)((char *)m + 512), 0xC0FFEE07)) st = 6;
        printf("7 memfd raw userptr       : %s (step %d)\n", st ? "FAIL" : "OK", st);
    }

    // 5. cost of one submit (the per-frame overhead a passthrough path pays instead of per-draw work)
    struct timespec t0, t1;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    for (int i = 0; i < 200; i++) run_write(ib_bo, ib_cpu, ib_va, l1, 2, t_va, t_cpu, 0xC0FF0000 + i);
    clock_gettime(CLOCK_MONOTONIC, &t1);
    printf("5 submit+wait round trip  : %.1f us\n",
           ((t1.tv_sec - t0.tv_sec) * 1e9 + (t1.tv_nsec - t0.tv_nsec)) / 200 / 1000.0);
    return 0;
}
