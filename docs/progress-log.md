# UraxOS progress log

## Done (design phase, in the HTML mockup v5)
- Approved logo (vector trace in `assets/logo/logo-vector-traced.svg`; a clean hand-made SVG is still wanted).
- Boot flow: power button, chime, boot screen (logo outline glow, then fill, text "Booting" only), profile picker (users, Guest, New user, optional PIN), welcome, Home.
- Home: tile band, per-app backgrounds, Steam-art backgrounds with slow left-right pan, status corner, toasts.
- MQM (hold L2, or tap on touch): Home screen only; gear icon for Settings.
- Quick Menu: top row "Return to Home"; sub-options hidden until chosen, slide transition, explicit Back row; Power includes "Switch user".
- Settings: 14 categories, connected services (Steam, Twitch, YouTube, Discord, Xbox) with a simulated device-code flow.
- Gallery stage 1 (grid, tabs, albums per game, viewer, info, favorites).
- App Library stage 1 (grid, tabs, sort, game page, download/update simulation, pin to Home).

## Decided
- Steam provides game art (icon, background) by app id; non-Steam apps use local icon + gradient.
- Figma is dropped; the HTML mockup is the source of truth.
- PC first; PS4 port optional and last.
- Cloud-first development; the owner tests on a PC later (VM image first, then live USB).

## Open questions for the owner
- Font: Urax Display for Latin headings, Cairo for Arabic (proposed; owner review pending).
- Logo color: flat `#4FB3F6` or the original saturated gradient.
- Real Steam portrait cover for Hollow Knight (mockup uses a crop of the banner).

## Next design items
- Gallery stage 2, Library stage 2 (search with on-screen keyboard, per-game settings, add non-Steam app).
- Wi-Fi and Bluetooth screens, Notifications center, Rest mode, on-screen keyboard.
- Security and antivirus design.

## Phase 0 status (cloud session review)
- Mockup v4 reviewed: loads and runs without console errors; boot, profile picker and app launch tested headless.
- Plan fixes: stale "Settings is not designed yet" removed (Settings is designed, see 2.3); PIN wording corrected (4-digit PIN is a convenience lock, not encryption).
- Added proposals awaiting approval: `base-distro-options.md`, `architecture-proposal.md`; added `verify-on-hardware.md`.
- No code written yet, by design (plan section 8: propose first, wait for approval).

## Decisions (owner, latest)
- Base distro: Arch (plain). GPU: the owner has a discrete card (taken as NVIDIA; confirm the exact model).
- Shell stack: Qt 6 / QML (recommendation accepted).
- Custom brand font requested; built as Urax Display (see below).

## v5 mockup changes (design/console-mockup-v5-latest.html; v4 kept in design/archive)
- Fixed: Gallery, Library and Settings were mostly static; added features and menus (no large new screens).
- Gallery: viewer options menu (wallpaper, share, USB, delete with confirm), storage bar.
- Library: per-game settings panel (performance, resolution, FPS cap, compatibility layer).
- Settings: footer hints, live effects (theme color, 24h clock, font size, contrast, reduced motion), new rows and a restore-defaults action.
- Headings use the new Urax Display font (embedded as WOFF2).
- Key `O` / controller Y opens the contextual options.
- These are proposals; the owner has not given the final design decision, so each can be changed or reverted.

## Font
- `assets/fonts/UraxDisplay-Bold.ttf/.woff2`, built by `python3 tools/build_font.py` (needs fonttools, shapely, brotli). Latin caps, digits, punctuation; sparkle period. No Arabic glyphs (Cairo fallback).
- Open: a custom Arabic companion face; owner review of letter shapes.

## Notifications (v5 mockup)
- Flush left card with attached typing box, sharp corners; UB selects, L2 dismisses, cross = reply, triangle = floating video. See plan 2.8.
- Open: notification center, stacking.
- On-screen keyboard redone in PS4/PS5 style (compact floating panel, L2 delete, R2 space, L1/R1 cursor, real caret). Button mapping from memory, needs verification against a real PS4/PS5. See plan 2.9.

## Virtual controller (v5 mockup)
- On-screen remote that drives the real gamepad code path, for testing by touch. Plan 2.10.

## Quick Menu and Library updates (v5)
- Quick Menu: new Notifications list (icons, two-line rows, time, new-dot, DND, clear all); Return to Home only when not on Home.
- Library: L1/R1 switch tabs.

## English-first pass (v5)
- Whole mockup UI translated to English; Arabic later as its own pass.
- MQM: L2 glyph only when closed; release L2 runs the aimed option.
- Screen touch/mouse fully blocked while the virtual controller is shown.

## Console Mode design complete (v5)
- Added Wi-Fi and Bluetooth screens, service pages, Rest mode, Gallery stage 2, Library stage 2, shared dialog component. Plan 2.12.
- Next: PC Mode design.

## PC Mode designed (v5 mockup)
- Full desktop with Windows-style features: window manager, taskbar, Start, quick settings, notification center, task view + virtual desktops, Alt+Tab, lock screen, Files, Task Manager, Settings, Terminal, Text Editor, Photos, Calculator, Brave, Store, Steam, Discord. Controller cursor for testing. Plan 2.13.
- Next: owner review of PC Mode, then Phase 0 build work.

## Windows simulator 0.5 (sim/)
- Electron app with installer, saved state, real hardware info, controller and keyboard/mouse verified end to end (40 controller/keyboard checks + 16 mouse checks on Electron). Test tools removed. Fixed: desktop icons were blocked by the window layer; Start search now takes typing immediately.
- Owner to try on Windows 11 with a PS4 controller over Bluetooth.

## 2026-11-24: Real-use test target
- Owner decision: real-hardware test device is a **PS4 Slim** (CUH-2xxx, Belize southbridge), with GoldHEN already running.
- Order: finish the VirtualBox alpha image first, then build a PS4 Slim variant from the same rootfs (PS4-patched kernel + initramfs, loaded by the GoldHEN Linux loader).
- Storage: owner chose the **internal disk** (riskier than USB; back up saves first, and the install guide must warn about this).

