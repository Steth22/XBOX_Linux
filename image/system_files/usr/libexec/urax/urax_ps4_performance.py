"""Use the PS4 drivers' standard performance controls, with a reversible profile."""

from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


STATE = Path('/var/lib/urax/maximum-performance.json')
CPU = Path('/sys/devices/system/cpu/cpufreq')
DRM = Path('/sys/class/drm')
PPD = ['net.hadess.PowerProfiles', '/net/hadess/PowerProfiles', 'net.hadess.PowerProfiles', 'ActiveProfile']
PROFILES = ('balanced', 'power-saver', 'performance')
GPU_LEVELS = ('auto', 'low', 'high')


def profile(value=None):
    args = ['get-property', '--system', *PPD] if value is None else ['set-property', '--system', *PPD, 's', value]
    try:
        if value is not None and value not in PROFILES:
            return None
        result = subprocess.run(['busctl', *args], capture_output=True, text=True, timeout=5)
        if result.returncode == 0:
            if value is not None:
                return value
            match = re.fullmatch(r's "(balanced|power-saver|performance)"', result.stdout.strip())
            return match[1] if match else None
    except (OSError, subprocess.SubprocessError):
        pass
    return None


def enabled_governors(path):
    return (path.parent / 'scaling_available_governors').read_text().split()


def controls():
    options = []
    for policy in CPU.glob('policy[0-9]*'):
        if not re.fullmatch(r'policy\d+', policy.name):
            continue
        knob = policy / 'scaling_governor'
        try:
            if 'performance' in enabled_governors(knob):
                options.append(('cpu', knob, 'performance'))
        except OSError:
            continue
    for card in DRM.glob('card[0-9]*'):
        if not re.fullmatch(r'card\d+', card.name):
            continue
        device = card / 'device'
        if (device / 'driver').resolve().name in ('amdgpu', 'radeon'):
            options.append(('gpu', device / 'power_dpm_force_performance_level', 'high'))
    return options


def current_controls():
    for kind, knob, target in controls():
        try:
            value = knob.read_text().strip()
            choices = GPU_LEVELS if kind == 'gpu' else enabled_governors(knob)
            if value in choices:
                yield kind, knob, target, value
        except OSError:
            continue


def state():
    try:
        return json.loads(STATE.read_text())
    except (OSError, ValueError):
        return {}


def save(data):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix='.performance-', dir=STATE.parent)
    tmp = Path(name)
    try:
        with os.fdopen(fd, 'w') as handle:
            json.dump(data, handle)
            os.fchmod(handle.fileno(), 0o644)
            handle.flush()
            os.fsync(handle.fileno())
        tmp.replace(STATE)
    finally:
        tmp.unlink(missing_ok=True)


@contextmanager
def lock():
    import fcntl

    STATE.parent.mkdir(parents=True, exist_ok=True)
    with STATE.with_suffix('.lock').open('a') as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield


def write(knob, value):
    try:
        knob.write_text(value + '\n')
        return knob.read_text().strip() == value
    except OSError:
        return False


def status(current_profile=None):
    targets = list(current_controls())
    return {'enabled': bool(state().get('enabled')),
            'cpu': sum(kind == 'cpu' and value == target for kind, _, target, value in targets),
            'gpu': sum(kind == 'gpu' and value == target for kind, _, target, value in targets),
            'platform': current_profile == 'performance'}


def apply_maximum(before):
    current = profile()
    if current and not before.get('profile'):
        before['profile'] = current
    targets = list(current_controls())
    governors = before.setdefault('controls', {})
    for _, knob, _, value in targets:
        governors.setdefault(str(knob), value)
    before['enabled'] = True
    save(before)
    if current:
        profile('performance')
    for _, knob, target, _ in targets:
        write(knob, target)
    return status(profile())


def select(value):
    with lock():
        before = state()
        if value == 'maximum':
            active = apply_maximum(before)
            if not any(active[key] for key in ('cpu', 'gpu', 'platform')):
                STATE.unlink(missing_ok=True)
                raise ValueError('The PS4 drivers did not expose an adjustable performance mode')
            return active
        if value not in PROFILES:
            raise ValueError('Unknown power profile')
        failure = False
        if before.get('enabled'):
            for kind, knob, target, current in current_controls():
                old = before.get('controls', {}).get(str(knob))
                choices = GPU_LEVELS if kind == 'gpu' else enabled_governors(knob)
                if current == target and old in choices and old != target and not write(knob, old):
                    failure = True
            if failure:
                raise ValueError('Could not restore all driver settings. Try the power profile again.')
            STATE.unlink(missing_ok=True)
        current = profile()
        if current and profile(value) is None:
            if before.get('profile') in PROFILES:
                profile(before['profile'])
            raise ValueError('The system rejected this power profile')
        return status(profile())


def restore():
    with lock():
        before = state()
        if before.get('enabled'):
            apply_maximum(before)


def start_restore():
    if state().get('enabled'):
        subprocess.run(['systemd-run', '--unit=urax-maximum-performance', '--on-active=6s', '--collect',
                        '/usr/libexec/urax/urax-ps4-update', 'power-restore'],
                       capture_output=True, timeout=10)
