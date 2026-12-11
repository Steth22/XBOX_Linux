# PS4 games on the PS4's own GPU (shadPS4 "native GPU" mode)

Bug #10: Minecraft runs 60 FPS looking at the ground and 10-20 FPS looking ahead. Frame time
follows the draw count: shadPS4 parses every PM4 draw, builds a pipeline key and records Vulkan on
one 1.6 GHz Jaguar core, and Mesa turns it back into PM4. On a real PS4 the host GPU is the guest
GPU (Liverpool, GFX7), so the guest's own PM4 and GCN shader binaries can run as they are.

## Verified on the owner's PS4 (2026-12-11, tools/gpu-passthrough)
| Check | Result |
|---|---|
| Raw PM4 IB (WRITE_DATA) through amdgpu_cs_submit, GFX ring | OK |
| Buffer at a GPU VA we choose | OK |
| Anonymous process memory (userptr) at GPU VA == CPU VA | OK |
| GTT BO exported as dma-buf, mmapped at a fixed CPU VA and mapped at the same GPU VA | OK |
| memfd (shadPS4's dmem backing) via libdrm userptr | refused (ANONONLY) |
| GB_TILE_MODE0-26 / MACROTILE table loaded by Linux vs shadPS4's PS4 tile modes | identical |
| Usable GPU VA (amdgpu.vm_size default) | 0x100000 .. ~0x800000000 (32 GB) |
| Minecraft's direct-memory mappings | 0x200200000 .. 0x31e800000 (inside) |
| Submit + fence wait round trip | ~57 us per submit (per frame, not per draw) |
| GTT limit / RAM | 5 GB GTT, 5.9 GB RAM + 2 GB VRAM carve-out |

## Design
1. Direct memory from the GPU (src/core/kernel/address_space.cpp, Linux Impl):
   with URAX_NATIVE_GPU=1, PS4 direct memory comes from amdgpu GTT BOs in 64 MB chunks,
   created on first use (a 6 GB BO up front would take all RAM). Each chunk is exported as a
   dma-buf: mmapped into backing_base (the emulator's own view) and, on every guest Map() of
   that physical range, mmapped at the guest VA and mapped with amdgpu_bo_va_op at the same GPU
   VA (Unmap undoes both). Guest VAs above the GPU VA limit are logged (needs amdgpu.vm_size,
   a boot setting: owner decision; not needed for Minecraft).
2. Native submit (src/video_core/amdgpu/liverpool.cpp SubmitGfx / SubmitAsc):
   the DCB/CCB spans are guest addresses, valid on the GPU as they are: submit them as IBs
   (CCB with AMDGPU_IB_FLAG_CE, ACB on a compute ring). A light CPU pass still walks the packets
   for what the guest's OS would do around the GPU (EOP/EOS interrupts -> equeue events, flips,
   Sony-only NOP markers, labels), but skips draw/state translation, which is the cost today.
   Guest labels written by the GPU are visible to the CPU directly (GTT is snooped).
3. Present (src/core/libraries/videoout/driver.cpp + renderer_vulkan presenter):
   at flip, wait on the frame's fence, then show the guest framebuffer: first step reuses the
   texture cache path from guest memory (upload + detile, ~8 MB per 1080p frame); later import
   the chunk dma-buf into Vulkan to avoid the copy.
4. Fallback: without the variable, shadPS4 runs unchanged.

## Order of work and how each step is checked
1. Memory: run Minecraft with GPU-backed dmem but the normal Vulkan renderer. Pass: plays as
   before (proves chunked dma-buf backing and GPU mirrors do not break the emulator).
2. One frame: native submit of a captured DCB next to the Vulkan path, compare the guest
   framebuffer bytes with what Vulkan drew. Pass: the menu frame matches.
3. Full native: Vulkan rasterizer off, present from guest memory. Pass: menu at 60 FPS, world
   frame time measured looking ahead (target 16.7 ms).
4. Hardening: GPU hangs (amdgpu context reset -> back to the Vulkan path), sync, sound, saves.

## Risks
- Packets or registers the guest OS sets that Linux's kernel/firmware state differs from
  (clear state, GDS/GWS, ordered append, user config registers).
- Interrupt-driven guest waits need the light pass to raise the same events at the right time.
- A bad guest IB can hang the GFX ring; amdgpu recovers with a GPU reset (the console session
  survives on Liverpool? to be checked on step 2).
