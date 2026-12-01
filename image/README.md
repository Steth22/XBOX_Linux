# UraxOS system image (batch 1)

UraxOS is now built as a **bootc image** on Fedora Atomic (base: Bazzite). The old Arch
disk builder in `os/build.sh` stays for reference until this image passes the VirtualBox test.

## Why bootc
- **Updates download only what changed** (container layers), not the whole system.
- **Nothing breaks on update**: the system is read-only and the previous image stays on disk.
  `urax-update rollback` (or the boot menu) goes back.
- **Cheap hosting**: images live on GitHub Container Registry (free for public images).

## Layout
- `Containerfile`: two stages. Stage 1 compiles `urax-shell`; stage 2 is the OS.
- `build.sh`: runs inside the image build (packages, branding, signature policy).
- `system_files/`: copied to `/` as-is.
  - `urax-accountsd` (+ socket): profiles, PINs (argon2id), lockout, guest. No profile limit.
  - `urax-accounts`: command-line client.
  - `urax-update`: status / check / apply / channel (release, beta) / rollback.
  - `/var/lib/urax/games`: shared game folder (group `urax-games`), so a game installs once for all profiles.
- `.github/workflows/uraxos-image.yml`: cloud build. Two variants: `uraxos` (AMD/Intel) and `uraxos-nvidia`.

## Channels
| Channel | Built from |
|---|---|
| beta | every push to branch `uraxos` |
| release | a `v*` tag, or a manual run with channel = release |

## Signing (optional, recommended before going public)
1. Create a key pair once: `cosign generate-key-pair` (https://github.com/sigstore/cosign).
2. Add `cosign.key` contents as the repository secret `SIGNING_SECRET`.
3. Commit `cosign.pub` as `image/system_files/etc/pki/containers/uraxos.pub`.
Then every image is signed in CI and installed systems refuse unsigned updates.
Keep `cosign.key` offline; whoever has it can push updates to every UraxOS machine.

## Test in VirtualBox
Run the workflow manually (Actions › uraxos-image › Run workflow) with **disk** ticked.
Download the `*-disks` artifact: the `.vmdk` is the VirtualBox disk (EFI on, 4+ CPUs, 6+ GB RAM),
the `.iso` installs on real hardware. Login for the test disk: `urax` / `urax`.

## Not verified yet
Nothing here has been built yet. Package names (`kwayland-devel`, `layer-shell-qt-devel`) and the
Bazzite base tags are taken from Fedora/Bazzite naming and will be confirmed by the first CI run.
