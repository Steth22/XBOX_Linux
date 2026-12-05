import re
import subprocess
from pathlib import Path


BRAVE = 'com.brave.Browser'
FIRST_APPS_UNIT = 'urax-first-apps.service'
BRAVE_UNITS = ('urax-brave-install.service', FIRST_APPS_UNIT)
SYSTEM_SLICE = Path('/sys/fs/cgroup/system.slice')


def brave_unit(pid=None):
    if pid is None:
        result = subprocess.run(['pgrep', '-x', 'flatpak'], capture_output=True, text=True, timeout=4)
        return next((unit for item in result.stdout.split() if (unit := brave_unit(item))), None)
    return installer_unit(pid, BRAVE, BRAVE_UNITS)


def installer_unit(pid, app_id, units=(FIRST_APPS_UNIT,)):
    if not str(pid).isdecimal():
        return None
    process = Path('/proc') / str(pid)
    try:
        args = (process / 'cmdline').read_bytes().split(b'\0')
        if b'install' not in args or app_id.encode() not in args:
            return None
        for group in (process / 'cgroup').read_text().splitlines():
            unit = group.rsplit('/', 1)[-1]
            if unit in units and '/system.slice/' in group:
                return unit
    except OSError:
        pass
    return None


def transfer_progress(output):
    # Flatpak reports progress for each operation, including required runtimes.
    pattern = r'\b(?:Installing|Updating|Uninstalling)(?: (\d+)/(\d+))?[^\r\n]*?\s(100|[1-9]?\d)%([^\r\n]*)'
    for match in reversed(list(re.finditer(pattern, output))):
        step, total, percent = (int(match[1] or 1), int(match[2] or 1), int(match[3]))
        if 1 <= step <= total:
            result = {'pct': ((step - 1) * 100 + percent) // total}
            rate = re.search(r'(\d+(?:\.\d+)?)\s*(bytes|[kKMGT]?B)/s(?:\s+(\d+(?::\d{2}){1,2}))?', match[4])
            if rate and percent < 100:
                unit = rate[2].lower() if rate[2] != 'bytes' else 'b'
                result['speed'] = round(float(rate[1]) * 1000 ** ('b', 'kb', 'mb', 'gb', 'tb').index(unit))
                if rate[3] and step == total:
                    eta = 0
                    for field in rate[3].split(':'):
                        eta = eta * 60 + int(field)
                    result['eta'] = eta
            return result
    return {'pct': None}
