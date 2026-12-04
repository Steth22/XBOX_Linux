#!/bin/bash
# Turns the unpacked UraxOS image (a bootc/ostree system) into a plain root filesystem that
# the PS4 Linux loader (ps4-multiboot initramfs) installs and boots:
#   /user/home/uraxos-ps4-rootfs.tar.xz  ->  "UraxOS" card in the PS4 boot menu.
# The loader adds the PS4 kernel modules and firmware itself (etc/ps4/kit) and, when
# /user/home/ps4-mesa.tar.xz is there, the PS4 graphics driver build.
# Usage: prepare-rootfs.sh <unpacked root dir>
set -euo pipefail
R="$1"
[ -d "$R/usr" ] || { echo "not a root filesystem: $R" >&2; exit 1; }

# --- Name and logo in the PS4 boot menu ------------------------------------------------
mkdir -p "$R/etc/ps4-distro"
echo "UraxOS" > "$R/etc/ps4-distro/name"
mkdir -p "$R/usr/share/pixmaps"
cp "$R/usr/share/icons/hicolor/256x256/apps/uraxos-console.png" "$R/usr/share/pixmaps/uraxos.png" 2>/dev/null || true
# The loader reads LOGO= from os-release to find the picture.
OSR="$R/usr/lib/os-release"
if [ -f "$OSR" ]; then
  sed -i '/^LOGO=/d' "$OSR"
  echo 'LOGO=uraxos' >> "$OSR"
fi

# --- A marker the shell and services read ----------------------------------------------
mkdir -p "$R/etc/uraxos"
echo "ps4" > "$R/etc/uraxos/platform"
install -D -m 0644 "$(dirname -- "$0")/49-uraxos-ps4-wifi.rules" \
    "$R/etc/polkit-1/rules.d/49-uraxos-ps4-wifi.rules"
install -D -m 0644 "$(dirname -- "$0")/49-uraxos-ps4-update.rules" \
    "$R/etc/polkit-1/rules.d/49-uraxos-ps4-update.rules"
chmod 0755 "$R/usr/libexec/urax/urax-ps4-update"
install -D -m 0644 "$(dirname -- "$0")/urax-ps4-update-recover.service" \
    "$R/usr/lib/systemd/system/urax-ps4-update-recover.service"
install -d "$R/etc/systemd/system/greetd.service.requires"
ln -sfn /usr/lib/systemd/system/urax-ps4-update-recover.service \
    "$R/etc/systemd/system/greetd.service.requires/urax-ps4-update-recover.service"

# --- Not an ostree/bootc system on the PS4 ---------------------------------------------
# /home and friends are symlinks into /var on bootc; tmpfiles creates the targets, but make
# sure they exist before the first boot (the loader may write a user there).
for d in var/home var/roothome var/opt var/srv var/mnt var/usrlocal var/lib/urax; do mkdir -p "$R/$d"; done
chmod 700 "$R/var/roothome"
# Updates come as a new PS4 package: no image updates, no ostree services.
for u in urax-auto-update.timer rpm-ostreed-automatic.timer bootc-fetch-apply-updates.timer \
         ostree-remount.service ostree-boot-complete.service; do
  find "$R/etc/systemd/system" "$R/usr/lib/systemd/system" -path "*.wants/$u" -delete 2>/dev/null || true
  ln -sf /dev/null "$R/etc/systemd/system/$u"
done
# The PS4 kernel has no PSI (pressure stall info): systemd-oomd cannot run there.
for u in systemd-oomd.service systemd-oomd.socket; do ln -sf /dev/null "$R/etc/systemd/system/$u"; done
# Empty fstab: the loader mounts the root, the rest is systemd's default.
: > "$R/etc/fstab"

# --- The PS4 kernel has no SELinux -------------------------------------------------------
if [ -f "$R/etc/selinux/config" ]; then
  sed -i 's/^SELINUX=.*/SELINUX=disabled/' "$R/etc/selinux/config"
fi

# --- The loader creates a "uraxos" login when the system has no user (uid 1000-59999).
# UraxOS makes its own profiles at first start, so give it a hidden system account that
# satisfies that check without showing up as a profile (no login shell). uid 1000, so
# useradd keeps giving real profiles the next numbers (1001...) inside the profile range.
if ! awk -F: '$3 >= 1000 && $3 < 60000 { f = 1 } END { exit !f }' "$R/etc/passwd"; then
  echo 'ps4kit:x:1000:1000:PS4 loader placeholder:/nonexistent:/usr/sbin/nologin' >> "$R/etc/passwd"
  echo 'ps4kit:x:1000:' >> "$R/etc/group"
  echo 'ps4kit:!*:20000::::::' >> "$R/etc/shadow"
fi

# --- PS4 defaults ------------------------------------------------------------------------
# 8 GB shared with the GPU and a slow drive: lighter defaults for games and capture.
mkdir -p "$R/etc/environment.d"
cat > "$R/etc/environment.d/80-uraxos-ps4.conf" <<'EOF'
URAX_PLATFORM=ps4
EOF

echo "PS4 root filesystem ready: $R"