## 2026-11-24: Phases 0-2 alpha (real Linux, VirtualBox)
- `os/build.sh` builds a UEFI GPT disk from the Arch bootstrap: plain Arch, linux kernel, systemd-boot, greetd autologin (user `urax`, password `urax`) into Plasma 6 Wayland.
- Console Mode = `urax-shell` (Qt 6 WebEngine, fullscreen) showing the v5 design, autostarted in the Plasma session. `os/shell/bridge.*` + `bridge.js` expose real system calls; `host.js` wires the design to them.
- Wired and verified in QEMU: auto power-on, real app list (desktop apps, flatpak, Steam library) on Home and in App Library, real launch (shell hides, comes back when the app exits), PC Mode = hide shell and show the real Plasma desktop (Urax wallpaper, "Console Mode" icon brings the shell back), volume (wpctl), Wi-Fi/Bluetooth radios and Wi-Fi join (nmcli), screenshots into ~/Pictures/Screenshots shown in Gallery, Shut down/Restart = real poweroff/reboot.
- VMs: Chromium GPU compositing gives a black window, so the shell switches to software rendering when it detects a VM (DMI vendor); real hardware keeps the GPU.
- Delivery: `os/vbox/make-ova.sh` makes a VMDK + "Create UraxOS VM.cmd" (VBoxManage: EFI, 6 GB, 4 CPUs, VMSVGA, USB filter for Sony controllers).

### Verify on real hardware (VirtualBox on the owner's PC)
- [ ] VM boots to Console Mode by itself.
- [ ] PS4 controller over USB cable works in the console (Gamepad API).
- [ ] Steam installs and opens from the Steam tile; a game launches and the console returns after quitting.
- [ ] PC Mode and back (Console Mode icon).
- [ ] Sound, network, Shut down/Restart.

## 2026-11-24: PC Mode is our design (owner decision)
- Owner rejected the stock Plasma desktop ("I want ours"). Decision: our design 100%, Plasma stays hidden as the window engine only.
- `urax-shell --desktop` runs the v5 PC Mode as two layer-shell surfaces: `desk` (wallpaper + icons, background layer) and `bar` (taskbar, Start, flyouts, dialogs; top layer with an input mask so only visible parts take clicks, and an exclusive zone for the taskbar). `plasmashell` is masked.
- `os/shell/windows.*` reads real KWin windows (org_kde_plasma_window_management) for the taskbar: running/active state, click to focus/minimize, close from the context menu, Show desktop.
- Design apps map to real apps for now: Files=Dolphin, Browser=Firefox, Terminal=Konsole, Settings=System Settings, Task Manager=System Monitor, Text Editor=KWrite, Photos=Gwenview. App windows use the "Urax" color scheme. Replacing these with our own apps is a later step.
- Bar hides while Console Mode is on screen; the desktop hands keyboard focus back to Console Mode when it returns.
- Verified in QEMU: boot to Console Mode, keyboard nav, PC Mode tile -> our desktop, taskbar click opens Files, Start opens Terminal, taskbar tracks windows, Console Mode icon returns to the console with keyboard working.

## 2026-12-01: Feature review and batch plan
- Owner reviewed ~280 features and approved all, with changes. See `docs/features.md`, `docs/feature-decisions.md`, `docs/batches.md` (18 batches).
- Reminder: stop and ask the owner before building **per-game settings** (batch 9).

## 2026-12-01: Batch 1 started (base system) — owner decision: Fedora Atomic / bootc
- Base changes from plain Arch to **bootc on Bazzite** (owner approved option A): delta updates, read-only system, rollback, proven at scale. `os/build.sh` (Arch) kept for reference.
- New `image/`: Containerfile (two stages, builds urax-shell), build.sh, system files; `.github/workflows/uraxos-image.yml` builds `uraxos` and `uraxos-nvidia` in GitHub Actions, channels beta/release, optional cosign signing, optional VMDK + ISO.
- `urax-accountsd`: profiles as Linux users, no limit, argon2id PINs, lockout, guest; `urax-update`: check/apply/channel/rollback.
- Shared games folder `/var/lib/urax/games` (group `urax-games`); Steam is pointed at it in the Steam batch.
- PIN lockout: 2 free wrong tries, then 30 s doubling up to 1 hour (never permanent).
- Open: autologin/profile picker at boot (batch 2), first CI build not run yet.
## 2026-12-01: Batches 2-8 (code written, not built yet: CI waits for the `workflow` token scope)
- Architecture: `Bridge::svc(name, json)` runs `/usr/libexec/urax/svc/<name>` asynchronously; every new
  feature is a small Python service (accounts, session, devices, notify, downloads, settings,
  windows-import, library) instead of growing Bridge. `host-common.js` is shared by Console and PC Mode.
- 2 Accounts: greetd + cage run `urax-shell --greeter` (boot + profile picker); PIN via accountsd;
  Switch user = sign out (PS4 style); Start in Console / PC / Last used; no profile limit.
- 3 Controllers: real Bluetooth screens, accessory batteries (UPower), light bar (profile / game / off),
  right stick picks keys on the controller keyboard.
- 4 Notifications: urax-notifyd owns org.freedesktop.Notifications; cards bottom right (glass),
  phone cards top right, camera/mic indicator top left, sticky What's new with OK / More.
- 5 Taskbar: Downloads button (Steam, browser, Flatpak), battery button (3 devices, hover panel with
  12 h history + forecast, list with Disconnect), notifications in PC Mode, top-left hot corner.
- 6 Settings: display (modes, HDR, VRR, night light, brightness, 15 s confirm), sound (outputs, mic
  level + test, per-app volume), power profiles, storage, updates (admin only, polkit), new category
  Time and language (time zone, Hijri, Umm al-Qura prayer times + notifications).
- 7 First run: welcome, Wi-Fi, first profile = admin; import from Windows (read-only); installer
  kickstart without partitioning; `docs/install-guide.md`.
