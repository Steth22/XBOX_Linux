"""Build a UraxOS PS4 incremental update pack locally: previous pack + files changed in git.

usage: mkpack.py <repo> <old-manifest> <old-pack> <base-commit> <out-dir>
Files come from `git show HEAD:<path>` (LF, as in the image). Modes come from the previous
manifest (Windows has no exec bits) or from the git tree for new files.
"""
import gzip, hashlib, json, re, subprocess, sys
from pathlib import Path, PurePosixPath

repo, old_manifest, old_pack, base, out = sys.argv[1:6]
out = Path(out); out.mkdir(parents=True, exist_ok=True)
PREFIXES = ('usr/libexec/urax/', 'usr/share/uraxos/ui/', 'usr/share/icons/Urax/', 'usr/share/uraxos/apps/')
FILES = ('usr/bin/urax-shell', 'usr/share/uraxos/apps.list', 'usr/lib/systemd/system/urax-first-apps.service', 'usr/share/uraxos/image.env', 'etc/polkit-1/rules.d/49-uraxos-ps4-wifi.rules')
UI = {'os/shell/' + n: 'usr/share/uraxos/ui/' + n for n in (
    'bridge.js host.js host-pc.js host-greeter.js host-common.js host-i18n.js host-desk.js host-deskicons.js '
    'host-win.js host-files.js host-taskmgr.js host-store.js host-apps.js').split()}
UI['design/console-mockup-v5-latest.html'] = 'usr/share/uraxos/ui/index.html'
UI['image/ps4/49-uraxos-ps4-wifi.rules'] = 'etc/polkit-1/rules.d/49-uraxos-ps4-wifi.rules'


def managed(path):
    rel = PurePosixPath(path)
    return (re.fullmatch(r'[A-Za-z0-9_./+-]+', path) and not rel.is_absolute() and '..' not in rel.parts
            and (path in FILES or path.startswith(PREFIXES)) and '__pycache__' not in rel.parts)


def git(*args):
    return subprocess.run(['git', '-C', repo, *args], capture_output=True, check=True).stdout


old = json.loads(Path(old_manifest).read_text())
blob = Path(old_pack).read_bytes()
files = {}
for r in old['files']:
    raw = gzip.decompress(blob[r['offset']:r['offset'] + r['compressed']])
    assert hashlib.sha256(raw).hexdigest() == r['sha256'], r['path']
    files[r['path']] = (r['mode'], raw)

head = git('rev-parse', 'HEAD').decode().strip()
changed = []
for line in git('diff', '--name-status', '--no-renames', base, 'HEAD').decode().splitlines():
    status, src = line.split('\t', 1)
    dest = UI.get(src) or (src[len('image/system_files/'):] if src.startswith('image/system_files/') else None)
    if not dest or not managed(dest):
        continue
    if status == 'D':
        print('note: deleted upstream, the PS4 keeps it:', dest)
        continue
    raw = git('show', f'HEAD:{src}')
    tree_mode = git('ls-tree', 'HEAD', '--', src).decode().split()[0]
    mode = files[dest][0] if dest in files else (0o755 if tree_mode == '100755' else 0o644)
    if dest not in files or files[dest][1] != raw:
        changed.append(dest)
    files[dest] = (mode, raw)

records = []
with (out / f'uraxos-ps4-update-{head}.pack').open('wb') as pack:
    for path in sorted(files):
        mode, raw = files[path]
        payload = gzip.compress(raw, compresslevel=6, mtime=0)
        records.append({'path': path, 'mode': mode, 'size': len(raw), 'offset': pack.tell(),
                        'compressed': len(payload), 'sha256': hashlib.sha256(raw).hexdigest()})
        pack.write(payload)
    size = pack.tell()
(out / 'uraxos-ps4-update.json').write_text(json.dumps({'format': 1, 'version': head, 'files': records,
                                                       'pack_size': size}, separators=(',', ':')) + '\n')
print('version', head, 'files', len(records), 'pack', size)
print('changed:', *changed, sep='\n  ')
