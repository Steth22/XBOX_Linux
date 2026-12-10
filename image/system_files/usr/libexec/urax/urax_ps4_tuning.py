"""Boot-time memory and disk tuning for UraxOS on the PS4 (run as root before greetd).

The PS4 shares 8 GB between the CPU and the GPU and boots from a slow drive. Without swap,
a game plus a browser runs out of memory and the system freezes, and large write bursts
(game worlds being saved) stall every app that touches the disk. This module:
  * adds compressed swap in RAM (zram), or a swap file when the kernel has no zram,
  * keeps the disk write-back queue small so saves trickle out instead of stalling games,
  * prefers dropping file cache over pushing the desktop out of memory.
Every step is best effort: a failure leaves the system as it was.
"""

from pathlib import Path
import os
import subprocess

SYSCTL = Path('/etc/sysctl.d/80-uraxos-ps4-memory.conf')
SYSCTL_TEXT = '''# UraxOS PS4: smooth multitasking on 8 GB shared memory and a slow drive.
vm.swappiness = 100
vm.vfs_cache_pressure = 50
vm.dirty_background_bytes = 16777216
vm.dirty_bytes = 67108864
vm.page-cluster = 0
vm.watermark_scale_factor = 125
'''
SWAPFILE = Path('/var/swap/urax.swap')
SWAPFILE_MB = 2048


def run(*args, timeout=20):
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout)


def write_if_changed(path, text):
    try:
        if path.read_text() == text:
            return
    except OSError:
        pass
    path.parent.mkdir(parents=True, exist_ok=True)
    pending = path.with_name(f'.{path.name}.new')
    pending.write_text(text)
    pending.chmod(0o644)
    pending.replace(path)


def swap_active():
    try:
        return len(Path('/proc/swaps').read_text().splitlines()) > 1
    except OSError:
        return False


def memory_mb():
    for line in Path('/proc/meminfo').read_text().splitlines():
        if line.startswith('MemTotal:'):
            return int(line.split()[1]) // 1024
    return 4096


def zram_swap():
    if run('modprobe', 'zram').returncode != 0 and not Path('/sys/class/zram-control').exists():
        return False
    size = max(1024, memory_mb() // 2)
    for algorithm in ('zstd', 'lz4', 'lzo-rle'):
        result = run('zramctl', '--find', '--size', f'{size}M', '--algorithm', algorithm)
        device = result.stdout.strip()
        if result.returncode == 0 and device.startswith('/dev/zram'):
            if run('mkswap', device).returncode == 0 and run('swapon', '-p', '100', device).returncode == 0:
                return True
            run('zramctl', '--reset', device)
            return False
    return False


def file_swap():
    if not SWAPFILE.exists():
        SWAPFILE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        pending = SWAPFILE.with_suffix('.new')
        pending.unlink(missing_ok=True)
        # dd writes real blocks: swap files on some file systems reject fallocate holes.
        if run('dd', 'if=/dev/zero', f'of={pending}', 'bs=1M', f'count={SWAPFILE_MB}',
               timeout=600).returncode != 0:
            pending.unlink(missing_ok=True)
            return False
        os.chmod(pending, 0o600)
        if run('mkswap', str(pending)).returncode != 0:
            pending.unlink(missing_ok=True)
            return False
        pending.replace(SWAPFILE)
    return run('swapon', '-p', '10', str(SWAPFILE)).returncode == 0


def quiet_gpu_debug():
    # The PS4 boot arguments turn on DRM debugging (drm.debug=0x4): the kernel then logs two
    # lines for every frame shown, ~120 lines a second into the journal, which costs CPU and
    # disk time all the time. Turn it off for this boot (the boot arguments live on the PS4 side).
    knob = Path('/sys/module/drm/parameters/debug')
    try:
        if knob.read_text().strip() not in ('0', ''):
            knob.write_text('0')
    except OSError:
        pass


CARDWIRED = Path('/etc/systemd/system/cardwired.service.d/90-urax-give-up.conf')
CARDWIRED_TEXT = '[Unit]\nStartLimitIntervalSec=10min\nStartLimitBurst=3\n'


def tame_cardwired():
    # Bazzite's cardwired (GPU switching for hybrid laptops) needs BPF LSM, which the PS4 kernel
    # lacks: it failed every 5 s all day (RestartSec=5s never trips the default 10 s start limit)
    # and set up Vulkan each time, CPU the Jaguar needs for games. Give up after 3 tries.
    try:
        if CARDWIRED.read_text() == CARDWIRED_TEXT:
            return
    except OSError:
        pass
    write_if_changed(CARDWIRED, CARDWIRED_TEXT)
    run('systemctl', 'daemon-reload', timeout=60)


def live():
    """Steps that also take effect at once when an update brings them (not only at boot)."""
    quiet_gpu_debug()
    tame_cardwired()


def apply():
    live()
    # Signing out waited up to 90 s for any app that hangs while closing: cap it so the
    # sign-in screen comes back quickly (read by systemd at the next start).
    for manager in ('system', 'user'):
        write_if_changed(Path(f'/etc/systemd/{manager}.conf.d/80-uraxos-ps4-stop.conf'),
                         '[Manager]\nDefaultTimeoutStopSec=10s\n')
    write_if_changed(SYSCTL, SYSCTL_TEXT)
    run('sysctl', '-q', '-p', str(SYSCTL))
    # The shell starts small Python helpers every few seconds. Profiles cannot write next to
    # them, so without ready bytecode every start compiles the shared modules again. Updates
    # replace sources in place: refresh the bytecode once per boot (only changed files).
    run('/usr/bin/python3', '-m', 'compileall', '-q', '-j', '0', '/usr/libexec/urax', timeout=120)
    if not swap_active() and not zram_swap():
        # The first swap file takes a while on the PS4 drive: never hold up the sign-in screen.
        # A transient unit outlives this one-shot boot step (its leftover processes are stopped).
        run('systemd-run', '--no-block', '--collect', '--unit=urax-ps4-swapfile', '/usr/bin/python3', '-c',
            'import sys; sys.path.insert(0, "/usr/libexec/urax"); import urax_ps4_tuning; '
            'urax_ps4_tuning.file_swap()')
