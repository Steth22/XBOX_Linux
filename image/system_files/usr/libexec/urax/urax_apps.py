"""urax_apps: which installed apps open a file type, the default one, and launching with one.

Shared by svc/files (Open, Open with) and urax-video. Reads the .desktop entries of the
system, the profile and both Flatpak installations; no KDE dialog is involved, so opening a
file never asks "which app?" when an app for it is installed.
"""
import configparser
import mimetypes
import os
import subprocess
from pathlib import Path

HOME = Path.home()
DIRS = [HOME / '.local/share/applications', HOME / '.local/share/flatpak/exports/share/applications',
        Path('/var/lib/flatpak/exports/share/applications'), Path('/usr/local/share/applications'),
        Path('/usr/share/applications')]
OWN_VIDEO = 'uraxos-video.desktop'
# Preferred players when nothing is chosen yet (first installed one wins).
VIDEO_PREF = ['io.mpv.Mpv.desktop', 'mpv.desktop', 'org.videolan.VLC.desktop', 'vlc.desktop', 'org.kde.haruna.desktop',
              'io.github.celluloid_player.Celluloid.desktop', 'org.gnome.Showtime.desktop', 'org.gnome.Totem.desktop',
              'org.kde.dragonplayer.desktop', 'smplayer.desktop']
EXTRA_TYPES = {'.mkv': 'video/x-matroska', '.webm': 'video/webm', '.flac': 'audio/flac', '.opus': 'audio/ogg',
               '.md': 'text/markdown', '.heic': 'image/heic', '.avif': 'image/avif', '.7z': 'application/x-7z-compressed'}


def mime_of(path) -> str:
    ext = Path(path).suffix.lower()
    if ext in EXTRA_TYPES:
        return EXTRA_TYPES[ext]
    return mimetypes.guess_type(str(path))[0] or 'application/octet-stream'


def _entry(f: Path):
    cp = configparser.RawConfigParser(strict=False, interpolation=None)
    cp.optionxform = str
    try:
        cp.read(f, encoding='utf-8')
        e = cp['Desktop Entry']
    except (configparser.Error, KeyError, OSError, UnicodeDecodeError):
        return None
    if e.get('Type', 'Application') != 'Application' or e.get('NoDisplay', 'false') == 'true' or e.get('Hidden', 'false') == 'true':
        return None
    if not e.get('Exec'):
        return None
    return {'id': f.name, 'file': str(f), 'n': e.get('Name', f.stem), 'icon': e.get('Icon', ''),
            'mime': [m for m in e.get('MimeType', '').split(';') if m]}


def all_apps() -> dict:
    """id -> entry; a profile's own entry hides the system one with the same id."""
    out = {}
    for d in DIRS:
        try:
            files = sorted(d.glob('*.desktop'))
        except OSError:
            continue
        for f in files:
            if f.name not in out:
                e = _entry(f)
                if e:
                    out[f.name] = e
    return out


def apps_for(mime: str, apps=None) -> list:
    apps = apps if apps is not None else all_apps()
    major = mime.split('/')[0] + '/*'
    return [a for a in apps.values() if mime in a['mime'] or major in a['mime']]


def default_for(mime: str):
    try:
        r = subprocess.run(['xdg-mime', 'query', 'default', mime], capture_output=True, text=True, timeout=10)
        return r.stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


def set_default(app_id: str, mimes) -> None:
    subprocess.run(['xdg-mime', 'default', app_id, *mimes], capture_output=True, timeout=10)


def launch(entry: dict, path) -> None:
    """Start the app with the file, detached (gio reads Exec and the field codes)."""
    subprocess.Popen(['gio', 'launch', entry['file'], str(path)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     start_new_session=True)


def video_player(apps=None):
    """A real installed player (not our own launcher), the profile's choice first."""
    apps = apps if apps is not None else all_apps()
    chosen = default_for('video/mp4')
    if chosen and chosen != OWN_VIDEO and chosen in apps:
        return apps[chosen]
    for i in VIDEO_PREF:
        if i in apps:
            return apps[i]
    others = [a for a in apps_for('video/mp4', apps) if a['id'] != OWN_VIDEO]
    return others[0] if others else None
