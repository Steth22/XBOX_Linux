import re
import subprocess
from pathlib import Path


BRAVE = 'com.brave.Browser'
BRAVE_UNITS = ('urax-brave-install.service', 'urax-first-apps.service')
SYSTEM_SLICE = Path('/sys/fs/cgroup/system.slice')


def brave_unit(pid=None):
    if pid is None:
        result = subprocess.run(['pgrep', '-x', 'flatpak'], capture_output=True, text=True, timeout=4)
        return next((unit for item in result.stdout.split() if (unit := brave_unit(item))), None)
    if not str(pid).isdecimal():
        return None
    process = Path('/proc') / str(pid)
    try:
        args = (process / 'cmdline').read_bytes().split(b'\0')
        if b'install' not in args or BRAVE.encode() not in args:
            return None
        for group in (process / 'cgroup').read_text().splitlines():
            unit = group.rsplit('/', 1)[-1]
            if unit in BRAVE_UNITS and '/system.slice/' in group:
                return unit
    except OSError:
        pass
    return None


def percentage(output):
    # Flatpak reports progress for each operation, including required runtimes.
    pattern = r'\b(?:Installing|Updating|Uninstalling)(?: (\d+)/(\d+))?[^\r\n]*?\s(100|[1-9]?\d)%'
    for match in reversed(list(re.finditer(pattern, output))):
        step, total, percent = (int(match[1] or 1), int(match[2] or 1), int(match[3]))
        if 1 <= step <= total:
            return ((step - 1) * 100 + percent) // total
    return None
