"""Build the storage-enabled initramfs from the supported PS4 boot-kit revision."""

import gzip
import hashlib
from pathlib import Path
import sys


ACTIVE_INIT = 'bd8842a43e57059fe299908f9aad63176d8eb206041aa0a65cb1f7172970ae83'


def aligned(offset):
    return (offset + 3) & ~3


def records(data):
    offset = 0
    while offset < len(data):
        if data[offset] == 0:
            offset += 4
            continue
        if data[offset:offset + 6] != b'070701':
            raise ValueError('Unsupported initramfs archive format')
        fields = [int(data[at:at + 8], 16) for at in range(offset + 6, offset + 110, 8)]
        namesize, size = fields[11], fields[6]
        names = offset + 110
        body = aligned(names + namesize)
        end = aligned(body + size)
        if not namesize or end > len(data) or data[names + namesize - 1] != 0:
            raise ValueError('Truncated initramfs member')
        yield data[names:names + namesize - 1], fields, data[body:body + size], offset, end
        offset = end


def member(name, fields, contents):
    updated = fields.copy()
    updated[6] = len(contents)
    updated[11] = len(name) + 1
    header = b'070701' + b''.join(f'{field:08x}'.encode() for field in updated)
    data = header + name + b'\0'
    return data + bytes(aligned(len(data)) - len(data)) + contents + bytes(aligned(len(contents)) - len(contents))


def replace_once(text, before, after):
    if text.count(before) != 1:
        raise ValueError('The supported loader insertion point was not found')
    return text.replace(before, after, 1)


def patch_init(contents):
    if hashlib.sha256(contents).hexdigest() != ACTIVE_INIT:
        raise ValueError('The active legacy init does not match the verified boot kit')
    code = contents.decode('utf-8')
    code = replace_once(code, '# --- PS4 internal drive', '. /bin/urax-storage-grow\n\n# --- PS4 internal drive')
    code = replace_once(code, '    for m in disttar distimg; do',
                        '    umount /run/urax-growth-probe 2>/dev/null || true\n'
                        '    for m in disttar distimg urax-growth-probe; do')
    code = replace_once(code, '    if ! blockmap "/ps4hdd/$HDD_IMG"',
                        '    urax_growth_prepare || { ui_error "Could not safely expand the UraxOS disk"; return 1; }\n'
                        '    if ! blockmap "/ps4hdd/$HDD_IMG"')
    code = replace_once(code, '    msg "hdd: booting $DNAME from the PS4 internal drive"',
                        '    urax_growth_publish || msg "hdd: could not save UraxOS storage status"\n'
                        '    msg "hdd: booting $DNAME from the PS4 internal drive"')
    code = replace_once(code, '    gunzip -c "$splash_img" | tail -c +9 > /dev/fb0 2>/dev/null\nelse',
                        '    gunzip -c "$splash_img" | tail -c +9 > /dev/fb0 2>/dev/null\n'
                        'elif urax_launch_splash; then\n    : # Leave the framebuffer in graphics mode for UraxOS.\nelse')
    return code.encode('utf-8')


def build(source, destination):
    data = gzip.decompress(source.read_bytes())
    entries = list(records(data))
    index = max(i for i, entry in enumerate(entries) if entry[0].lstrip(b'./') == b'init')
    name, fields, contents, offset, end = entries[index]
    if entries[index + 1][0] != b'TRAILER!!!' or any(entry[0] == b'bin/urax-storage-grow' for entry in entries):
        raise ValueError('Unexpected active initramfs archive layout')
    hook = Path(__file__).with_name('storage-grow-init.sh').read_bytes().replace(b'\r\n', b'\n')
    hook_fields = [0x55475258, 0o100644, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]
    patched = data[:offset] + member(name, fields, patch_init(contents)) + member(b'bin/urax-storage-grow', hook_fields, hook) + data[end:]
    after = list(records(patched))
    assert after[index][2] == patch_init(contents) and after[index + 1][2] == hook
    assert [(e[0], e[1], e[2]) for e in entries[:index] + entries[index + 1:]] == [
        (e[0], e[1], e[2]) for e in after[:index] + after[index + 2:]]
    destination.write_bytes(gzip.compress(patched, compresslevel=6, mtime=0))


if __name__ == '__main__':
    build(*map(Path, sys.argv[1:]))
