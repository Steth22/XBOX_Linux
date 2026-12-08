# Quick PS4 updates (no full image build)

The PS4 updater only replaces managed files (usr/libexec/urax/, the shell UI, Urax icons,
urax-shell, image.env, the Wi-Fi polkit rule). When a change touches only those (and not the
C++ shell), build the pack on any PC in seconds instead of the 45-minute CI run:

1. Commit with `[skip ci]` in the message and push to `uraxos`.
2. Download the current `uraxos-ps4-update.json` and its `.pack` from release `ps4-latest`.
3. `python mkpack.py <repo> uraxos-ps4-update.json <old.pack> <commit-of-old-pack> out`
4. `python verify.py <updater-from-the-PS4's-version> out/uraxos-ps4-update.json out/<new>.pack`
5. Upload the new `.pack` first, then `uraxos-ps4-update.json` (both `--clobber`).

Changes to os/shell/*.cpp need the full CI build (urax-shell is compiled there).
