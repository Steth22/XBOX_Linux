"""Profile-owned LAN listeners. Local notifications authorize individual connections."""

import html
import ipaddress
import json
import os
import secrets
import shutil
import socket
import socketserver
import stat
import subprocess
import threading
import time
from dataclasses import dataclass
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler
from pathlib import Path


PORTS = {'ftp': (2121, 2122), 'logs': (8766,)}
SHARE = Path.home() / 'UraxOS Share'
PRIVATE = tuple(map(ipaddress.ip_network, ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16')))


@dataclass(frozen=True)
class Lan:
    address: str
    network: ipaddress.IPv4Network
    device: str


VIRTUAL = ('lo', 'docker', 'podman', 'virbr', 'veth', 'br-', 'tun', 'tap', 'wg', 'tailscale', 'zt', 'vnet', 'cni')


def lan_address():
    """The local network address other machines reach this one on (private IPv4 only).

    The interface that carries the default route wins. The PS4's network drivers do not
    always look like ordinary PCI Ethernet, so only virtual/container interfaces are skipped.
    """
    links = json.loads(subprocess.check_output(['ip', '-j', '-4', 'address', 'show', 'up'], timeout=4))
    routes = json.loads(subprocess.check_output(['ip', '-j', '-4', 'route', 'show', 'default'], timeout=4))
    priority = [route.get('dev') for route in sorted(routes, key=lambda route: route.get('metric', 0))]
    links.sort(key=lambda link: priority.index(link['ifname']) if link['ifname'] in priority else len(priority))
    for link in links:
        name = link.get('ifname', '')
        if name.startswith(VIRTUAL) or 'LOOPBACK' in link.get('flags', []):
            continue
        if name not in priority and 'LOWER_UP' not in link.get('flags', []):
            continue
        for addr in link.get('addr_info', []):
            interface = ipaddress.IPv4Interface(f"{addr['local']}/{addr['prefixlen']}")
            if any(interface.network.subnet_of(private) for private in PRIVATE):
                return Lan(str(interface.ip), interface.network, name)
    raise ValueError('Connect UraxOS to a local IPv4 network first')


def firewall_access(feature, enabled):
    lan = lan_address()
    command = ['firewall-cmd']
    zone = subprocess.run(command + ['--get-zone-of-interface', lan.device],
                          capture_output=True, text=True, timeout=5)
    if zone.returncode == 0 and zone.stdout.strip() not in ('', 'no zone'):
        command += ['--zone', zone.stdout.strip()]
    changed = []
    try:
        for port in PORTS[feature]:
            rule = (f'rule family="ipv4" source address="{lan.network}" '
                    f'destination address="{lan.address}" port port="{port}" protocol="tcp" accept')
            flag = '--add-rich-rule' if enabled else '--remove-rich-rule'
            reply = subprocess.run(command + [flag, rule], capture_output=True, text=True, timeout=8)
            if reply.returncode not in (0, 11, 12):
                raise ValueError(reply.stderr.strip() or 'Could not change the local firewall')
            if reply.returncode == 0:
                changed.append(rule)
    except (OSError, ValueError, subprocess.SubprocessError):
        if enabled:
            for rule in changed:
                subprocess.run(command + ['--remove-rich-rule', rule], capture_output=True, timeout=8)
        raise


class Approval:
    def __init__(self, server, peer):
        self.server = server
        self.peer = peer
        self.state = None
        self.last_seen = time.monotonic()
        self.ready = threading.Event()
        self.lock = threading.Lock()
        name = 'FTP' if server.feature == 'ftp' else 'Log live'
        self.notice = server.notify(f'{name} access request', f'{peer} wants to connect. Accept only if you started this request.', self.decide)
        timer = threading.Timer(60, self.expire)
        timer.daemon = True
        timer.start()

    def decide(self, accepted):
        with self.lock:
            if self.state is None:
                self.state = bool(accepted) and self.server.enabled
                self.ready.set()

    def expire(self):
        if self.state is None:
            self.close()

    def close(self):
        self.decide(False)
        self.server.dismiss(self.notice)


class Listener(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, lan, feature, notify, dismiss):
        self.lan = lan
        self.feature = feature
        self.notify = notify
        self.dismiss = dismiss
        self.enabled = True
        self.lock = threading.Lock()
        self.connections = set()
        self.data_connections = set()
        self.sessions = {}
        self.last_notice = {}
        self.max_clients = 1 if feature == 'ftp' else 8
        super().__init__((lan.address, PORTS[feature][0]), FTP if feature == 'ftp' else Logs)

    def verify_request(self, request, address):
        return self.enabled and ipaddress.ip_address(address[0]) in self.lan.network

    def process_request(self, request, client_address):
        with self.lock:
            if len(self.connections) >= self.max_clients:
                self.shutdown_request(request)
                return
            self.connections.add(request)
        super().process_request(request, client_address)

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            with self.lock:
                self.connections.discard(request)

    def stop(self):
        self.enabled = False
        with self.lock:
            sessions = list(self.sessions.values())
            connections = list(self.connections | self.data_connections)
            self.sessions.clear()
        for approval in sessions:
            approval.close()
        for connection in connections:
            try:
                connection.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            connection.close()
        self.shutdown()
        self.server_close()

    def new_request(self, peer):
        now = time.monotonic()
        self.last_notice = {ip: last for ip, last in self.last_notice.items() if now - last < 20}
        if peer in self.last_notice or len(self.last_notice) >= 4 or not self.enabled:
            return None
        self.last_notice[peer] = now
        return Approval(self, peer)

    def track_data(self, connection, add):
        with self.lock:
            if add and not self.enabled:
                connection.close()
                raise OSError('FTP was turned off')
            if add:
                self.data_connections.add(connection)
            else:
                self.data_connections.discard(connection)


class FTP(socketserver.StreamRequestHandler):
    """Passive FTP for the flat, private profile share. One control session at a time."""

    def reply(self, code, message):
        self.wfile.write(f'{code} {message}\r\n'.encode())

    def handle(self):
        self.connection.settimeout(90)
        self.data = None
        self.approval = None
        self.signed_in = False
        self.username = False
        try:
            self.reply(220, 'UraxOS share. Approve the request on your console.')
            while self.server.enabled:
                line = self.rfile.readline(4097)
                if not line or len(line) > 4096:
                    break
                command, _, arg = line.decode('utf-8', 'replace').rstrip('\r\n').partition(' ')
                if command.upper() == 'QUIT':
                    self.reply(221, 'Goodbye')
                    break
                self.command(command.upper(), arg)
        except OSError:
            pass
        finally:
            if self.data:
                self.server.track_data(self.data, False)
                self.data.close()
            if self.approval:
                self.approval.close()

    def command(self, command, arg):
        if command == 'SYST':
            self.reply(215, 'UNIX Type: L8')
        elif command == 'FEAT':
            self.wfile.write(b'211-Features\r\n EPSV\r\n UTF8\r\n SIZE\r\n211 End\r\n')
        elif command == 'USER' and self.approval is None:
            self.username = True
            self.reply(331, 'Send PASS, then approve on the console')
        elif command == 'PASS' and self.username and self.approval is None:
            with self.server.lock:
                self.approval = self.server.new_request(self.client_address[0])
                if self.approval:
                    self.server.sessions['ftp'] = self.approval
            if self.approval and self.approval.ready.wait(60) and self.approval.state and self.server.enabled:
                self.signed_in = True
                self.reply(230, 'Approved')
            else:
                self.reply(530, 'Request declined, expired or busy')
        elif not self.signed_in:
            self.reply(530, 'Console approval required')
        elif command in ('PASV', 'EPSV'):
            self.passive(command)
        elif command in ('LIST', 'NLST', 'RETR', 'STOR', 'SIZE'):
            self.file_command(command, arg)
        elif command == 'PWD':
            self.reply(257, '"/"')
        elif (command == 'CWD' and arg in ('/', '.')) or command == 'CDUP':
            self.reply(250, 'Current folder is /')
        elif command in ('TYPE', 'OPTS', 'NOOP'):
            self.reply(200, 'OK')
        else:
            self.reply(502, 'Command unavailable in UraxOS Share')

    def passive(self, command):
        if self.data:
            self.server.track_data(self.data, False)
            self.data.close()
        port = PORTS['ftp'][1]
        try:
            self.data = socket.create_server((self.server.lan.address, port), backlog=1)
            self.server.track_data(self.data, True)
            self.data.settimeout(15)
        except OSError:
            self.data = None
            self.reply(425, 'Passive data port unavailable')
            return
        if command == 'EPSV':
            self.reply(229, f'Entering Extended Passive Mode (|||{port}|)')
        else:
            ip = self.server.lan.address.replace('.', ',')
            self.reply(227, f'Entering Passive Mode ({ip},{port // 256},{port % 256})')

    def file_command(self, command, arg):
        try:
            folder = os.open(SHARE, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
            try:
                self.transfer(folder, command, arg)
            finally:
                os.close(folder)
        except (OSError, ValueError):
            self.reply(550, 'File unavailable or transfer interrupted')

    @staticmethod
    def filename(name):
        if name.startswith('/'):
            name = name[1:]
        if not name or name.startswith('.') or '/' in name or '\\' in name or any(ord(c) < 32 for c in name):
            raise ValueError('Only files in UraxOS Share are available')
        return name

    def transfer(self, folder, command, arg):
        if command not in ('LIST', 'NLST'):
            name = self.filename(arg)
        if command == 'SIZE':
            info = os.stat(name, dir_fd=folder, follow_symlinks=False)
            if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                raise ValueError('Not a shared file')
            self.reply(213, str(info.st_size))
            return
        if not self.data:
            self.reply(425, 'Select passive mode first')
            return
        self.reply(150, 'Opening data connection')
        listener, self.data = self.data, None
        try:
            with listener:
                wire, peer = listener.accept()
        finally:
            self.server.track_data(listener, False)
        with wire:
            if peer[0] != self.client_address[0]:
                raise ValueError('Data connection was not approved')
            self.server.track_data(wire, True)
            try:
                self.transfer_data(folder, command, name if command not in ('LIST', 'NLST') else None, wire)
            finally:
                self.server.track_data(wire, False)
        self.reply(226, 'Transfer complete')

    def transfer_data(self, folder, command, name, wire):
        wire.settimeout(30)
        if command in ('LIST', 'NLST'):
            self.listing(folder, wire, command)
        elif command == 'RETR':
            fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=folder)
            with os.fdopen(fd, 'rb') as stream:
                info = os.fstat(fd)
                if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
                    raise ValueError('Not a shared file')
                with wire.makefile('wb') as dest:
                    shutil.copyfileobj(stream, dest, 64 * 1024)
        else:
            self.upload(folder, name, wire)

    @staticmethod
    def listing(folder, wire, command):
        with os.scandir(folder) as entries:
            for entry in entries:
                try:
                    name = FTP.filename(entry.name)
                    attrs = entry.stat(follow_symlinks=False)
                except (OSError, ValueError):
                    continue
                if not stat.S_ISREG(attrs.st_mode) or attrs.st_nlink != 1:
                    continue
                date = time.strftime('%b %d %Y', time.localtime(attrs.st_mtime))
                row = name if command == 'NLST' else f'-rw------- 1 urax urax {attrs.st_size} {date} {name}'
                wire.sendall((row + '\r\n').encode('utf-8', 'replace'))

    def upload(self, folder, name, wire):
        pending = '.ftp-' + secrets.token_hex(12)
        fd = os.open(pending, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=folder)
        try:
            with os.fdopen(fd, 'wb') as dest, wire.makefile('rb') as incoming:
                while self.server.enabled:
                    chunk = incoming.read1(64 * 1024)
                    if not chunk:
                        break
                    dest.write(chunk)
                dest.flush()
                os.fsync(dest.fileno())
            if not self.server.enabled:
                raise OSError('FTP was turned off')
            os.replace(pending, name, src_dir_fd=folder, dst_dir_fd=folder)
        finally:
            try:
                os.unlink(pending, dir_fd=folder)
            except FileNotFoundError:
                pass


class Logs(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(5)
        super().setup()

    def log_message(self, *args):
        pass

    def page(self, title, body, cookie=None, refresh=False, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'none'; form-action 'self'; frame-ancestors 'none'")
        if cookie:
            self.send_header('Set-Cookie', f'__urax_log={cookie}; HttpOnly; SameSite=Strict; Path=/')
        self.end_headers()
        refresh_tag = '<meta http-equiv="refresh" content="3; url=/">' if refresh else ''
        self.wfile.write((f'<!doctype html><meta charset="utf-8">{refresh_tag}<title>UraxOS Log live</title>'
                          f'<h1>{title}</h1>{body}').encode())

    def do_POST(self):
        origin = f'http://{self.server.lan.address}:{PORTS["logs"][0]}'
        if self.path != '/request' or self.headers.get('Origin') != origin:
            self.send_error(403)
            return
        with self.server.lock:
            now = time.monotonic()
            sessions = self.server.sessions
            expired = [tok for tok, entry in sessions.items() if now - entry.last_seen >= 90 or entry.state is False]
            for tok in expired:
                sessions.pop(tok).close()
            approval = self.server.new_request(self.client_address[0]) if len(sessions) < 4 else None
            if approval:
                token = secrets.token_urlsafe(32)
                sessions[token] = approval
        if approval is None:
            self.page('Log live', '<p>Request busy. Try again in a moment.</p><a href="/">Back</a>', status=429)
        else:
            self.page('Log live', '<p>Waiting for approval on the console.</p>', cookie=token, refresh=True)

    def do_GET(self):
        if self.path != '/':
            self.send_error(404)
            return
        try:
            cookie = SimpleCookie(self.headers.get('Cookie', ''))
            token = cookie['__urax_log'].value if '__urax_log' in cookie else None
        except CookieError:
            token = None
        with self.server.lock:
            approval = self.server.sessions.get(token)
            if approval and (approval.peer != self.client_address[0] or time.monotonic() - approval.last_seen >= 90):
                approval = None
            if approval:
                approval.last_seen = time.monotonic()
        if self.server.enabled and approval and approval.state is True:
            self.page('UraxOS Log live', '<pre>' + html.escape(log_snapshot()) + '</pre>', refresh=True)
        elif approval and approval.state is None:
            self.page('Log live', '<p>Waiting for approval on the console.</p>', refresh=True)
        else:
            self.page('Log live', '<form method="post" action="/request"><button>Request access</button></form>')


_REPORT = {'at': 0.0, 'text': ''}


def system_report():
    """What the system can run: kernel, memory, the GPU's OpenGL/Vulkan drivers, versions of
    the gaming pieces and the installed apps. Slow tools (vulkaninfo): kept for 5 minutes."""
    now = time.monotonic()
    if _REPORT['text'] and now - _REPORT['at'] < 300:
        return _REPORT['text']
    home = Path.home()
    steps = [
        ('Kernel and system', ['sh', '-c', 'uname -r; grep PRETTY_NAME /etc/os-release; cat /etc/uraxos/platform 2>/dev/null; nproc; uptime']),
        ('Memory and swap', ['sh', '-c', 'free -m; swapon --show; cat /sys/block/zram0/comp_algorithm 2>/dev/null']),
        ('Disk space', ['df', '-h', '/', str(home)]),
        ('Graphics card', ['sh', '-c', 'lspci -nn | grep -iE "vga|3d|display"; for c in /sys/class/drm/card[0-9]; do '
                                       'echo "$c: $(cat $c/device/power_dpm_force_performance_level 2>/dev/null)"; '
                                       'cat $c/device/pp_dpm_sclk $c/device/pp_dpm_mclk 2>/dev/null; done']),
        ('OpenGL', ['sh', '-c', 'glxinfo -B 2>/dev/null || eglinfo -B 2>/dev/null | head -n 40']),
        ('Vulkan', ['sh', '-c', 'env -u DISPLAY -u WAYLAND_DISPLAY vulkaninfo --summary 2>&1 | head -n 70; ls /usr/share/vulkan/icd.d 2>&1']),
        ('Installs in progress', ['sh', '-c', 'd="${XDG_RUNTIME_DIR:-/tmp}/urax-installer"; for f in "$d"/*.json; do [ -f "$f" ] && echo "$f: $(cat "$f")"; done; '
                                              'for f in "$d"/*.download.log; do [ -f "$f" ] && echo "$f:" && tail -c 400 "$f" | tr "\r" "\n" | tail -n 3; done; '
                                              'pgrep -a flatpak | cut -c1-200']),
        ('Versions', ['rpm', '-q', 'mesa-dri-drivers', 'mesa-vulkan-drivers', 'qt6-qtbase', 'qt6-qtwebengine', 'kwin',
                      'gamescope', 'mangohud', 'steam', 'wine', 'gamemode', 'kernel']),
        ('Steam', ['sh', '-c', 'command -v steam; ls "$HOME/.local/share/Steam/compatibilitytools.d" 2>/dev/null; '
                               'ls "$HOME/.local/share/Steam/steamapps/common" 2>/dev/null | head -n 40']),
        ('Apps (Flatpak)', ['flatpak', 'list', '--app', '--columns=application,version,installation']),
        ('Games: sign-in Vulkan check, quick exits, Windows apps', ['sh', '-c',
            'echo "vulkan: $(cat "${XDG_RUNTIME_DIR:-/tmp}/urax-vulkan" 2>/dev/null || echo not checked)"; '
            'command -v umu-run; tail -n 20 "$HOME/.local/state/uraxos/games.log" 2>/dev/null; '
            'for f in "$HOME"/.local/share/urax-apps/windows/*/runner; do [ -f "$f" ] && echo "$f: $(cat "$f")"; done']),
    ]
    blocks = []
    for title, command in steps:
        try:
            reply = subprocess.run(command, capture_output=True, text=True, errors='replace', timeout=15)
            text = (reply.stdout.strip() or reply.stderr.strip() or 'Nothing.')[-12000:]
        except (OSError, subprocess.TimeoutExpired):
            text = 'Unavailable.'
        blocks.append(f'===== {title} =====\n{text}')
    _REPORT.update(at=now, text='\n\n'.join(blocks))
    return _REPORT['text']


def log_snapshot():
    args = ['journalctl', '-b', '--no-pager', '--no-hostname', '-n', '60', '-o', 'short-monotonic']
    grep = ['--case-sensitive=false', '--grep']
    journal = [('UraxOS services', args + ['-u', 'greetd.service', '-u', 'urax-accountsd.service', '-u', 'urax-first-apps.service',
                                          '-u', 'urax-brave-install.service', '-u', 'urax-ps4-update-recover.service']),
               ('UraxOS profile services', args + ['--user', '-u', 'urax-notifyd.service', '-u', 'urax-guide.service']),
               # Graphics problems in games: the GPU driver (kernel) and the compositor/game side.
               ('GPU driver (kernel)', args + ['-k', '-p', 'warning'] + grep + ['amdgpu|drm|radeon|gpu|ring|fault|hang|oom']),
               ('Games and compositor', args + ['--user'] + grep +
                ['urax-slow|kwin|xwayland|radeonsi|mesa|amdgpu|opengl|glx|egl|java|minecraft|prism|steam|wine|proton'])]
    blocks = []
    for title, command in journal:
        try:
            reply = subprocess.run(command, capture_output=True, text=True, errors='replace', timeout=4)
            text = reply.stdout[-32768:] or (reply.stderr.strip()[:300] or 'No entries.')
        except (OSError, subprocess.TimeoutExpired):
            text = 'The journal is unavailable.'
        blocks.append(f'===== {title} =====\n{text}')
    blocks.append(system_report())
    return '\n\n'.join(blocks)


class DeveloperRemote:
    def __init__(self, notify, dismiss):
        self.notify = notify
        self.dismiss = dismiss
        self.lock = threading.RLock()
        self.listeners = {}

    def status(self):
        with self.lock:
            return {feature: {'address': server.lan.address,
                              'port': server.server_address[1], 'on': True}
                    for feature, server in self.listeners.items()}

    def set_enabled(self, feature, enabled):
        if feature not in PORTS:
            raise ValueError('Unknown Developer service')
        if enabled and os.geteuid() == 0:
            raise ValueError('Open Developer settings from the signed-in UraxOS profile')
        with self.lock:
            if enabled and feature not in self.listeners:
                if feature == 'ftp':
                    SHARE.mkdir(mode=0o700, exist_ok=True)
                    if SHARE.is_symlink() or not SHARE.is_dir():
                        raise ValueError('UraxOS Share must be a local folder')
                server = Listener(lan_address(), feature, self.notify, self.dismiss)
                self.listeners[feature] = server
                threading.Thread(target=server.serve_forever, daemon=True).start()
            elif not enabled and feature in self.listeners:
                self.listeners.pop(feature).stop()
            return self.status()
