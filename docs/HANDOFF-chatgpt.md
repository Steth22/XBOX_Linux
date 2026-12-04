# Handoff for a temporary assistant (read all of it before doing anything)

You are helping the owner of **UraxOS** while his main assistant is unavailable. Be careful:
the owner is not a programmer and cannot fix mistakes himself.

## How to talk to the owner
- Always answer in **Saudi Arabic**, short and plain. Avoid English words, even technical ones
  (say "نقل الملفات" not "FTP"). Code, file contents and on-screen UI text stay in English.
- Give steps as a numbered list. No commands for him to type unless there is no other way;
  anything he must copy goes in a code block.
- He is often away from the PC. Do not ask him for the PS4's IP address (see below).

## Hard rules (breaking these can destroy his work)
1. **Do NOT `git push`** to `Steth22/XBOX_Linux` branch `uraxos` while a GitHub Actions run of
   `uraxos-image` or `uraxos-ps4` is in progress, and not at all while the PS4 update below is
   still running: a push starts a new PS4 build that **replaces the release `ps4-latest`** in the
   middle of the download. Check first: `gh run list --repo Steth22/XBOX_Linux --limit 5`.
2. **Never delete** anything on the PS4 except the files named in this document.
3. **Do not turn off or put the PC to sleep**: a background job on it is doing the PS4 update.
4. No exploit / jailbreak code. GoldHEN is already running on his PS4; that is all we use.
5. Never call `urax.quit()` in the shell's JavaScript during tests: it powers the device off.
6. Do not change the design without asking him (`design/console-mockup-v5-latest.html` is the
   source of truth). Plan: `plan/UraxOS_PLAN_v7.md`. Progress: `docs/progress-log.md`.

## What UraxOS is
A console-style + PC-style shell (Qt6 WebEngine, `os/shell/`) on top of Bazzite (Fedora bootc).
Image built by GitHub Actions (`.github/workflows/uraxos-image.yml`), PS4 package by
`.github/workflows/uraxos-ps4.yml` (published to release `ps4-latest` in parts under 2 GB).
Repo on the PC: `C:\Users\odh23\uraxos` (branch `uraxos`).

## The PS4 (state on 2026-12-04)
- Firmware 13.52, GoldHEN 2.4b18. GoldHEN file transfer (FTP) on **port 2121**.
- Address changes (DHCP). Find it yourself: MAC `40:99:22:b5:e4:77` (Wi-Fi) or
  `c8:63:f1:55:ff:67` (cable). Script: `python -I findps4.py` (scratchpad, below) prints it.
- Linux boot files are in `/data/linux/boot/` (bzImage, initramfs.cpio.gz, bootargs.txt).
  `bootargs.txt` has **no `video=` option on purpose**: his small monitor goes black with
  Linux; he installs and uses it on a **TV**.
- Linux is started from GoldHEN: Payloads > `linux-2048mb.bin` (NOT `-gaming`, NOT `1024mb`).
- **Why the PS4-drive install works the way it does**: Linux cannot write big files to the
  PS4's own drive (it fails around 4.6 GB, then the drive goes read-only). So the PC sends an
  **all-zero file** `/user/home/uraxos-ps4.img` over FTP while the PS4 is on its own system,
  and the loader installs UraxOS *inside* that file (device-mapper; no Linux writes to the PS4
  filesystem). It installs only into an all-zero file: to update, delete the old `.img`, send
  the new `uraxos-ps4-rootfs.tar.xz`, send a new zero file. Profiles/settings are lost then.

## What is running right now (background job on the PC)
Script: `C:\Users\odh23\AppData\Local\Temp\claude\585a0d1bea9c73ba\b8d04487-1fce-4455-a167-3b8f6bf0ad0b\scratchpad\pipeline.sh`
Log:    `...\b8d04487-1fce-4455-a167-3b8f6bf0ad0b\tasks\bbwve5eu0.output`
It does, in order, by itself:
1. Waits for the `uraxos-ps4` build of commit `3d8d569` to succeed.
2. Downloads the parts in parallel (`pdl2.py`, resumes after drops), joins, checks SHA-256.
3. Waits until the PS4 is on its own system with FTP on, deletes `/user/home/uraxos-ps4.img`,
   sends `/user/home/uraxos-ps4-rootfs.tar.xz`.
4. Sends a new 32 GB zero file as `uraxos-ps4.img.part`, renames it to `uraxos-ps4.img`
   (`zeroimg.sh`, resumes by appending).
5. Prints `ALL DONE`.
Read the log to see where it is. If it stopped with an error, tell the owner in plain Arabic
and **do not improvise**: the safe fix is usually to run the same script again (each step
resumes). Never run two copies at once (two uploads to the same file corrupt its size).

Then the owner, on the TV: GoldHEN > Payloads > `linux-2048mb.bin` > card **UraxOS** >
install to the **PS4 drive (HDD)**. About 10 minutes. Do not turn off during it.

## What this update contains (commits on `uraxos`)
- Wi-Fi: "Wrong password" was shown for ANY failure (bridge.cpp, op `wifi`). Now only a real
  key refusal says it; open networks skip `--ask`; other failures show nmcli's real error.
  On the PS4 the real Wi-Fi cause is still unknown: if it fails, ask him for a photo of the
  new message. Workaround: network cable.
- "Check Installer" (right-click a downloaded file in Files or on the desktop): `svc/installer`.
- KDE "shake the pointer to grow it" turned off (`image/build.sh`, skel `kwinrc`).

## Open work (do NOT start big changes without the owner saying so)
- Cursor theme from his images: `design/assets/cursors/cursor-sheet.webp` (24 cursors, white
  background to remove) and `busy-frames.webp` (8 frames). Not built yet.
- Lock-screen and profiles wallpapers: waiting for his images (prompts in
  `docs/review/icons-prompt.md`).
- Later: system tray, multi-monitor, taskbar previews.

## If unsure
Stop and tell the owner in Arabic what you found and what you suggest. Doing nothing is safer
than guessing on his PS4 or his repo.
