#!/usr/bin/python3
"""Make deterministic gzip members and a range index for the managed PS4 files."""
import gzip
import hashlib
import json
from pathlib import Path
import runpy
import sys


source, output = map(Path, sys.argv[1:3])
version = sys.argv[3]
updater = runpy.run_path(str(source / 'usr/libexec/urax/urax-ps4-update'))
paths = {source / name for name in updater['FILES']}
for name in updater['PREFIXES']:
    paths.update((source / name).rglob('*'))
records = []
output.mkdir(parents=True, exist_ok=True)
with (output / f'uraxos-ps4-update-{version}.pack').open('wb') as pack:
    for path in sorted(paths):
        name = path.relative_to(source).as_posix()
        # Bytecode is rebuilt on the PS4 at boot; shipping it would resend it with every update.
        if path.is_symlink() or not path.is_file() or '__pycache__' in path.parts or not updater['managed'](name):
            continue
        raw = path.read_bytes()
        if len(raw) > updater['LIMIT']:
            raise ValueError(f'A managed file is too big for an incremental update: {name}')
        payload = gzip.compress(raw, compresslevel=6, mtime=0)
        records.append({'path': name, 'mode': 0o755 if path.stat().st_mode & 0o111 else 0o644,
                        'size': len(raw), 'offset': pack.tell(), 'compressed': len(payload),
                        'sha256': hashlib.sha256(raw).hexdigest()})
        pack.write(payload)
    size = pack.tell()
(output / updater['MANIFEST']).write_text(json.dumps({'format': 1, 'version': version, 'files': records,
                                                     'pack_size': size}, separators=(',', ':')) + '\n')
