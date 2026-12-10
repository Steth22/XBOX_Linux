# Bug list

Every problem seen, however small, goes here the moment it is noticed (owner's rule,
2026-12-10). Work the current one to the end, then continue down the list.
Status: OPEN, WORKING, FIXED (pack/commit), WONTFIX (reason).

| # | Seen | Problem | Evidence | Status |
|---|------|---------|----------|--------|
| 1 | 2026-12-10 PS4 | In Console Mode the PC Mode taskbar shows over a running game (looks like "PC Mode"). A second shell (`urax-shell.prev`, PC bar surface) runs inside the console session. | Screenshot 12:35 (taskbar over fullscreen Minecraft); journal `urax-shell.prev[421585]: bar takes the taskbar only` 12:26:12. Cause: `urax-desk-watch` (setsid from PC Mode) counted the console's kwin_wayland as PC alive and started the PC desktop there. | FIXED pack 79 (taskbar gone on the PS4, 12:40) |
| 2 | 2026-12-10 PS4 | F11 in a PS4 game in Console Mode drops it out of fullscreen; a second F11 does not bring it back. Not shadPS4's hotkey (F11 stays active with `hotkey_fullscreen` commented out, while F3 stops working). shadPS4 handles F11 itself, past its hotkey config. | Screenshots 12:33–13:03 | FIXED pack 81 (Console Mode KWin script keeps a full-screen window full screen; F11 twice on the PS4 13:05: stays full screen) |
| 3 | 2026-12-10 PS4 | shadPS4 hotkeys F2/F3/F4/F5 open emulator menus (settings, friends/invitations, virtual users) during play in Console Mode. | Screenshot 12:23 (settings + Invitations) | FIXED pack 78 (commented out in Console Mode, restored elsewhere) |
| 4 | 2026-12-10 PS4 | A run of F9 pause/resume presses deadlocked shadPS4: main thread stuck in `pthread_mutex_lock`, input dead, frame frozen with "Emulation Paused"; only SIGKILL ended it (SIGTERM ignored). | gdb backtrace 12:30; 9 pause + 9 resume lines in shad_log | FIXED pack 78 (F9/F8 off in Console Mode); upstream bug still there |
| 5 | 2026-12-10 PS4 | Screen showed "Emulation Paused" while the log's last line was "Game Resumed" (state and overlay disagree). | Screenshot 12:29 vs shad_log | OPEN |
| 6 | 2026-12-10 PS4 | AI keyboard (`keyboard` tool) presses register twice: Minecraft menus move 2 steps, F9 toggles pause twice. | Kernel-level capture 13:11: one press = exactly one down + one up; F10 toggled once. The F9 runs were the owner's presses. Menu double-step still to check in a menu. | PARTLY (device verified) |
| 7 | 2026-12-10 PS4 | Console Mode's KWin froze ~4 min after shadPS4 was SIGTERMed (07:42), then the session ended. Not reproduced at 12:30 (SIGKILL). | progress-log 2026-12-10 | OPEN |
| 8 | 2026-12-10 PS4 | In Console Mode `graphical-session.target` is inactive, so `xdg-desktop-portal` fails to start; Spectacle (screenshots) cannot register with the portal; Flatpak file pickers need it too. | journal 12:23:55 | FIXED pack 83 (urax-console-session.target binds graphical-session.target; portal answered on the PS4 13:14) |
| 9 | 2026-12-10 PS4 | `input-remapper-service` errors when a USB mouse/keyboard is plugged in: "autoload before a user told the service about their session (set_config_dir)". Bazzite's service; no presets exist, only log noise. | journal 12:25:04 | WONTFIX (harmless) |
| 10 | 2026-12-10 PS4 | Minecraft in-world 7–8 FPS (glide race 15–18): shadPS4 GpuComm thread CPU-bound on one Jaguar core. | progress-log 2026-12-10 profile | OPEN (large) |
| 11 | 2026-12-10 PS4 | The game window title shows a dev build string `shadps4-jaguar-tmp v.0.21.0-136-g6e1902d9-dirty`: the shipped Jaguar binary was built from a temp branch with uncommitted changes. | Screenshot 12:33 | OPEN (needs a shadPS4 rebuild; only visible in a window, which Console Mode now prevents, #2) |
| 12 | 2026-12-10 PS4 | The running shadPS4 was the deleted LTO test binary (inode kept alive) though the original was restored on disk; a launcher did not pick up the swap until restart. | `/proc/427260/exe (deleted)` | FIXED (the game was relaunched 12:32 from the file on disk) |
| 13 | 2026-12-10 PS4 | Console home: the PS4 game tile's subtitle says "App" instead of "Game". | Screenshot 12:31 | FIXED pack 82 ("PS4 game"; PS4 pins count as games) |
| 14 | 2026-12-10 PS4 | Console home: the long title "MINECRAFT: PLAYSTATION®4 EDITION" runs under the notification card and is cut off at the right edge. | Screenshot 12:31 | FIXED pack 82 (one line, max 1270px, ellipsis) |
| 15 | 2026-12-10 PS4 | The "AI Full Control" notification pops up on every AI connection, also over a game. | Screenshots 12:31, 12:34 | KEEP (security notice: the owner must see when an AI controls the device) |
| 16 | 2026-12-10 PS4 | Two Minecraft saves are both named "New World" (033044, 035210), easy to open the wrong one. | Load screen | OPEN (owner's data, note only) |
| 18 | 2026-12-10 PS4 | A PC Mode window (Settings > Bluetooth devices, desktop window with title bar) is open over the game in Console Mode; opened from the stray PC taskbar (#1). Console Mode should not show PC-style app windows over a game. | Screenshot 12:40 | FIXED with #1 (no PC desktop in Console Mode, so no PC taskbar to open it from) |
| 19 | 2026-12-10 PS4 | Bluetooth lists "Wireless Controller – Ready to pair" under Other devices though it was paired. | Screenshot 12:40 | see #22 |
| 20 | 2026-12-10 PS4 | Bluetooth list shows a bare MAC address (23-5E-A0-0C-FA-2B) as a device name. | Screenshot 12:40 | FIXED pack 85 ("Unknown device") |
| 21 | 2026-12-10 PS4 | Pairing from Settings fails in Console Mode: no Bluetooth agent ("Authentication attempt without agent"), each try waits out 20–60 s. | journal 12:37–12:41 (`bt-pair 60335ms`) | FIXED pack 80 (`--agent NoInputNoOutput` on pair) |
| 22 | 2026-12-10 PS4 | The DualShock was "Paired: yes, Bonded: no" (link key lost): BlueZ rejects it on every reconnect ("Rejected connection from !bonded device"), and Settings treated it as already paired. | bluetoothctl info; journal 12:40:05 | FIXED pack 80 (Settings re-pairs such a device); controller itself: waiting for owner to charge / re-pair |
| 23 | 2026-12-10 PS4 | `bluetoothd`: "Unexpected NULL btd_adv_monitor_manager object upon power down" each time Bluetooth is turned off. | journal 12:38:55, 12:39:34 | OPEN (BlueZ, likely harmless) |
| 24 | 2026-12-10 mockup | Files: a folder made with New gets the date 08/12/2026 19:28 instead of now (seeded files get random past dates; new ones did too). | Mockup screenshot 13:01 | FIXED pack 86 (new files: now, size 0) |
| 25 | 2026-12-10 PS4 | `input-remapper-service` shows as two processes. | ps 13:12: second is a child of the first (same service) | NOTE (by design) |
| 26 | 2026-12-10 PS4 | Leaving Console Mode for PC Mode gave a black screen: the console's dead display (wayland-0) stayed in the user manager's environment, urax-shell --desktop aborted twice ("no Qt platform plugin"), and no desk watcher was left to retry. | journal 13:27:19-13:29, coredumps | FIXED pack 87 (unset stale env + restart urax-desk-watch per PC Mode start) |
| 27 | 2026-12-10 PS4 | DS4 plugged in by USB in Console Mode: "sixaxis: Authentication attempt without agent", so the cable pairing is refused. | journal 13:23:50 | OPEN |
| 17 | 2026-12-10 PS4 | `pgrep shadps4` misses the process (its name is `shadPS4…`); tooling detail for checks. | Checks 12:23 | NOTE |

## Owner tasks queued
- DONE 2026-12-10: Files window in the HTML mockup rebuilt in the Windows 11 File Explorer layout (Fluent UI System Icons, MIT; license in design/assets).
