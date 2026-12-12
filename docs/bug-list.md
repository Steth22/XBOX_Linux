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
| 10 | 2026-12-10 PS4 | Minecraft in-world 7–8 FPS (glide race 15–18): shadPS4 GpuComm thread CPU-bound on one Jaguar core. | progress-log 2026-12-10 profile | PARTLY: revision 3 in pack 115 improved the matched shoreline average from 9.02 to 10.24 FPS and the short route from 5.89 to 6.61 FPS. Dense views still need work. |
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
| 26 | 2026-12-10 PS4 | Leaving Console Mode for PC Mode gave a black screen: the console's dead display (wayland-0) stayed in the user manager's environment, urax-shell --desktop aborted twice ("no Qt platform plugin"), and no desk watcher was left to retry. | journal 13:27:19-13:29, coredumps | FIXED packs 87/89/90. Real cause (from pack 83): graphical-session.target stayed active after Console Mode, so PC Mode's autostart ran the desktop before KWin had a display. Console exit now stops it, clears the display env and restarts the desk watcher |
| 27 | 2026-12-10 PS4 | DS4 plugged in by USB in Console Mode: "sixaxis: Authentication attempt without agent", so the cable pairing is refused. | journal 13:23:50 | OPEN |
| 28 | 2026-12-10 PS4 | PC Mode > Switch to Console Mode: the console screen opened first, then asked "Switch to Console Mode?"; "Switch" showed power options and nothing switched. KWin asks every window to close at logout; the UraxOS shell windows answer a close with their power menu, so the KDE logout never finished (screen black). | Owner report 13:3x; journal 13:32:59; plasma-shutdown stuck | FIXED pack 88 (no question when nothing is open; switch/sign-out closes the shell windows first, then KDE logout, forced after 15 s) |
| 29 | 2026-12-10 PS4 | `installer --launch-ps4` starts a second shadPS4 when the game already runs (two copies of the same game, double CPU/memory). | Test 13:59: pids 521829 + 522739 | FIXED pack 93 (same game: no second copy; another game: notice to close the first) |
| 30 | 2026-12-10 PS4 | After Console Mode → PC Mode the desk watcher was not running (the one started at console exit did not survive). The desktop came up anyway (autostart), but no restart if it later dies. | pgrep 13:53 | OPEN |
| 31 | 2026-12-10 PS4 | shadPS4 renames its main thread ("shadPS4:Main"), so `pgrep -x shadps4` finds nothing; scripts must match the full path. | 13:58 | NOTE |
| 32 | 2026-12-10 PS4 | Console Mode: the Quick Menu did not work inside apps/games. PC Mode's "controller as mouse" mapping (padmap, game "desktop") stayed live in Console Mode whenever the console page was hidden, so it grabbed the pad from the game (mouse instead of controller). | Owner report 14:0x; urax-padmap.json grabbed:true, game:desktop in Console Mode | FIXED pack 92 (desktop mapping only outside Console Mode) |
| 33 | 2026-12-10 PS4 | Holding PS over a game opened the Quick Menu over Home, not over the game. Three causes: the console window was opaque; the console's window tidy-up (host.js protectConsole) minimized every app while it was on screen; KWin draws nothing under a full-screen window at full opacity. Play on a running game also left a black screen (KWin's activate request keeps a minimized window minimized, and SDL minimizes a full-screen game when it loses focus). | Test 14:2x-14:5x with Minecraft running | FIXED packs 93-104: qpOverlay over a KWin snapshot of the game (ScreenShot2, ~50 ms; a see-through console window stays opaque on the PS4, and a KWin-resized console stopped redrawing), uxRaise through launch, session op raise |
| 34 | 2026-12-10 PS4 | svc/session load_script reuses a KWin script name: KWin refuses (-1) a name still loaded, and the unload is not always done in time, so the console's keep-full-screen and window-guard scripts may silently not run on later calls. Raise/see-through use kwin_once (fresh names). | Found while tracing the raise | FIXED pack 100 (load_script/unload_script: a fresh name per load, the last one kept in $XDG_RUNTIME_DIR/<name>.loaded) |
| 35 | 2026-12-10 PS4 | ~/.local/state/uraxos/apps.log has ~912,000 lines: shadPS4's stdout goes there and the file is never trimmed. | wc -l at 14:43 | FIXED pack 100 (trimmed to the last 2000 lines at Console Mode start once over 4 MB) |
| 36 | 2026-12-10 PS4 | urax-guide peaked at ~352 MB memory. | Seen in an earlier profile | OPEN (check) |
| 37 | 2026-12-10 PS4 | Sign-in (PC look): an account with a Linux password opened a console dialog, and with only a controller the on-screen keyboard could not type into it. The keyboard had no copy/paste and one symbols page. | owner | FIXED pack 105: password box under the name (Windows 11), X opens the keyboard, all PS keyboard buttons on the sign-in screen, OPTIONS/••• = Select, Select All, Copy, Cut, Paste; symbols page 2 |
| 38 | 2026-12-10 PS4 | Sign-in password vanished while typing: with the keyboard open the boot pad loop also moved the profile list, which redrew the screen and emptied the box (Codex audit #1 too). A submit with the keyboard open could leave a failed sign-in on Launching (Codex #2); Circle did not close the keyboard (Codex #9). | owner, Codex | FIXED pack 106 |
| 39 | 2026-12-10 PS4 | Session start: the home showed through while Launching faded in, then Launching vanished at once. | owner | FIXED pack 106: Launching covers at once and lifts after the home is drawn (min 1.2 s) |
| 40 | 2026-12-10 PS4 | PC Mode Lock: a profile with a Linux password and no PIN unlocked with any key. | owner | FIXED pack 106: asks for the password (svc/me verify-password, unix_chkpwd as the user) |
| 41 | 2026-12-10 PS4 | File Explorer search: the controller did not open the keyboard (click landed on the field's frame) and typed letters were lost (each letter redraws the field). Paste into a full field / into another field (Codex #10, #11). | owner, Codex | FIXED pack 106: kbLive follows the redrawn box; pad click on a small field frame opens its box |
| 42 | 2026-12-10 Codex | Two PS4 games can both pass the duplicate guard if started before either reaches exec (svc/installer launch_ps4): needs a per-user lock. | Codex audit | FIXED pack 108: a lock held for the game's life (fd passes through exec) |
| 43 | 2026-12-10 Codex | Play on title B while title A runs raises A with a toast naming B (host.js run(): first shadps4 window wins). | Codex audit | FIXED pack 108: matches the title ID in the window title; another game = a message |
| 44 | 2026-12-10 Codex | Quick Menu close restores by app id, not the window that was active (two windows of one app); a menu action that opens a dialog after 80 ms can go behind the game. | Codex audit | PARTLY FIXED pack 108: a late dialog brings the console back; restore-by-window still OPEN |
| 45 | 2026-12-10 Codex | captureScreen blocks the GUI thread while KWin answers (Guide hold can stall input). KWin one-shot scripts share a temp file name; console-apps load/unload not serialized. | Codex audit | PARTLY FIXED pack 108: own file per one-shot script, lasting scripts locked; GUI-thread capture still OPEN |
| 46 | 2026-12-10 owner | Capture: Share over a game only took a screenshot (spectacle, ~3 s, PNG only); recording had no limit, timer or free-space check; no PS5-style Create menu or capture settings. | owner | FIXED pack 108: PS5 Create model (shortcut types, Create menu, Settings > Captures, KWin screenshots, trim) |
| 17 | 2026-12-10 PS4 | `pgrep shadps4` misses the process (its name is `shadPS4…`); tooling detail for checks. | Checks 12:23 | NOTE |

## Owner tasks queued
- DONE 2026-12-10: Files window in the HTML mockup rebuilt in the Windows 11 File Explorer layout (Fluent UI System Icons, MIT; license in design/assets).

## 47. PS4 games (Minecraft) would not start: "no Vulkan" from a slow sign-in (FIXED pack 112)
- Seen 2026-12-10: Play on Minecraft did nothing. The sign-in Vulkan check timed out (20 s) on a
  busy PS4 and wrote "none" for the whole boot, so svc/installer refused every PS4 game.
- Fix: a timeout is "unknown", not "none" (40 s); the PS4 launcher asks the driver again
  whenever the answer is not "gpu".

## 48. Quick Menu showed no running game and had no way to close it (FIXED pack 113)
- Seen 2026-12-10 (owner): with Minecraft running, the Quick Menu from Home did not show it and
  there was no Close; the only way out was going back into the game.
- Fix: the running game is the first Quick Menu row on Home and over the game: Return to game,
  Close game (window close first, the PS4 game ended after 4 s if it ignores it), Saved data.

## 49. OPTIONS on a Home tile did nothing (corrected in pack 114)
- Pack 113 checked whether the capture menu element existed. It always exists, so the Home gate now checks whether it is open. The controller regression check covers the hidden and open capture menu, a held button, and Settings.
- Owner wants the PS4 side menu. Now: Close application (when running), Saved data, Information
  (title ID, version, size, add-ons), Delete (game + update + add-ons; saves stay), Close.
- Several saves per PS4 game: new save = the game starts as the first time; switching only with
  the game closed. Verified on the PS4: new empty save, back to the main save byte for byte.

## 50. A PS4 game kept its sound and controller input behind Home (FIXED pack 116)
- Seen 2026-12-11 (owner): back on Home, Minecraft's sound kept playing and the controller still
  moved the game (shadPS4 reads the controller without window focus).
- Fix: while the console is the active window over a running PS4 game, the game is held
  (svc/installer ps4-pause: SIGSTOP), and let go (SIGCONT) before it comes back, when it is
  active again, and when the shell starts. Close game sends SIGCONT before SIGTERM.

## 51. The console interface takes ~1.8 GB of RAM (OPEN)
- Measured 2026-12-11 on the PS4 (Console Mode, Home, no game): one QtWebEngine renderer
  1558 MB PSS (1.5 GB anonymous; JS heap is capped at 256 MB, so most of it is decoded images /
  software raster tiles), urax-shell 229 MB, other WebEngine helpers ~70 MB. RAM 5.9 GB total,
  ~3 GB available. Also running and likely not needed on a console: kdeconnectd, kwalletd6/
  ksecretd, freshclam, kunifiedpush, obex, several portals.
- Owner: "make our system lighter and faster". Blocks the native-GPU path (needs ~4.6 GB of
  backed direct memory for Minecraft) and leaves less RAM for games in general.
- Findings (2026-12-11, measured with the remote debugger on the PS4):
  - A restarted shell starts at ~140 MB; the 1.5 GB was growth, ~0.9 MB/s on Home.
  - Infinite CSS animations on full-screen layers (background `drift`/`pan`, power `ring`) in the
    software compositor: ~0.7 MB/s. Pack 117: still background on <= 8 GB devices, every
    animation paused while another app is in front (the flags keep the shell un-throttled).
  - Five controller-polling requestAnimationFrame loops (~430 getGamepads reads/s): the rest.
    Pack 118: timer-based requestAnimationFrame; pack 119: one shared controller read per 8 ms.
  - Pack 120/121: memory guard in urax-shell (main.cpp). Every 30 s it reads the console page's
    PSS; past URAX_PAGE_MEM_MB (default 320) it asks the page (uxCanReload) and, when an app is
    in front or Home was untouched for 10 min (3 min past twice the limit), ends the page process;
    the crash path loads the page fresh, without the launch screen (sessionStorage flag).
    A plain reload kept the memory (same process). Verified on the PS4 with a 130 MB limit:
    after 10 idle minutes the page went 188 -> 114 MB (new process). Pack 119 alone: 119 -> 175 MB
    in 10 min, MemAvailable 3.0 -> 4.4 GB after the animation fixes.
  - Still to check: the page restart while a game is in front (no focus steal, the game keeps
    running), and the screen right after a guard restart.

## 52. Rayman Legends (CUSA00031) crashes when its main menu loads (FIXED in the shadPS4 build of 2026-12-11)
- Reproduced 2026-12-11 without input: ~70 s after start, right after the intro video stops:
  "(Game:Main) signals.cpp SignalHandler: Unreachable code!" (unhandled guest access violation).
- Cause (likely): no firmware modules, and shadPS4 had no HLE for libSceUlt, so every Ult call
  hit the generic stub. The game takes ~31,500 sceUltMutexLock/Unlock pairs per run from two
  worker threads; the stub locks nothing, the threads race and corrupt memory. The game is rated
  Playable upstream with the real firmware libSceUlt.sprx (which we do not use).
- Fix in progress: `.github/shadps4-ult.patch` (HLE Ult mutexes + waiting queue pools, real
  mutual exclusion keyed by guest object address), built by `shadps4-jaguar.yml`. The native GPU
  patch is now applied only on the `urax/native-gpu` branch.
- Real cause (found by disassembling the trap site 0xb889b0): the game's video wrapper calls
  sceAvPlayerStop after sceAvPlayerIsActive returned false and runs `int 0x41` (its assert) when
  Stop returns a negative value. shadPS4 returned ORBIS_AVPLAYER_ERROR_OPERATION_FAILED for an
  already-stopped player; the PS4 returns OK. `.github/shadps4-avplayer-stop.patch` fixes it.
  The Ult HLE (#52 first guess) stays: the game's mutexes were no-ops.
- Verified on the PS4: past the intro, still running after 3+ minutes, loading its bundles.
  Old emulator kept as `.shadps4/shadps4.pre-ult`. Not yet verified: the main menu itself and
  gameplay (the AI screenshot tool answered "err", see #53).

## 53. AI overlay screenshot answers "err" (OPEN)
- 2026-12-11 after several shell restarts: `shot /tmp/gs.jpg` on urax-ai-overlay.sock returns
  "err"; once the socket refused connections until the overlay was restarted.
- Owner saw a black screen after choosing Rest mode at the moment Rayman crashed (12:56); the
  journal shows no rest-now call. The shell was restarted to recover; check Rest mode on its own.

## 54. Screen stays black after Rest mode on the PS4 (FIX SHIPPED, verify)
- Rest mode turns the screen off with `kscreen-doctor --dpms off`. On wake (`--dpms on`) the PS4
  HDMI bridge refuses: kernel `ps4_bridge_enable: mode not available` / `enable failed`
  (2026-12-11 12:57, again 13:21 when cycled by hand). KScreen still reports dpms "on".
- Recovered by a mode change: 1280x720 (mode 9), then back to 1920x1080 (mode 1), "enable ok".
- Fix options: on the PS4, rest_wake bounces the mode when the bridge fails, or Rest mode stops
  using DPMS off (keeps the black rest screen only).

## 55. Controller feels late in Rayman Legends (OPEN, emulator limit)
- 2026-12-11: during play the shadPS4 `GpuComm` thread (PS4 GPU command translation) runs at
  100% of one Jaguar core; Game:Main ~16%. The game is GPU-command bound, so frames come slowly
  and input shows up late. Present mode is already Mailbox. Real fix: the native GPU work
  (progress-log "native GPU"); the emulator has no setting that removes this.
- 2026-12-11 Minecraft (CUSA00265), 2-minute recording while the owner played: controller is
  fine (USB, 250 reports/s, max gap 6.6 ms); flips ~61/s; during play `shadPS4:GpuComm` sits at
  85-95% of one core (idle in menus: ~13%); KWin drops to 2-5% while playing, so compositing is
  not the cause. Same bottleneck as Rayman: GPU command translation on one Jaguar core queues
  frames, which is the delay the owner feels. Fix path: native GPU (PM4 to the real Liverpool).

56. **Share button reached games as a touchpad press** (owner, 2026-12-11). shadPS4's default
  controller file binds `touchpad_center = back`. Fix in pack 125: the installer comments that
  line out on every PS4 launch (`shadps4_share_defaults`). Verify after the next game launch.
57. **Game still read the controller under Home / the Quick Menu** (owner, 2026-12-11). The
  `background_controller_input=False` default (pack 123) applies only at the next game launch;
  no launch had happened since. Verify after relaunching a game.
58. **Overlay Quick Menu looked different from Home's** (owner, 2026-12-11). Pack 125 copies
  Home's Quick Menu stage, rows, colours and Cairo font, plus 15 Codex audit fixes.
59. **"Camera - xdg-desktop-portal-kde" shown on Home** (owner photo, 2026-12-11). It was not a
  camera: Recent gameplay (1 min) started gpu-screen-recorder through the KDE screen-share portal,
  and svc/notify counted every video input stream as a camera. The recorder also stalls at the
  portal's Start step (log ends there, 0% CPU), so the replay never records. Label fixed in
  svc/notify (portal/KWin streams skipped); the portal stall is still open.
60. **Controller dead while an AI checks the device** (owner, 2026-12-11). Not a pad fault:
  urax-ai counts every `shell` call as control, grabs all pads (EVIOCGRAB) and releases them 20 s
  after the last call, so back-to-back AI checks kept the owner's controller held. Also, while
  diagnosing, urax-padmap was killed and had to be started again by hand. Idea: let read-only
  shell checks (no writes) not count as control, or release the pads between calls.
61. **Owner's controller stayed held after AI checks ended** (owner, 2026-12-11). The orange AI
  frame stayed for minutes with no AI calls; restarting urax-ai and Options did not free the pad.
  It came back only after the owner used the touchpad (mouse) to pick Restart, which did not
  actually restart anything. To check: urax-ai idle release (IDLE_AFTER) after a pad replug
  (stale grabbed fds?), and what the Restart item ran.
62. **Controller dead after Home from the overlay Quick Menu** (owner, 2026-12-11; explains #61).
  Home runs `urax-shell`, whose second instance asks the running one to show Home; that path
  showed the console page without waking it from its hidden freeze, so the page read no pad and
  PS was ignored (onScreen). Fix: wake the page (and hide the Quick Menu) on that path.
63. **Adjust Screen blacks the screen ~4 s on every change** (owner, 2026-12-11). kscreen-doctor
  overscan makes a full mode set (the TV re-syncs). To fix next update: preview the edges live
  in the UI without touching the output, and apply to the output once, not on every step.

- #54 fix (2026-12-11): svc settings rest_wake on a PS4 switches to another mode and back after
  DPMS on (`_ps4_hdmi_bounce`). Verify with a real Rest/wake.
- #53 was the local chunked-download script, not the device: the MCP `screenshot` tool works
  (scratchpad aitest/shot.py saves it directly).
- #63 follow-up: the PS4 HDMI bridge ignores overscan, so Adjust Screen now scales the UI itself
  (pack 129); games need the TV's picture-size setting.
- Controller replug in a running game: fix shipped (emulator rev 4, pack 131, release
  shadps4-jaguar; old build kept as shadps4-prev.xz). Takes effect at the next game launch. Verify.
- #64 Native GPU: a few "VM fault at page 0, read from TC0/TC2" per run (texture fetch with a null
  or unmirrored base). No hang, game keeps running. Find which T# is null and map a dummy page at
  GPU VA 0 or skip it.
- #65 Test runs started with systemd-run stay behind the console (protectConsole keeps desktop
  windows under the shell); start test games from the console tile to see them.

66. **Minecraft freezes when entering a world with native GPU enabled** (2026-12-12).
   Game:Main was blocked in the GNM submit wait with the submission lock set. The
   candidate synchronizes lock writes, consumes the pending idle request before
   flushing, and wakes all waiters on the shared condition variable. Hardware
   testing progressed through the save load, then failed on a graphics-ring fence.
   Native GPU was disabled on the test PS4. Keep this open until the cause of the
   GPU timeout is isolated.
67. **Minecraft menus and UI stutter with native GPU enabled** (2026-12-12).
   The 60 flips/s measurement counts submitted flips. Presented-frame pacing is
   unverified. Reimporting the tiled VideoOut image every flip is a candidate cost.
   The world-load GPU timeout blocks a useful in-world pacing comparison.
68. **Quick Menu volume changes do not reliably reach the PS4 HDMI sink** (2026-12-12).
   The HDMI sink accepted and reported a direct 43% test, then returned to 50%.
   The candidate serializes slider requests and resolves the default sink at write time.
   The HDMI service accepted 43% and 61% after the local update. The slider bridge
   also passed a rapid-input test with a mocked service.

69. **Native GPU world load times out an AMDGPU graphics fence** (2026-12-12).
   The kernel soft-recovered the graphics and compute rings; the Vulkan presenter
   lost its device and exited. The candidate remains available for diagnosis only.

70. **Home Quick Menu shows the old volume after switching audio outputs** (2026-12-12).
   Reproduced switching from DualShock 4 at 30% to HDMI at 50%. The menu now reads
   the active output volume without writing the reading back. Installed locally
   on the test PS4 in c0b84c7 and verified 50% to 55% to 50% from the Home slider.
