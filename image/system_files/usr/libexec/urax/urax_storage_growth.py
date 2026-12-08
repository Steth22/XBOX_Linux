"""Request and finish growth of an existing UraxOS internal PS4 disk."""

import contextlib
import json
import os
from pathlib import Path
import secrets
import shutil
import stat
import subprocess
import tempfile


GIB = 1024 ** 3
DIRECTORY = Path('/var/lib/urax/storage-growth')
DEVICE = Path('/dev/mapper/distimg')


def read_json(path):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return {}


def atomic_write(path, contents):
    DIRECTORY.mkdir(mode=0o755, parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix='.storage-', dir=DIRECTORY)
    pending = Path(name)
    try:
        with os.fdopen(fd, 'w') as out:
            out.write(contents)
            os.fchmod(out.fileno(), 0o644)
            out.flush()
            os.fsync(out.fileno())
        pending.replace(path)
        directory_fd = os.open(DIRECTORY, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory_fd)
        finally:
            os.close(directory_fd)
    finally:
        pending.unlink(missing_ok=True)


@contextlib.contextmanager
def lock():
    import fcntl

    DIRECTORY.mkdir(mode=0o755, parents=True, exist_ok=True)
    with (DIRECTORY / 'lock').open('a') as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield


def disk_capacity():
    try:
        device = DEVICE.stat()
        if not stat.S_ISBLK(device.st_mode) or any(path.stat().st_dev != device.st_rdev for path in (Path('/'), Path('/var'))):
            return None
        fs = subprocess.check_output(['findmnt', '-n', '-o', 'FSTYPE', '--target', '/'], text=True, timeout=4)
        if fs.strip() != 'ext4':
            return None
        dev = f'{os.major(device.st_rdev)}:{os.minor(device.st_rdev)}'
        return 512 * int((Path('/sys/dev/block') / dev / 'size').read_text())
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def loader_limits():
    try:
        version, boot, gib = (DIRECTORY / 'loader').read_text().split()
        if version == '1' and boot == Path('/proc/sys/kernel/random/boot_id').read_text().strip():
            return max(0, int(gib))
    except (OSError, ValueError):
        pass
    return None


def status():
    capacity = disk_capacity()
    limit = loader_limits() if capacity is not None else None
    job = read_json(DIRECTORY / 'status.json')
    return {'internal': capacity is not None, 'supported': limit is not None, 'maxGB': limit,
            'capacity': capacity, 'job': job, 'ready': ready_to_finish(job, capacity)}


def ready_to_finish(job, capacity):
    if job.get('state') not in ('queued', 'finishing'):
        return False
    return (capacity is not None and capacity == job.get('target')
            or (DIRECTORY / 'loader-result').exists() or not (DIRECTORY / 'request').exists())


def queue_growth(gib, uid):
    if type(gib) is not int or gib < 1:
        raise ValueError('Enter a positive whole number of gigabytes')
    with lock():
        current = status()
        if not current['supported']:
            raise ValueError('This PS4 must start with the storage-enabled Multiboot first')
        if not shutil.which('resize2fs'):
            raise ValueError('The ext4 resize tool is unavailable')
        if gib > current['maxGB']:
            raise ValueError(f"At most {current['maxGB']} GB can be added with the available space")
        if current['job'].get('state') in ('queued', 'finishing'):
            raise ValueError('An expansion is already queued. Restart from PS4 Multiboot to continue.')
        (DIRECTORY / 'request').unlink(missing_ok=True)
        (DIRECTORY / 'loader-result').unlink(missing_ok=True)
        base = current['capacity']
        target = base + gib * GIB
        token = secrets.token_hex(16)
        job = {'id': token, 'gb': gib, 'uid': uid, 'base': base, 'target': target, 'state': 'queued',
               'filesystem': shutil.disk_usage('/var').total}
        atomic_write(DIRECTORY / 'status.json', json.dumps(job))
        try:
            atomic_write(DIRECTORY / 'request', f'1 {token} {base} {target}\n')
        except OSError:
            (DIRECTORY / 'request').unlink(missing_ok=True)
            finish(job, 'failed', 'Could not save the expansion request')
            raise
    return job


def finish(job, state, message=None):
    if message:
        job['message'] = message
    else:
        job.pop('message', None)
    job['state'] = state
    atomic_write(DIRECTORY / 'status.json', json.dumps(job))
    (DIRECTORY / 'request').unlink(missing_ok=True)
    (DIRECTORY / 'loader-result').unlink(missing_ok=True)


def finish_growth():
    with lock():
        job = read_json(DIRECTORY / 'status.json')
        if job.get('state') not in ('queued', 'finishing'):
            return
        result = DIRECTORY / 'loader-result'
        if result.exists():
            token, _, code = result.read_text().strip().partition(' ')
            if token == job['id'] and code != 'ready':
                message = {'space': 'There is not enough free space on the PS4 drive.',
                           'write': 'The PS4 drive could not finish allocating space.'}.get(code, 'The PS4 loader could not expand the disk.')
                finish(job, 'failed', message)
                return
            # The loader journal may have been edited to a smaller target (e.g. 100 GB -> 10 GB);
            # accept whatever whole-GB size the loader actually finished.
            capacity = disk_capacity()
            if token == job['id'] and code == 'ready' and capacity and job['base'] < capacity < job['target'] \
                    and (capacity - job['base']) % GIB == 0:
                job['target'], job['gb'] = capacity, (capacity - job['base']) // GIB
        if disk_capacity() != job['target']:
            if not (DIRECTORY / 'request').exists():
                finish(job, 'failed', 'The expansion request was interrupted before it was saved.')
            return
        job['state'] = 'finishing'
        atomic_write(DIRECTORY / 'status.json', json.dumps(job))
        try:
            subprocess.run(['resize2fs', str(DEVICE)], capture_output=True, text=True, check=True, timeout=600)
            if shutil.disk_usage('/var').total <= job['filesystem']:
                raise OSError('Available filesystem size did not increase')
        except (OSError, subprocess.SubprocessError):
            # Keep the larger backing disk and resume the ext4 step on the next boot.
            job['message'] = 'The new space is reserved. Restart UraxOS to retry the filesystem step.'
            atomic_write(DIRECTORY / 'status.json', json.dumps(job))
            return
        os.sync()
        finish(job, 'done')


def start_finisher():
    job = read_json(DIRECTORY / 'status.json')
    if not ready_to_finish(job, disk_capacity()):
        return False
    unit = 'urax-storage-growth.service'
    result = subprocess.run(['systemd-run', '--unit=' + unit, '--collect', '--no-block',
                             '/usr/libexec/urax/urax-ps4-update', 'storage-finish'],
                            capture_output=True, text=True, timeout=12)
    if result.returncode and subprocess.run(['systemctl', 'is-active', '--quiet', unit], timeout=12).returncode:
        current = read_json(DIRECTORY / 'status.json')
        if current.get('state') not in ('done', 'failed'):
            raise OSError(result.stderr.strip() or 'Could not start filesystem expansion')
    return True
