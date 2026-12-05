"""Select playback devices and move the current session's audio streams."""

import json
import re
import subprocess
import time


def pactl(*args):
    try:
        return subprocess.run(['pactl', *args], capture_output=True, text=True, timeout=2, check=True).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return None


def audio_objects(kind):
    output = pactl('--format=json', 'list', kind)
    try:
        records = json.loads(output or '[]')
        return records if isinstance(records, list) else []
    except ValueError:
        return []


def set_output(sink):
    if pactl('set-default-sink', sink['name']) is None:
        raise OSError('Could not select this audio output')
    for stream in audio_objects('sink-inputs'):
        props = stream.get('properties', {})
        if (stream.get('sink') != sink['index'] and props.get('media.role') != 'filter'
                and props.get('node.virtual') not in ('true', True)):
            # An app can finish playback while the stream list is being processed.
            pactl('move-sink-input', str(stream['index']), sink['name'])


def set_output_node(description):
    match = re.search(r'^\s*\*?\s*node\.name = "([^"\n]+)"', description, re.M)
    sink = next((s for s in audio_objects('sinks') if match and s.get('name') == match[1]), None)
    if sink is None:
        raise OSError('This audio output is no longer available')
    set_output(sink)


def bluetooth_output(mac):
    address = mac.replace(':', '_')
    card_name = 'bluez_card.' + address
    sink_prefix = 'bluez_output.' + address + '.'
    deadline = time.monotonic() + 5
    profile_requested = False
    while True:
        card = next((c for c in audio_objects('cards') if c.get('name') == card_name), {})
        profile = card.get('active_profile') or ''
        if card and not profile_requested and not profile.startswith(('a2dp-sink', 'bap-sink')):
            stereo = [(name, info) for name, info in card.get('profiles', {}).items()
                      if name.startswith('a2dp-sink') and info.get('available') and info.get('sinks', 0) > 0]
            if stereo:
                best, _ = max(stereo, key=lambda pair: pair[1].get('priority', 0))
                profile_requested = pactl('set-card-profile', card_name, best) is not None
                if profile_requested:
                    time.sleep(0.2)
                    continue
        sink = next((s for s in audio_objects('sinks') if s.get('name', '').startswith(sink_prefix)), None)
        if sink and (not profile_requested or profile.startswith('a2dp-sink')):
            set_output(sink)
            return
        if time.monotonic() >= deadline:
            raise OSError('The headset is connected, but Bluetooth audio is unavailable. Reconnect it and try again.')
        time.sleep(0.25)