- 8 Library: play time / last played from Steam, Linux compatibility (ProtonDB + AreWeAntiCheatYet),
  Heroic (Epic, GOG, Amazon), Steam art cache, custom picture only for unknown apps, shader/picture
  cache cleaner, shared game folder guide, Steam friends in Quick Menu and MQM slot 5 (needs the
  owner's Steam Web API key).
- Deferred (needs a design or conflicts with it): Home tile reordering/folders, long-UB app switcher
  (long UB is the Quick Menu in the design), taskbar on other edges, never-combine, search filters,
  clipboard history (was part of the masked Plasma shell), player order (decided by each game).
- NEXT: batch 9 (per-game settings) — STOP and ask the owner first; he has input on it.
## 2026-12-02: Batches 9-25 + design audit (all built in CI, none run on hardware yet)
- 9 per-game settings (urax-run) + per-app Quick Settings; 10 capture; 11 phone link; 12 built-in
  apps; 13 backups/reset/report; 14 parental + firewall; 15 themes/media; 16 Windows menus;
  17 developer; 18 Arabic layer; 19 Win+V/W/X/R/H + widgets + Focus; 20 screens/mouse/USB/GPU;
  21 network extras; 22 app mode/presets/fonts/RGB; 23 photos/fingerprint/defaults/typing;
  24 accessibility; 25 virus scan/location/apps/OCR/Device Manager.
- Design audit: shared panel styles matched to the design tokens (see host-common.js `.ux*`).
- Not done on purpose: Find my device (needs a server), receiving a screen cast (no stable
  Linux support), voice access (dictation via Win+H instead).
- Testing: VirtualBox disk of batches 1-12 is in the owner's Downloads; a new disk is needed for
  13-25. PS4 comes last, after the owner's final approval.
- Known gap: the Urax color scheme is installed but applied through kdeglobals only partly (the alpha merged the full color file); fix with the PC Mode batch.
## 2026-12-02: first real run in VirtualBox (batches 1-25 disk) and the fixes it found
- Greeter: GPU-less fallback (pixman), Chromium sandbox off for the greeter only (greetd's
  confined login context), SELinux module (xdm_t -> accounts socket, game controllers),
  dialog above the boot layer, keyboard/controller go to open dialogs, back-out shows the list.
- Accounts: copy video/audio/input/wheel into /etc/group before useradd (Fedora Atomic keeps
  them in /usr/lib/group, so every new profile and the guest failed).
- Real data only: the design's simulator state (localStorage), sample games/apps/pictures,
  sample notifications ("Dead Cells is ready"), fake IP/storage/version/PIN/connected
  services and simulated gallery actions are gone; empty states instead.
- host-pc.js had a syntax error (literal newline in a string): PC Mode showed the raw design.
  Scripts are now checked with Chromium itself (`new Function(src)`) before pushing.
- PC Mode windows are ours and real (`urax-shell --window <name>`): Settings, Files
  (svc/files), Task Manager (svc/procs, Ctrl+Shift+Esc), Urax Store (svc/store, Flathub),
  Text Editor, Photos, Calculator; real pixel size; our apps are the defaults for text,
  pictures and folders.
- Look: Urax color scheme file (was missing), Cairo font for all apps, Breeze frame tuned,
  new app icon set, 1920x1080 default wallpaper, no KDE splash, no Bazzite portal/Steam popups.
- Taskbar and desk follow resolution changes; Home tiles refresh when apps get installed.
- CI also publishes the urax-shell binary as release `shell-latest` for quick test-VM updates.
- PS4 boot files (FW 13.52, GoldHEN 2.4b18.12, Belize2) are downloaded and checked in the
  owner's Downloads\UraxOS-PS4 (ps4-multiboot v1.5.0-beta.9, Strawberry 7.3.3). PS4 work
  itself still waits for the owner's final approval.
- Host note: the VM is slow while Windows Memory Integrity keeps Hyper-V on.
## 2026-12-03: fixes from the six-agent review (docs/review/agents-report.md)
- Security: outside names (Wi-Fi, Bluetooth, phones, USB labels, notifications, Steam friends)
  are made markup-free before display (`uraxCommon.safe`); the USB "Open in Files" path is
  shell-quoted; the Wi-Fi password goes to nmcli on stdin, not the command line; Heroic URL quoted.
- Alt+F4 / close in Console Mode asks (Rest / Restart / Shut down / Cancel) instead of powering off.
- Bridge: Wi-Fi scan/connect, screenshot and volume are asynchronous (`call` + `reply`), the
  UI no longer freezes; nmcli escaped ":" handled; "Scan again" really rescans; services time
  out after 2 min except long jobs. Single instance passes --page/--file to the open window and
  never deletes a busy instance's socket.
- Games: Console stays hidden while the game window is up (window tracking, also for steam://
  and heroic:// hand-offs) and says when an app cannot start; urax-guide (user service) brings
  Console back with the PS/Guide button and takes Share screenshots while a game is in front;
  Steam libraries on other drives and /var/lib/urax/games on Home; Home shows the last played;
  play times parsed properly (nested VDF); power modes through tuned-ppd's D-Bus; MangoHud
  wrapper for OpenGL; gamescope output size; recorder falls back to the portal and uses less
  memory on small machines; Library answers from cache and refreshes compatibility in the background.
- Updates: any profile can check (root urax-update-check.service -> /run/uraxos/update.json).
- Store: catalog refreshed by urax-appstream.timer (any profile may refresh it), search answers
  in seconds with plain errors. First-boot apps retry every 5 min until done; Brave becomes the
  default browser.
- Network: DNS/metered read correctly, airplane mode detection on real hardware (+Bluetooth),
  errors shown, DNS change without dropping the link, proxy for non-KDE apps, data usage counted
  by a user timer on real network cards only, across restarts.
- Files: search in subfolders, Compress to ZIP / Extract here, replace / skip / keep both on
  paste, drag and drop (Ctrl = copy), live refresh, video/PDF pictures.
- Look: polish layer in host-common.js (scrollbars, control heights, side menus, Task Manager
  size, radii, focus, badge off the clock, Start height); greeter on the wallpaper, two-line
  names, pad hints; "Add games" tile; KDE fonts at Cairo 11; Calculator not maximized.
- Test kit: os/vbox/UraxOS-Test.ps1 (pre-flight, safe create/repair) and UraxOS-FixSpeed.ps1.
- Still open: icons for Terminal / Text Editor / Calculator / Photos (owner makes them with
  ChatGPT), per-game controller layouts, Heroic per-game settings, PS4 (after approval).

### Next update (queued, not pushed yet)
- KDE "shake the pointer" effect off (build.sh + skel kwinrc).
- Cursor theme: owner's 24-cursor sheet saved at design/assets/cursors/cursor-sheet.webp (6x4, same order as prompt 4 in docs/review/icons-prompt.md). Its background is white, not transparent: cut out each cursor, build an XCursor theme "Urax" (hotspots per shape), set it for greeter + profiles. Busy animation: 8 frames at design/assets/cursors/busy-frames.webp (white background too; blue arc steps 45 deg clockwise, frame 1 at the top).

## 2026-12-08 night: owner asleep, autonomous work (goal: modern apps and games run well)
Backup first: branch `backup-20261208-2214` (pushed) and `C:\Users\odh23\uraxos-backups\` (git
bundle, last release pack, pack tools).
- PC Mode windows: the taskbar's hidden popup counted as "open", so the bar covered the whole
  screen and every click on Settings / Task Manager landed on the bar (seen in the click gauge).
- Memory: Task Manager shows PSS (shared pages split), Files is no longer preloaded, a hidden
  Files/Settings process ends after 5 minutes. urax-shell: when PC Mode runs, `--window <name>`
  opens inside the desktop process (one Chromium for desktop + all UraxOS windows; own profile
  "uraxos" so a busy page never stalls the taskbar); falls back to its own process otherwise
  (URAX_OWN_PROCESS=1 forces that). Crashed pages reload by themselves. The console page and the
  taskbar are frozen (Chromium lifecycle) 10 s after they are hidden, e.g. behind a game.
- Files: videos open straight away (installed player, else Flathub mpv installed once for the
  profile), "Open with..." (+ "Always use..."), first installed app becomes the default for an
  unknown type, desktop shortcuts listed in the Desktop folder.
- Settings that were saved only now act: rest mode (screen off on PS4, sleep on a PC), auto
  power-off, auto sign-in (once per boot, profiles without PIN/password, via urax-accountsd),
  interface sounds, controller vibration, stick sensitivity (console navigation + PC cursor),
  download in rest mode. Controller use and running games keep rest mode away. Settings windows
  take changes made in the other mode when they come to the front. Brightness on HDMI screens
  goes through KWin.
- Log live adds a system report (kernel, memory/swap, GPU clocks, OpenGL, Vulkan, versions,
  Steam tools, Flatpak apps): the data needed for the PS4 compatibility table.
- PS4: KWIN_DRM_NO_DIRECT_SCANOUT=1 (test for the black bands in full-screen games).
- New workflow `uraxos-shell-check`: push to branch `shell-check` compiles urax-shell only
  (~6 min) and publishes the binary to release `shell-check`; quick packs can carry it
  (mkpack.py 6th argument). The builder uses the image's Qt (6.11, same as the PS4 binary).
- Fallback: the pack keeps the previous urax-shell as `/usr/libexec/urax/urax-shell.prev`; the
  greeter and the desktop watcher start it when the new one cannot start at all.
- PS4 Settings > Updates > "Undo last update": the files the last quick update replaced are kept
  (`/var/lib/urax/ps4-updates/undo`) and put back crash-safely (same journal as an update).
- Devices: button mapping (swap confirm/back, Steam controller page). Storage: "Move games" opens
  Steam's storage manager. Rest mode now also turns the PS4 screen off (`rest-now`).
- Games without hardware Vulkan: the sign-in checks `vulkaninfo` once per boot
  (`$XDG_RUNTIME_DIR/urax-vulkan`); with none, Proton uses WineD3D (`PROTON_USE_WINED3D=1`) and
  urax-run skips gamescope / lsfg-vk so the game still starts. Game settings say so.
- urax-run moved to `/usr/libexec/urax/urax-run` (quick packs can update it); `/usr/bin/urax-run`
  is a shim, and Steam launch options are rewritten to the new path by `steam-prep`.
- PS4: `KWIN_USE_OVERLAYS=0` (the kernel log shows alpha planes without a blend mode; keep all
  windows in KWin's composited picture).
- Verify on the PS4: the system report (Vulkan present? `urax-vulkan` file), Minecraft bands,
  PC Mode window memory, Undo last update, a Proton game start.
- Game settings: "Windows graphics" per game (Auto / DXVK / WineD3D). A Proton game that ends
  with an error within 20 s gets a notification with the next thing to try (mentions AVX2 on
  processors without it, e.g. the PS4's Jaguar) and a line in `~/.local/state/uraxos/games.log`.
- Windows apps outside Steam (Check Installer): new installs run on Proton through `umu-run`
  (DXVK/VKD3D; a Proton already on the profile, else GE-Proton fetched once, ~1 GB). Apps
  installed before keep Wine (`<app>/runner`). Checked on Ubuntu with GE-Proton 11-17: an exe,
  `start /wait /unix <exe>` and `start /unix <lnk>` run and wait; `start /wait` on a .lnk
  returns 4, so launches use `start /unix`.
- Static checks: shellcheck (warning level) and pyflakes clean for all scripts in the image.

## 2026-12-09: separate Console Mode session, USB drives, KB & M Build polish
- Console Mode and PC Mode are separate sessions in one sign-in (`urax-plasma-session` loop):
  Console Mode = `urax-console-session` (KWin alone + the console shell, no Plasma shell, no PC
  Mode desktop process, no KDE background services); PC Mode = Plasma. Switching writes
  `$XDG_RUNTIME_DIR/urax-next-mode` and ends the current one (svc/session `switch-mode`), a few
  seconds, no reboot. The prompt lists open apps and asks first. Boot mode (Settings > Accounts)
  is read by the sign-in script. If the lean session fails within 15 s or the shell crashes 3
  times, that sign-in falls back to PC Mode. Off switch: prefs `"leanConsole": false`.
- PS button in PC Mode starts the console page, which offers the switch (urax-guide).
- USB: `urax-automount` mounts new removable partitions through udisks (both modes), never the
  system disk, swap, encrypted or unknown filesystems. AutoPlay has "Safely remove" (hw `eject`).
- KB & M Build: mouse highlight uses per-button masks (`kbm-mask-*.png`), even key sizes.
- Verify on the PS4: Console Mode starts lean (no plasmashell / desktop urax-shell in `ps`),
  switch both ways, Wi-Fi and sound in Console Mode, PS button in PC Mode, a USB stick (exFAT,
  NTFS, FAT32) shows in Files, Safely remove.
- PS4 games (folders from the player's own dumps): double-click `eboot.bin` in Files or on the
  desktop -> "This App Hasn't been Installed yet" -> svc/installer copies the folder to
  `~/.local/share/urax-apps/ps4/<TITLE_ID>` (name and ID from `sce_sys/param.sfo`, icon0.png as
  the icon), installs shadPS4 from Flathub once (`net.shadps4.shadPS4`, checked 0.20.0 on a
  runner: `shadps4 -f true -g <eboot.bin>`), and adds a Game entry to the library. Installed ->
  double-click launches it. `.pkg` files get a clear refusal (encrypted; shadPS4 removed its PKG
  installer in 2025). No Vulkan (`urax-vulkan` = none) -> a notification instead of a crash.
- Verify on the PS4: does shadPS4 start at all (Vulkan on the PS4 GPU), speed of a homebrew.

## 2026-12-09: AI Full Control, install progress
- Settings > Developer > AI Full Control: urax-ai.service (root, port 8767, Streamable HTTP MCP)
  lets AI tools on the local network (Claude Code, Codex) control the device directly, no relay.
  Bearer token (/etc/uraxos/ai.json, root:wheel 0640), private addresses only, 10 wrong tokens =
  10 min lock, audit log /var/log/urax-ai.log, on-screen notice. Enabled with systemctl, so it
  stays on across restarts and before sign-in. Tools: system_info, run (profile or root,
  background), read/write/list files, screenshot (spectacle), mouse/keyboard (uinput absolute
  pointer), apps, logs, notify, power, install_app. Verified: protocol + Claude Code "Connected".
- Installs from Files: flatpak runs in a pty without --noninteractive so percent, MB, speed and
  time left reach the Activity panel and the downloads list (verified on a runner, 1.18 GB).
- Vulkan check at sign-in runs without the display (it died on X auth and said "none");
  RADV works on the PS4 (AMD Liverpool).
- Verify on the PS4: screenshot in Console and PC mode, uinput pointer lands on the right spot.
- PS4 games on the PS4 itself (2026-12-09 evening): Flathub shadPS4 is built for x86-64-v3 and dies
  with SIGILL on the Jaguar. UraxOS builds upstream shadPS4 with -march=btver2 in Fedora 45
  (release shadps4-jaguar, ~26 MB xz); svc/installer uses it when the CPU has no AVX2. Its first
  run asked about save migration in a window behind the console: the launcher pre-creates
  ~/.local/share/shadPS4/home/1000. With the session's Mesa (VK_DRIVER_FILES=/opt/ps4-mesa)
  the GPU side starts; Fedora's RADV (KAVERI, 26.3.1) aborts in ACO on v_sub_f16.
  The jump to 0xffffffff was the PS4 Mesa's ACO too: shadPS4's FSR host shader (fsr.comp) uses
  the FP16 path, and GFX7 has no 16-bit ALU. The Jaguar build now patches FSR to its FP32 path
  (.github/fsr-fp32.py on the build branch, shadPS4 pinned to 6e1902d9); the installer keeps a
  revision marker (.shadps4/rev = 2) so older copies are fetched again.
  Result 2026-12-10: Minecraft CUSA00265 launched from the console home renders its Terms of Use
  screen on the PS4 (no sys_modules needed so far). Not yet checked: controller input in game,
  frame rate, sound, saving.
- urax-ai: commands get the session's environment (from kwin_wayland), e.g. VK_DRIVER_FILES.

## 2026-12-10: PS4 updates/DLC, Minecraft frame rate
- Installs from Files accept PS4 update and add-on folders (param.sfo CATEGORY gp / ac):
  updates go to <ID>-UPDATE beside the game, add-ons to shadPS4's addcont/<ID>/<label>.
  Verified on the PS4: Minecraft update (Village & Pillage) and 5 add-ons installed with
  progress; the game reports "your Minecraft has just been updated" and lists the packs.
- urax-ai keyboard: keys are held 60 ms (hold_ms); 12 ms taps were missed by the game.
- Launcher sets shadPS4 defaults once (marker .urax-defaults-1): controller input without window
  focus, pipeline cache on.
- Frame rate (shadPS4 FPS counter): menus 60 FPS; inside a world 7-8 FPS. CPU-bound, not GPU:
  shadPS4's GpuComm thread is at 100% of one 1.6 GHz Jaguar core; stack samples (symbols build
  shadps4-jaguar-syms, same .text) put ~80% in Rasterizer::Draw, ~30% in pipeline key lookup
  (RefreshGraphicsKey / StageSpecialization), ~15% in the Mesa driver. Each draw is costly in
  CPU, and the game issues many. An LTO build (same source, -flto + lld) gave no gain (7 FPS,
  150 ms in a new world), so the shipped build stays as it is. The pin (6e1902d9, 2026-12-08) is
  upstream's latest; a real fix needs work on shadPS4's per-draw path (key/specialization
  rebuilt for every draw).
- cardwired (Bazzite GPU switching) needs BPF LSM, absent on the PS4 kernel: it failed every 5 s
  all day (~6800 restarts, Vulkan set up each time). urax_ps4_tuning.live() adds a start limit
  (3 tries in 10 min); the same drop-in ships in the image.
- Killing shadPS4 with a signal froze Console Mode's KWin for ~4 min, then the console session
  ended and PC Mode came back. Not yet known whether the Quick Menu's "Close game" does the same.
- Open: each virtual key press moves exactly two steps in Minecraft menus (one AI keyboard
  device, no duplicate binding; not checked with a real controller); no uninstall for -UPDATE and
  addcont folders.

## 2026-12-10: Minecraft Jaguar shader permutation cache A/B

- Tested CUSA00265 update 01.95 with five add-ons on the physical PS4. The
  active Vulkan driver reported RADV LIVERPOOL, Mesa 26.2.5, and
  `vertexInputDynamicState=true`. Baseline was the installed Jaguar revision 2.
- Built the fork PR #642 backport against upstream `6e1902d9` with
  `-march=btver2` and the existing FP32 FSR patch. The
  [artifact-only build](https://github.com/Steth22/XBOX_Linux/actions/runs/48607686350)
  used source commit `f864f1f`. Verification compared at least 3.75 million
  cached shader permutation selections with the full lookup, with zero
  mismatches. Terrain, water, buildings, and HUD rendered normally on the short
  walking route in verification mode.
- Timed the same offline shoreline checkpoint in the separate test save using
  per-present MangoHud frame times. The table reports timed stationary samples
  with verification disabled. FPS is 1000 divided by mean frame time. The
  separate 4.78 FPS village view was excluded because its camera angle differed.

| Pass | Revision 2 FPS | Candidate FPS | Revision 2 median / p95 (ms) | Candidate median / p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 5.91 | 5.88 | 166.69 / 183.32 | 166.71 / 183.37 |
| 2 | 9.35 | 8.92 | 100.11 / 133.47 | 100.11 / 166.75 |
| 3 | 9.12 | 9.27 | 100.17 / 150.04 | 100.06 / 150.04 |

- Mean of the three trials was 8.13 FPS on revision 2 and 8.02 FPS on the
  shader-only candidate. The shader-only build was not promoted. Launcher
  revision 2 and the released emulator were unchanged during these trials.
  Restored the owner's main slot and verified its file hashes. The next
  candidate also reuses the graphics pipeline for verified unchanged draw state.

## 2026-12-11: Minecraft Jaguar graphics pipeline reuse

- The [revision 3 build](https://github.com/Steth22/XBOX_Linux/actions/runs/48614143951)
  uses source commit `4a02e5e`, pin `6e1902d9`, `-march=btver2`, and the
  existing FP32 FSR patch. It combines the shader-permutation backport with
  [direct graphics pipeline reuse](https://github.com/bhuaysan/bloodborne-linux/pull/824).
  The fast path tracks relevant register writes, rechecks live shader descriptors
  and fetch code, and falls back to a full lookup when those inputs change.
- On the physical PS4, game update 01.95 and all five add-ons were present.
  Checked mode reported at least 1,000,000 full pipeline comparisons and
  2,000,000 shader permutation comparisons with zero mismatches. The HUD,
  buildings, terrain, and water rendered normally on the shoreline and short
  walking route. Checked mode was disabled during timing.
- The three controlled comparisons used alternating launches, the same
  checkpoint, and 22 seconds of warm-up after entering the world. MangoHud
  measured per-present frame times. Each FPS value is 1000 divided by mean frame time.

| Workload | Revision 2 FPS | Revision 3 FPS | Revision 2 median / p95 (ms) | Revision 3 median / p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Shoreline, pair 1 | 8.92 | 10.17 | 108.43 / 166.59 | 99.94 / 133.24 |
| Shoreline, pair 2 | 9.12 | 10.27 | 100.51 / 149.95 | 99.84 / 133.10 |
| Shoreline, pair 3 | 9.01 | 10.27 | 100.09 / 166.53 | 99.93 / 116.77 |
| Fully warmed, pair 2 | 5.59 | 6.60 | 183.24 / 183.48 | 150.01 / 166.60 |
| Forward-and-back route, pair 1 | 5.89 | 6.61 | 166.74 / 183.34 | 150.01 / 166.63 |

- The controlled standing samples averaged 9.02 to 10.24 FPS (+13.5%).
  Stock 8.86 FPS and candidate 6.74 FPS from a disrupted launch sequence
  were excluded from the paired mean because the warm-up windows differed.
  The candidate still slows down as more of the world loads.
- The Jaguar build and patch sources are in `.github`. Pack 115 advances
  the installer to revision 3. The `shadps4-jaguar` release retains the
  revision 2 binary as `shadps4-prev.xz` for rollback.

## 2026-12-11: PS4 GPU passthrough probe (bug #10, owner decision: adapt the emulator to the console)
- Why native is faster: on Orbis the game's PM4 command buffers run on the GPU as they are; under
  shadPS4 every draw is parsed, hashed and re-recorded as Vulkan on one 1.6 GHz core, then Mesa
  builds PM4 again. Owner's test confirms it: a flat world looking down = 60 FPS, looking ahead
  (many chunks, many draws) = 10-20 FPS. Frame time follows the draw count.
- Idea: on a real PS4 the host GPU IS the guest GPU (Liverpool, GFX7), so the guest's PM4 and
  GCN shader binaries can go to the GPU through amdgpu without translation.
- tools/gpu-passthrough/pm4probe.c and vaprobe.c, run on the PS4 (amdgpu DRM 3.64), results:
  1. raw PM4 WRITE_DATA IB via amdgpu_cs_submit on the GFX ring: OK
  2. buffer mapped at a GPU address we choose (0x200000000): OK
  3. process memory (userptr) mapped at GPU address == its CPU address: OK
  4. shared memfd memory via libdrm userptr: FAIL (libdrm sets ANONONLY)
  6. GTT buffer exported as dma-buf, mmapped at a fixed CPU address: mmap OK, GPU VA above
     32 GB refused
  - usable GPU VA: 0x100000 .. ~0x800000000 (32 GB; amdgpu.vm_size default). shadPS4's guest
    direct memory for Minecraft sits at 0x200200000-0x31e800000, inside that range.
  - submit + wait round trip: ~57 us (per frame cost, not per draw).
- Next: dump one Minecraft frame's DCB at sceGnmSubmitCommandBuffers and replay it natively;
  open questions: Sony-only PM4 packets, tile-mode table, flip/present via dma-buf, sync.
- Step 1 on the PS4 (2026-12-11):
  - 64 MB GTT chunks, no limit: the PS4 froze about 3 minutes after the game started (GTT pages
    are allocated in full and cannot be swapped; RAM ran out). Hard reset by the owner.
  - 2 MB chunks + 1.5 GB budget + watchdog (tools/gpu-passthrough/run-test.sh): the budget
    stopped the emulator after 20 s; the console stayed fine.
  - Normal build, Minecraft at the menu: the game maps 4618 MB of direct memory (104 mappings)
    but has touched only 251 MB. GFX7 has no recoverable GPU page faults, so everything the GPU
    can reach must be backed up front: 4.6 GB does not fit next to the OS in 5.9 GB of RAM.
  - Next options: report less direct memory to the game; back only GPU mappings
    (VmEntry::IsGpuMapping) or only ranges the command stream references; or drop passthrough
    and spread shadPS4's command processing over more cores (target 30 FPS).
- Step 1b on the PS4 (2026-12-11, shadPS4 run 48785331595): direct memory stays on the memfd and
  only chunks a GPU mapping touches move to GTT (copy, remap every view, punch the memfd pages).
  Minecraft ran the full 180 s test: GTT used 975 MB (was 4.6 GB needed), MemAvailable steady at
  ~2.5 GB, no watchdog kill, unit result success. Picture not checked yet (screenshot bug #53):
  owner to confirm the game looked normal. Next: step 2, native submit of one frame.

## 2026-12-11 Native GPU step 2 plan (Codex read-mode review)
- Hook: capture DCB/CCB in gnmdriver PerformSubmit (both submit paths meet there), replay a
  validated GTT copy through NativeGpu; Vulkan path stays the reference.
- Submit DE-only first on GFX ring 0 (CE later; some kernels reject CE), no PREAMBLE/PREEMPT.
- Sanitize: keep Sony NOP markers; ACQUIRE_MEM -> GFX7 SURFACE_SYNC; WAIT_REG_MEM on guest labels
  -> bounded host wait; allowlist SET_*_REG (reject CP/VM/IRQ/GRBM); replace CONTEXT_CONTROL /
  CLEAR_STATE with known GFX7 setup; reject GDS/GWS for now.
- EOP: strip IRQ bits, wait on the Linux fence, then write the guest label and signal GfxEop.
- Shaders: guest GCN binaries usable as-is if the 256-byte-aligned VA is in the VM.
- First experiment: WRITE_DATA sentinel + fence, then one DE-only constant-colour draw into
  linear RGBA8; pass = fences OK, bytes match Vulkan, guards intact, zero VM faults/resets.
- Risks: orphaned waits, unmapped IB/shader VAs, bad CP/VGT state. Keep SSH; on timeout stop,
  save IB + dmesg, let amdgpu recovery run (reboot if it fails).
- 2026-12-11 step 2a PASSED on the PS4 (run 48810281370, URAX_NATIVE_GPU_SELFTEST=1, Minecraft):
  "WRITE_DATA self-test passed (fence 0, signaled 1, target[0] 0x55aa1234, guard intact true)".
  A GTT IB on GFX ring 0 runs under Linux and writes through the GPU VM; no VM fault or reset.
  Game kept running with ~970 MB in GTT. Note: the shadPS4 log on the device is
  log/shad_log.txt (shadps4.log only holds the start).
- Seen: guest mapping 0xfe0000000+0x10000 is above the 32 GB GPU VA limit (amdgpu.vm_size). Step 2
  must remap such ranges (or skip them) before replaying a frame that touches them.
- Next (2b): capture one DCB at PerformSubmit, sanitize, replay DE-only into a private target.
- 2026-12-11 step 2b dry-run on the PS4 (run 48825817551, Minecraft, 3000 submits, nothing submitted):
  4.0M packets, 0 type-0, 0 malformed, no INDIRECT_BUFFER, no GDS, no EOP interrupts, no register
  waits. Per submit ~1340 packets: NOP 570 (Sony markers), SET_SH_REG 343, SET_CONTEXT_REG 305,
  SET_UCONFIG_REG 44, DRAW_INDEX_AUTO 41 (all draws non-indexed), DMA_DATA 22, ACQUIRE_MEM 2,
  NUM_INSTANCES 2, CONTEXT_CONTROL 2, CLEAR_STATE 2, one each SET_CONFIG_REG (0x8102),
  WAIT_REG_MEM, WRITE_DATA, INDEX_BUFFER_SIZE. Register ranges: ctx 0x2-0x325, sh 0x7-0x217,
  ucfg 0x200-0x242.
  Blockers found: (1) WAIT_REG_MEM + WRITE_DATA target emulator host memory (0x5642...; the flip
  labels shadPS4 patches in): must become host-side waits/writes. (2) DMA_DATA: half of its
  addresses are not in the GTT mirror (e.g. 0x3022c) - decode which side and why. (3) the
  analyzer saw no SPI_SHADER_PGM_* writes: find how shader addresses reach the GPU (user data /
  emulator patching) before replay. (4) one guest mapping above the 32 GB GPU VA limit.
  Verdict: Minecraft's stream is simple (one flat DCB, no IBs/GDS/IRQs) - a good first target.
- 2026-12-11 step 2c PASSED (dry run, run 48840663402): "NativeGpu sanitize: 3000 of 3000 submits
  clean (host waits 3000, host writes 3000)". The four blockers resolved:
  1. emulator VO-label WAIT_REG_MEM / WRITE_DATA (host heap addresses) -> NOP + CPU-side wait/write;
  2. DMA_DATA was CP_DMA_READ_TAGS (reg 0x3022C, DAS=1, an L2 prefetch idiom) -> NOP;
  3. all 65k shader program addresses (SET_SH_REG PGM_LO) are inside the GTT mirror;
  4. nothing references the guest mapping above the 32 GB GPU VA limit.
  Plus: SET_CONFIG_REG offset 0x8102 is 0x2000+0x8102 = 0xA102 = VGT_INDX_OFFSET (context range):
  rewritten as SET_CONTEXT_REG 0x102.
  Not yet checked: buffer/texture descriptors (V#/T#) behind user-data pointers, render target
  bases, CLEAR_STATE/CONTEXT_CONTROL under the Linux kernel's state.
- Build speed: ccache in shadps4-jaguar.yml (full 25 min -> 5 min), native files compiled first;
  builds go to the PS4 over the LAN with put.py chunks (1 min) instead of the release (20 min).
- Next (2d): submit ONE sanitized frame natively with its render target redirected to a private
  GTT buffer, compare bytes against the Vulkan frame; watchdog + GPU reset plan in place first.
- 2026-12-11 step 2d: FIRST NATIVE FRAME on the PS4 (run 48844336088, Minecraft):
  "NativeGpu replay: 16295 dwords, 442 BOs, submit 0, fence 0 signaled 1 in 8236 us". One full
  sanitized DCB (~41 draws) ran on GFX ring 0 under Linux: no hang, no VM fault or reset in dmesg,
  the game kept running (1200/1200 submits clean). Submit-to-fence 8.2 ms for the whole frame.
  Not yet proven: the output. Colour target 0 (CB_COLOR0_BASE 0x2e8300000) did not pass the 1 MB
  mirror probe, so the change check could not run; and no VM fault means the GPU did reach mapped
  memory. Next (2e): find why that range reads as unmirrored (probe vs. piece layout, or a
  render target allocated without the GPU flag), then compare the native frame's pixels with
  the Vulkan frame; then (3) native submits every frame with real label handling.
- 2026-12-11 step 2e: NATIVE FRAME IS CORRECT. Fixes: mappings that gain GPU access later
  (VmMap::Protect / flexible memory) are now mirrored (AddressSpace::GpuMap), and the mirror
  check walks pieces across 2 MB chunks. Replaying the 2700th clean submit: fence in 7.8 ms,
  colour target 0x2e8300000 (VideoOut buffer 1) changed, 294k/296k samples non-zero. Detiled
  (display micro-tiling, 2D thin, P8_32x32_16x16, 16 banks, bank w/h 1, macro aspect 2) it is the
  Minecraft title + autosave dialog: docs/img/native-gpu-first-frame.png (script
  docs/img/detile-display32.py). The emulator never writes that guest buffer (the replay-900 dump
  of it was all zero), so these pixels come from the native submit.
  Next (3): native submit every frame with real label handling (host waits/writes done on the
  CPU around the fence), then present the VideoOut buffer directly and skip the Vulkan work.
- 2026-12-11 step 3: MINECRAFT RUNS ON THE PS4 GPU AT 60 FPS. URAX_NATIVE_GPU_RUN=1: every clean
  DCB is submitted natively by a worker (CPU waits on emulator labels, submit, fence, label writes,
  then on a flip the colour targets are invalidated so the presenter re-reads guest memory and
  GfxFlip is signalled on the Liverpool thread). Measured: 60.0 flips/s steady, GPU ~8.1 ms per
  frame, the rest is vsync wait (the Vulkan path managed ~12 submits/s). Launched from the
  console's own tile (pack 133: opt-in switch ~/.local/state/urax-native-gpu/enabled), the game is
  on screen with shadPS4's counter at "60 FPS (16.7 ms)": docs/img/native-gpu-60fps.jpg.
  Open: occasional VM read faults at page 0 from TC (a texture fetch with a null base; no hang),
  in-world gameplay not yet checked by the owner, sound/inputs untouched by this work.

### 2026-12-12: Native GPU freeze, frame pacing, and HDMI volume

- Attached to the frozen Minecraft process before closing it. Game:Main waited
  on the GNM submission condition variable with the submission lock still set.
  The Liverpool and native workers were sleeping. The candidate takes the wait
  mutex when setting the lock, consumes pending submit completion before the
  flush, and wakes the shared condition variable's waiters. Native source commit
  `c218819b`, downstream patch commit `43279ca`, Actions run `48938735813`.
- The native GPU's earlier 60 flips/s measured submission cadence. In-world
  rendering and displayed frame pacing remain unverified.
- On the physical PS4, PipeWire accepted a 43% write on the routed HDMI sink
  and reported 43%; the original 50% level was restored. The Quick Menu candidate
  serializes slider updates and applies volume and mute through the settings service.
- Adjust Screen is currently applied by the UI. The existing HDMI overscan
  control changes modes and the PS4 bridge ignores the overscan value (#63).

#### Physical PS4 verification

- The emulator-only build reported 60 FPS (16.7 ms) in the menus. On entering the
  offline test world, the native submit succeeded but its fence did not signal
  within 2 seconds. AMDGPU recorded graphics/compute ring timeouts and soft
  recovery. The Vulkan presenter then reported device loss and exited. This
  blocks any claim of an in-world FPS or frame-pacing gain.
- Disabled the native opt-in and restored the previous native binary on disk.
  The game launcher now selects the normal emulator. Restored the previously
  active save. Both owner saves retained their original file sizes.
- Built and verified the three-file audio pack (settings, bridge, Quick Menu)
  and applied it directly on the PS4 using the existing updater transaction.
  The installed service set the routed HDMI sink to 43% and 61% and restored
  the starting 50%. A bridge test confirmed rapid slider changes preserve the
  final value. The public update manifest stayed on its existing release.
- The PS4 exposes a maximum-scale control in Gamescope, which applies to
  clients inside its own session. Adjust Screen remains UI-only.

- AMDGPU ring timeouts persisted after restarting Console Mode and after a
  userspace-only restart (five timeouts over the final 20-second check at 09:11).
  Remote management and the greeter service returned. The greeter had no signed-in
  user, and graphical recovery could not be verified. The native opt-in remained
  disabled, and all three installed audio files still matched the package hashes.

- Black-screen follow-up: remote control was still available at the login screen.
  The default greeter repeatedly encountered graphics-ring timeouts. Restarted
  the existing greeter using the Pixman CPU renderer through a temporary
  `/run` configuration, retaining its normal authentication path. The new process
  remained active and reported no ring timeouts in the next 12-second check.
  Physical HDMI output still needs confirmation.

### 2026-12-12: Recovery after full restart and Home audio verification

- After the owner performed a full restart, the PS4 Home screen captured
  normally and the graphics driver reported no recent timeouts. The native GPU
  opt-in remained disabled.
- The controller initially was the default audio output. Selected HDMI through
  the Quick Menu and found that the slider retained the controller's 30% reading
  while PipeWire reported 50% for HDMI. Local commit c0b84c7 refreshes Home's
  slider from the selected output. The installed slider displayed 50%; moving
  it right then left changed the HDMI sink to 55% and restored 50%. The
  DualShock 4 output remained at 30%. The public update was unchanged.

### 2026-12-12: Minecraft fallback and follow-up native experiment

- Local launcher commit 598211a routes CUSA00265 through the standard Jaguar
  Vulkan build even when the experimental opt-in exists. The physical PS4
  loaded the same offline world in the separate s1 save. The FPS overlay
  displayed 30 FPS (33.6 ms) upon entry, then 13 FPS (74.2 ms) and 12 FPS
  (80.3 ms) after movement. These are spot readings, not a benchmark or a
  measured improvement. Restored save s2 and verified both owner save entries
  matched their pre-test state and sizes.
- Native source commit 87b7cbf5 routes submissions with constant command
  buffers to Liverpool and removes repeated exact color-target invalidations
  before the flip callback. The full workflow patch sequence applied cleanly
  to the pinned source revision in an isolated Git index. This candidate was
  not built or run, and the GPU timeout and frame pacing remain open.
- The PS4 is using KWin 6.8.3. Its Zoom effect clamps the output magnification
  to 1.0 or higher. KScreen exports HDMI overscan, but this PS4's display bridge
  ignored it in previous tests. A compositor viewport implementation needs
  to scale the final output, map pointer coordinates, and preserve a 1:1 reset.
  The PS4 has no matching KWin development package installed.

## Baseline: Minecraft PS4 Edition on the real PS4 OS (reference, not a bug)
Recorded 2026-12-12 by the owner from Sony's own firmware (performance overlay over the game).
Minecraft PlayStation 4 Edition = 4J Studios Legacy Console Edition, C++.

| Scene | CPU avg | Per core (7 game cores) | Temp | RAM | VRAM |
|---|---|---|---|---|---|
| Main menu | 10% | 3 / 1 / 0 / 1 / 4 / 18 / 26 % | 66 / 63 | ~2.3 / 6 GB | 111 / 2560 MB |
| Elytra race lobby | 48% | 12 / 60 / 29 / 39 / 34 / 21 / 31 % | 67 / 64 | ~2.3 / 6 GB | 111 / 2560 MB |
| In the race | 56% (30% avg shown) | 14 / 93 / 8 / 10 / 9 / 21 / 29 % | 69 / 66 | ~2.3 / 6 GB | 111 / 2560 MB |

Reading (analysis, not verified against a primary source):
1. Natively the main game thread nearly fills one Jaguar core (93% in the race) while the others
   are mostly idle. Any extra emulation work on that same thread under UraxOS (HLE calls, memory
   tracking faults, label waits, shader/pipeline work done inline) slows the game below native.
   Next measurement: per-thread CPU on UraxOS in the same race, compared with these numbers.
2. The VRAM figure is constant in all three scenes: PS4 memory is unified, the counter likely
   reads a fixed reservation, so it is not useful for comparison.
3. Temperatures are normal under load.

### Per-thread Elytra comparison status

- The native firmware overlay reported a sampled core at 93% in the race. The
  overlay identifies the core, not the thread that ran on it.
- A previously profiled Vulkan run in a Minecraft world (bug #10) saturated
  GpuComm at about 100% of one Jaguar core. That earlier run was not the matched
  Elytra scene; there is no sampled Game:Main/Present comparison for this race.
- The console responded on the Sony Klog endpoint. The UraxOS diagnostic endpoint
  timed out, so neither requested Elytra emulator trace was collected. Keep the
  experimental native path disabled on this device pending a safe candidate;
  the previous native world load caused AMDGPU ring timeouts and a display hang.
- The UraxOS recorder now samples Game:Main, GpuComm, and shadPS4:Present in
  parallel. Use `--pid PID --seconds 11` after entering the same race view for
  roughly ten one-second CPU deltas. The first sample establishes the baseline.
  No CPU work was moved based on the unmatched results.
- Baseline addendum (2026-12-12, owner photo, native PS4): in play CPU 37% (5/100/2/6/5/20/27 %),
  average 25%, RAM 2329/6144 MB, CPU 69 C / SoC 66 C. The game stayed smooth the whole time even
  with one core at 100%: on Sony's OS the main thread owns a core and nothing else runs on it.
  Goal set by the owner: make games run on UraxOS the way they run on the PS4's own OS.
