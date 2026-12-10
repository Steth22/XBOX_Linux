#!/bin/bash
# Runs once inside the image build (see image/Containerfile). Everything here becomes part of
# the read-only /usr of UraxOS. Per-machine state (users, Wi-Fi, games) lives in /var and /etc.
set -euo pipefail

# Runtime packages the base image may not have.
dnf5 -y install --setopt=install_weak_deps=False python3-argon2-cffi qt6-qtwebengine qt6-qtwebchannel layer-shell-qt \
  greetd cage python3-gobject pipewire-utils brightnessctl playerctl
# Arabic for the system and Linux apps (Settings > Language).
dnf5 -y install glibc-langpack-ar google-noto-sans-arabic-fonts 2>/dev/null || echo "note: Arabic packages not all found"
# Recording / replay / streaming (GPU encoding). Not every base repo has it; the capture
# service falls back to the Flatpak build if this package is missing.
dnf5 -y install gpu-screen-recorder ffmpeg-free 2>/dev/null || echo "note: gpu-screen-recorder not in repos"

# Updates are ours (urax-update / urax-auto-update.timer), not the base image's updater.
for t in uupd.timer rpm-ostreed-automatic.timer bootc-fetch-apply-updates.timer; do systemctl disable "$t" 2>/dev/null || true; done
install -d /etc/uraxos && touch /etc/uraxos/auto-update
systemctl enable urax-auto-update.timer

# Login goes through greetd + our profile picker instead of SDDM.
for dm in plasmalogin.service sddm.service gdm.service; do systemctl disable "$dm" 2>/dev/null || true; done
rm -f /etc/systemd/system/display-manager.service
# Bazzite pops its welcome portal, announcements and a first-run Steam download over the
# console at every login. UraxOS has its own first-run and starts Steam only when a game needs it.
rm -f /etc/skel/.config/autostart/bazzite-portal.desktop /etc/skel/.config/autostart/steam.desktop /etc/xdg/autostart/bazzite-announcement.desktop
systemctl enable greetd.service
# No "shake the pointer to find it" for every profile, old ones too (merged into Bazzite's
# own system kwinrc rather than replacing it).
if command -v kwriteconfig6 >/dev/null; then kwriteconfig6 --file /etc/xdg/kwinrc --group Plugins --key shakecursorEnabled false
else printf '\n[Plugins]\nshakecursorEnabled=false\n' >> /etc/xdg/kwinrc; fi
# Fullscreen games must not tear (KWin allows tearing by default when a game turns V-Sync off).
if command -v kwriteconfig6 >/dev/null; then kwriteconfig6 --file /etc/xdg/kwinrc --group Compositing --key AllowTearing false
else printf '\n[Compositing]\nAllowTearing=false\n' >> /etc/xdg/kwinrc; fi
# Install legacy Xcursor names and set the default for new and existing Plasma profiles.
# KDE still honors an explicit per-user theme choice.
cursor_dir=/usr/share/icons/Urax/cursors
while read -r target aliases; do
  read -r -a cursor_names <<< "$aliases"
  for alias in "${cursor_names[@]}"; do
    ln -s "$target" "$cursor_dir/$alias"
  done
done < /tmp/urax-cursor-aliases.txt
rm -f /tmp/urax-cursor-aliases.txt
kwriteconfig6 --file /etc/xdg/kcminputrc --group Mouse --key cursorTheme Urax
chmod 755 /usr/libexec/urax/svc/* /usr/libexec/urax/urax-notifyd
# Ready bytecode for the shared Python modules: profiles cannot write it next to them.
python3 -m compileall -q /usr/libexec/urax || true
# Our notification server replaces Plasma's (plasmashell is masked below).
systemctl --global enable urax-notifyd.service
# Per-game settings: Steam games start through urax-run (prepared at sign-in, before Steam).
systemctl --global enable urax-steam-prep.service
chmod 755 /usr/bin/urax-run /usr/libexec/urax/urax-run /usr/libexec/urax/urax-backupd /usr/libexec/urax/urax-factory-reset
# Signed game-save backups and the factory reset (armed from Settings, runs on next boot).
systemctl enable urax-backupd.socket urax-factory-reset.service
# Parental controls (daily play time, bedtime) and the firewall, on by default.
chmod 755 /usr/libexec/urax/urax-limits
systemctl enable urax-limits.timer
systemctl enable firewalld.service 2>/dev/null || true

# Which image this system updates from. urax-update reads it; switching channel rewrites
# the bootc origin, not this file.
install -d /usr/share/uraxos
cat > /usr/share/uraxos/image.env <<EOF
URAX_IMAGE_REF=${IMAGE_REF}
URAX_DEFAULT_CHANNEL=${IMAGE_TAG}
URAX_VERSION=${URAX_VERSION}
EOF

# Branding: keep Fedora's ID (tools depend on it), change the visible name.
sed -i -e 's/^NAME=.*/NAME="UraxOS"/' \
       -e 's/^PRETTY_NAME=.*/PRETTY_NAME="UraxOS '"${URAX_VERSION}"'"/' \
       -e 's/^VARIANT=.*/VARIANT="UraxOS"/' /usr/lib/os-release
