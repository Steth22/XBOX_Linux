#!/bin/bash
# Run a shadPS4 native-GPU test build on the PS4 without risking the console:
# - stops by itself after RUNTIME seconds;
# - a watchdog kills it if available memory falls under MIN_MB (GTT pages cannot be swapped:
#   a 64 MB-chunk build froze the PS4 on 2026-12-11).
# Run as root:  run-test.sh <shadps4 binary> <title id> [runtime s] [min MB]
set -u
BIN=$1 TID=$2 RUNTIME=${3:-300} MIN_MB=${4:-700}
G=/var/home/haging/.local/share/urax-apps/ps4/$TID
UNIT=urax-ngpu-test
systemctl --user -M haging@ stop $UNIT 2>/dev/null
systemd-run --user -M haging@ --collect --unit $UNIT -p WorkingDirectory=$G -p RuntimeMaxSec=$RUNTIME \
  --setenv=URAX_NATIVE_GPU=1 --setenv=URAX_NATIVE_GPU_BUDGET_MB=1536 \
  --setenv=VK_DRIVER_FILES=/opt/ps4-mesa/share/vulkan/icd.d/radeon_icd.x86_64.json \
  "$BIN" -f true -g "$G/eboot.bin" >/dev/null
# Watchdog in the background, detached from this shell.
nohup bash -c "
  end=\$((SECONDS + $RUNTIME + 10))
  while [ \$SECONDS -lt \$end ]; do
    avail=\$(awk '/MemAvailable/ {print int(\$2/1024)}' /proc/meminfo)
    if [ \"\$avail\" -lt $MIN_MB ]; then
      pkill -9 -f '$BIN'; echo \"\$(date +%T) killed: MemAvailable \$avail MB\" >> /tmp/ngpu-watchdog.log; exit
    fi
    pgrep -f '$BIN' >/dev/null || exit
    sleep 0.5
  done" >/dev/null 2>&1 &
echo started
