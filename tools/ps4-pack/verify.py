import gzip, hashlib, json, runpy, sys
from pathlib import Path
upd, man, pack = sys.argv[1:4]
g = runpy.run_path(upd, run_name='x')
data = Path(man).read_bytes(); blob = Path(pack).read_bytes()
g['fetch'].__globals__['fetch'] = lambda name, limit, *a, **k: data
d = g['manifest']()
assert d['pack_size'] == len(blob)
for r in d['files']:
    raw = gzip.decompress(blob[r['offset']:r['offset']+r['compressed']])
    assert len(raw) == r['size'] and hashlib.sha256(raw).hexdigest() == r['sha256'], r['path']
    assert b'\r\n' not in raw[:200] or r['path'].endswith(('.png','urax-shell')), ('CRLF', r['path'])
print('valid', d['version'], len(d['files']))
print({r['path']: oct(r['mode']) for r in d['files'] if 'tuning' in r['path'] or 'plasma-session' in r['path'] or r['path'].endswith('/settings')})