grep -q '^IMAGE_VERSION=' /usr/lib/os-release || echo "IMAGE_VERSION=\"${URAX_VERSION}\"" >> /usr/lib/os-release

# Signature policy: only enforced when the repo ships a public key (image/system_files/
# etc/pki/containers/uraxos.pub). Without a key the image still updates, unsigned.
if [ -f /etc/pki/containers/uraxos.pub ]; then
  python3 - "${IMAGE_REF}" <<'PY'
import json, sys
ref = sys.argv[1]
path = '/etc/containers/policy.json'
pol = json.load(open(path))
pol.setdefault('transports', {}).setdefault('docker', {})[ref] = [{
    'type': 'sigstoreSigned',
    'keyPath': '/etc/pki/containers/uraxos.pub',
    'signedIdentity': {'type': 'matchRepository'},
}]
json.dump(pol, open(path, 'w'), indent=2)
PY
  install -d /etc/containers/registries.d
  printf 'docker:\n  %s:\n    use-sigstore-attachments: true\n' "${IMAGE_REF%%/*}" \
    > /etc/containers/registries.d/uraxos.yaml
fi

# Windows-style shortcuts (Win+V/W/X/R/H) and clipboard history.
dnf5 -y install wl-clipboard partitionmanager 2>/dev/null || dnf5 -y install wl-clipboard 2>/dev/null || true
dnf5 -y install v4l-utils 2>/dev/null || true   # camera list in Settings > Devices
# Fingerprint readers (Settings > Accounts > Fingerprint) and the avatar folder.
dnf5 -y install fprintd fprintd-pam 2>/dev/null || true
dnf5 -y install orca 2>/dev/null || true   # screen reader (Settings > Accessibility)
# Virus scan (signatures refreshed by clamav-freshclam from ClamAV's mirrors) and OCR (Win+Shift+T).
dnf5 -y install clamav clamav-update 2>/dev/null || true
systemctl enable clamav-freshclam.service 2>/dev/null || true
dnf5 -y install tesseract tesseract-langpack-ara tesseract-langpack-eng 2>/dev/null || dnf5 -y install tesseract 2>/dev/null || true
authselect enable-feature with-fingerprint 2>/dev/null || true
# The design's font (Cairo, OFL) for every app, so PC Mode windows match the UraxOS look.
mkdir -p /usr/share/fonts/cairo && curl -fsSL -o "/usr/share/fonts/cairo/Cairo[slnt,wght].ttf" "https://github.com/google/fonts/raw/main/ofl/cairo/Cairo%5Bslnt%2Cwght%5D.ttf" && fc-cache -f /usr/share/fonts/cairo || echo "::warning::Cairo font not installed"
# SELinux: let the greeter reach urax-accountsd (see usr/share/uraxos/selinux/uraxos.cil).
semodule -i /usr/share/uraxos/selinux/uraxos.cil || echo "::warning::uraxos SELinux module not installed"
# UraxOS app icons (usr/share/icons/hicolor/*/apps/uraxos-*.png).
gtk-update-icon-cache -f -t /usr/share/icons/hicolor 2>/dev/null || true
chmod 755 /usr/bin/urax-shell-ctl /usr/libexec/urax/urax-clipd
systemctl --global enable urax-clipd.service urax-netusage.timer urax-guide.service
chmod 755 /usr/libexec/urax/urax-guide /usr/libexec/urax/urax-padmap /usr/libexec/urax/svc/padmap /usr/libexec/urax/urax-mc-tune /usr/libexec/urax/urax-automount /usr/libexec/urax/urax-console-session /usr/libexec/urax/urax-console-inner /usr/libexec/urax/urax-ai

# System apps install from Flathub as soon as there is internet (/usr/share/uraxos/apps.list).
chmod 755 /usr/libexec/urax/urax-first-apps /usr/libexec/urax/urax-greeter-session
systemctl enable urax-first-apps.service urax-appstream.timer
chmod 755 /usr/libexec/urax/urax-update-check
# Android apps (set up on demand in Settings > Apps; downloads Android the first time).
dnf5 -y install waydroid 2>/dev/null || echo "note: waydroid not in repos"

# Developer tools: Linux containers and Plasma's remote desktop server (both off until asked).
dnf5 -y install distrobox krdp 2>/dev/null || dnf5 -y install distrobox 2>/dev/null || true

# Phone link: KDE Connect (encrypted pairing). Open its ports on the local network only.
dnf5 -y install kdeconnectd 2>/dev/null || dnf5 -y install kde-connect 2>/dev/null || true
firewall-offline-cmd --add-service=kdeconnect 2>/dev/null || true

# Our PC Mode replaces the Plasma desktop shell; KWin stays as the window engine.
install -d /etc/systemd/user
ln -sf /dev/null /etc/systemd/user/plasma-plasmashell.service

chmod 755 /usr/libexec/urax/urax-accountsd /usr/bin/urax-accounts /usr/bin/urax-update
systemctl enable urax-accountsd.socket
echo "urax build: done (${URAX_VERSION}, channel ${IMAGE_TAG})"
