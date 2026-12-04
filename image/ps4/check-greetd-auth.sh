#!/bin/bash
# Run in a private mount namespace. Temporary PAM account changes disappear on exit.
set -euo pipefail
root=$1
source=$2
temp=$(mktemp -d)
trap 'umount "$root/etc" 2>/dev/null || true; rm -rf -- "$temp"' EXIT
mkdir "$temp/upper" "$temp/work"
mount -t overlay overlay -o "lowerdir=$root/etc,upperdir=$temp/upper,workdir=$temp/work" "$root/etc"
export URAX_PAM_TEST_PASSWORD
URAX_PAM_TEST_PASSWORD=$(python3 -c 'import secrets; print(secrets.token_urlsafe(20))')
chroot "$root" /usr/sbin/useradd -M -s /bin/bash uraxos-pam-test
printf 'uraxos-pam-test:%s\n' "$URAX_PAM_TEST_PASSWORD" | chroot "$root" /usr/sbin/chpasswd
chroot "$root" /usr/bin/python3 - < "$source"
