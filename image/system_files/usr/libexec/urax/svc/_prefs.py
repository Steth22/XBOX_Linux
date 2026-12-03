"""Shared, crash-safe writing of the profile's prefs file (~/.config/uraxos/prefs.json).

Several services keep their settings in the same file. A plain write_text() empties the file
for a moment: another service reading it then sees nothing and writes back only its own key,
and a power cut at that moment leaves the file empty. Every setting was lost either way.
save() writes a temporary file, flushes it to disk and swaps it in with one rename, under a
lock, so the file is always either the old or the new complete version.
"""
import fcntl
import json
import os
import tempfile
from pathlib import Path


def save(path, data) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path.with_name(path.name + '.lock'), 'w') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        fd, tmp = tempfile.mkstemp(prefix='.' + path.name + '.', dir=path.parent)
        try:
            with os.fdopen(fd, 'w') as f:
                json.dump(data, f)
                f.flush()
                os.fsync(f.fileno())
            os.chmod(tmp, 0o600)  # holds stream and API keys
            os.replace(tmp, path)
        except BaseException:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise
