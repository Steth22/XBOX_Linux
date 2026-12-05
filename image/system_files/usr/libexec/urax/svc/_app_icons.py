"""Resolve installed app artwork from desktop entries and exported icon themes."""

import os
import re
from pathlib import Path


ICON_NAME = re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.+-]{0,159}')
EXTENSIONS = ('.png', '.svg')


def data_roots():
    user = Path(os.environ.get('XDG_DATA_HOME') or Path.home() / '.local/share')
    return (user, user / 'flatpak/exports/share', Path('/var/lib/flatpak/exports/share'),
            Path('/usr/local/share'), Path('/usr/share'))


def desktop_icon(path):
    try:
        lines = path.read_text(encoding='utf-8', errors='replace').splitlines()
    except OSError:
        return None
    in_entry = False
    for line in lines:
        line = line.strip()
        if line.startswith('['):
            if in_entry:
                break
            in_entry = line == '[Desktop Entry]'
        elif in_entry and line.startswith('Icon='):
            return line[5:].strip()
    return None


def icon_directories(root):
    theme = root / 'icons/hicolor'
    def size(path):
        match = re.fullmatch(r'(\d+)x\d+(?:@(\d+))?', path.name)
        return int(match[1]) * int(match[2] or 1) if match else 0
    sizes = sorted(theme.glob('*x*'), key=size, reverse=True)
    return [theme / 'scalable/apps', *(p / 'apps' for p in sizes if size(p)), root / 'pixmaps']


def matching_icon(name, directories):
    for directory in directories:
        for suffix in ('',) if Path(name).suffix in EXTENSIONS else EXTENSIONS:
            candidate = directory / (name + suffix)
            if candidate.is_file():
                return candidate
    return None


def installed_icons(ids, roots=None):
    roots = roots if roots is not None else data_roots()
    directories = {root: icon_directories(root) for root in roots}
    result = {}
    for app in ids:
        if not isinstance(app, str) or not ICON_NAME.fullmatch(app) or app in result:
            continue
        entry_root = next((root for root in roots if (root / 'applications' / (app + '.desktop')).is_file()), None)
        name = desktop_icon(entry_root / 'applications' / (app + '.desktop')) if entry_root else None
        icon = None
        if name and Path(name).is_absolute():
            path = Path(name)
            if path.suffix.lower() in EXTENSIONS and path.is_file():
                icon = path
        search = ([entry_root] if entry_root else []) + [root for root in roots if root != entry_root]
        ordered = [directory for root in search for directory in directories[root]]
        if icon is None and name and ICON_NAME.fullmatch(name):
            icon = matching_icon(name, ordered)
        if icon is None:
            icon = matching_icon(app, ordered)
        if icon is not None:
            result[app] = icon
    return result
