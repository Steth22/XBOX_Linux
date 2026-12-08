# PS4 Slim: compatibility and smoothness plan

Status: **nothing below is tested on the PS4 yet.** Mark results here as they come in.

## 1. Inventory (read-only)
Run on the PS4: `/usr/libexec/urax/urax-diag` -> prints the report path under
`~/.local/state/uraxos/`. Fill in:

| Item | Value | Tested |
|---|---|---|
| UraxOS / kernel / Mesa | | no |
| Vulkan device(s) and driver (radv or llvmpipe?) | | no |
| Vulkan apiVersion vs DXVK version in use | | no |
| OpenGL renderer | | no |
| Audio sink | | no |
| Controller (cable / Bluetooth separately) | | no |
| PSI available / cgroups v2 | | no |

If the only Vulkan device is llvmpipe (Lavapipe), DXVK and vkd3d-proton are CPU-rendered:
use WineD3D for comparison and do not count those games as supported.

## 2. Compatibility ladder
Native Linux app > Wine (Windows programs) > Proton (Steam games).
D3D9/10/11: DXVK (needs a matching Vulkan level) vs WineD3D (OpenGL) as comparison.
D3D12: vkd3d-proton only, extra driver features required. Per-game settings only, never global.
Online / anti-cheat: tested per game, no bypass attempts.

First three tests:
1. Navigate Urax with the controller only (library, search, volume, launch, back).
2. Extract a known archive with 7-Zip for Windows under Wine; compare file hashes.
3. A fixed scene in a light offline game the owner owns; record versions, driver, audio,
   controller, save, quit and reopen.

## 3. Measure before tuning
Same scene, 3 runs each: idle background / during a fixed extraction / extraction deferred.
Record: first button response, frame time p95/p99 (MangoHud log), audio dropouts.
Separate first run (shader cache) from later runs. Average FPS or free RAM alone is not success.
Only if background work is proven to hurt: defer Urax-managed downloads, indexing and
extraction while a game runs, resume after exit or crash.

## 4. Console experience
Controller-only paths, visible focus ring, large text, Arabic/English input, notifications to
history during play, offline library/saves/settings. Small trusted app list first. Show source and
permissions; uninstall separate from deleting data. A Wine prefix is organisation, not isolation.
Updates: download / verify / stage / activate as separate steps, show staging space, keep a
previous version to roll back to, never auto-replace a conflicting save, export saves locally.
