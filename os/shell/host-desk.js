// UraxOS PC Mode: Windows-style shortcut panels on the taskbar surface (batch 19).
//   Win+V clipboard history · Win+W widgets (+ Focus) · Win+X tools · Win+R run · Win+H voice typing
// Keyboard shortcuts run `urax-shell-ctl <name>`, which reaches window.uxCommand here.
(function () {
  if (!window.urax || window.urax.mode() !== 'desktop' || window.urax.surface() !== 'bar') return;
  const U = window.urax, esc = window.uraxCommon.esc;
  const desk = (op, x) => U.svc('desk', Object.assign({ op }, x || {}));
  const panel = document.createElement('div');
  panel.className = 'uxp';
  panel.style.display = 'none';
  $('#pc').appendChild(panel);
  let kind = null;
  const show = (k, html, pos) => { kind = k; panel.innerHTML = html; panel.style.cssText = pos; panel.className = 'uxp'; panel.style.display = 'block'; };
  const hide = () => { kind = null; panel.style.display = 'none'; };
  const prevOpen = window.uxFlyOpen;
  window.uxFlyOpen = () => (prevOpen && prevOpen()) || getComputedStyle(panel).display !== 'none';
  document.addEventListener('click', e => { if (kind && !panel.contains(e.target)) hide(); });
  document.addEventListener('keydown', e => { if (kind && e.key === 'Escape') hide(); });

  // Win+V: clipboard history (text), pin or delete items, clear all.
  function clipboard() {
    desk('clip-list').then(r => {
      const items = (r.ok && r.result) || [];
      const rows = items.map((c, i) => '<div class="uxrow click" data-i="' + i + '"><div class="uxgrow"><b>' + esc(c.t.replace(/\s+/g, ' ').slice(0, 120)) + '</b>' +
        '<span class="uxsub">' + (c.pin ? 'Pinned' : new Date(c.at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) + '</span></div>' +
        '<button class="uxbtn" data-pin="' + i + '">' + (c.pin ? 'Unpin' : 'Pin') + '</button><button class="uxbtn" data-del="' + i + '">Delete</button></div>').join('');
      show('clipboard', '<div class="uxh">Clipboard</div>' + (rows || '<div class="uxsub">Things you copy appear here</div>') +
        (items.length ? '<div class="uxbtns"><button class="uxbtn" data-clear="1">Clear all</button></div>' : ''),
        'right:12px;bottom:76px;width:440px;max-height:calc(100% - 100px);overflow:auto');
      panel.querySelectorAll('[data-i]').forEach(el => el.onclick = e => {
        if (e.target.closest('button')) return;
        desk('clip-use', { i: +el.dataset.i }).then(() => { hide(); toast('Copied. Paste with Ctrl+V'); });
      });
      panel.querySelectorAll('[data-pin]').forEach(b => b.onclick = e => { e.stopPropagation(); desk('clip-pin', { i: +b.dataset.pin }).then(clipboard); });
      panel.querySelectorAll('[data-del]').forEach(b => b.onclick = e => { e.stopPropagation(); desk('clip-delete', { i: +b.dataset.del }).then(clipboard); });
      const cl = panel.querySelector('[data-clear]');
      if (cl) cl.onclick = e => { e.stopPropagation(); desk('clip-clear').then(clipboard); };
    });
  }

  // Win+W: widgets (time + Hijri date, weather, next prayer, system, now playing) and Focus.
  function widgets() {
    Promise.all([U.svc('session', { op: 'prefs-get' }), desk('sysinfo'), desk('focus-get'), U.svc('media', { op: 'now' })]).then(([p, s, f, m]) => {
      const pr = (p.ok && p.result) || {}, city = pr.pcity || 'Riyadh';
      const sys = s.ok ? s.result : null, focus = f.ok ? f.result : 0, now = m.ok ? m.result : null;
      const d = new Date();
      const card = (title, body) => '<div class="uxcard"><div class="uxsub">' + title + '</div>' + body + '</div>';
      const bar = (label, v) => '<div style="margin-top:8px"><div style="display:flex;justify-content:space-between"><span>' + label + '</span><span>' + v + '%</span></div><div class="uxbar"><i style="width:' + v + '%"></i></div></div>';
      const left = focus ? Math.max(1, Math.round((focus * 1000 - Date.now()) / 60000)) : 0;
      show('widgets', '<div class="uxh">Widgets</div>' +
        card('Today', '<div style="font-size:34px;font-weight:800">' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</div><div>' + d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) + '</div><div class="uxsub" id="uxwh"></div>') +
        card('Weather • ' + esc(city), '<div id="uxww" class="uxsub">Loading…</div>') +
        card('Prayer times', '<div id="uxwp" class="uxsub">…</div>') +
        (now ? card('Now playing', '<b>' + esc(now.title) + '</b><div class="uxsub">' + esc((now.artist ? now.artist + ' • ' : '') + now.player) + '</div><div class="uxbtns"><button class="uxbtn" data-m="previous">Previous</button><button class="uxbtn pri" data-m="play-pause">' + (now.status === 'Playing' ? 'Pause' : 'Play') + '</button><button class="uxbtn" data-m="next">Next</button></div>') : '') +
        (sys ? card('This PC', bar('CPU', sys.cpu) + bar('Memory (' + sys.memGB + ' GB)', sys.mem) + bar('Storage', sys.disk)) : '') +
        card('Focus', focus ? '<div>Notifications wait • ' + left + ' min left</div><div class="uxbtns"><button class="uxbtn" data-f="0">End focus</button></div>'
          : '<div class="uxsub">Notifications wait until the session ends</div><div class="uxbtns"><button class="uxbtn" data-f="25">25 min</button><button class="uxbtn" data-f="50">50 min</button><button class="uxbtn" data-f="90">90 min</button></div>'),
        'left:12px;top:12px;bottom:76px;width:440px;overflow:auto');
      panel.querySelectorAll('[data-m]').forEach(b => b.onclick = e => { e.stopPropagation(); U.svc('media', { op: b.dataset.m }).then(() => setTimeout(widgets, 400)); });
      panel.querySelectorAll('[data-f]').forEach(b => b.onclick = e => {
        e.stopPropagation();
        const mins = +b.dataset.f;
        (mins ? desk('focus-start', { minutes: mins }) : desk('focus-stop')).then(() => { toast(mins ? 'Focus for ' + mins + ' minutes' : 'Focus ended'); widgets(); });
      });
      desk('weather', { city }).then(w => {
        const el = document.getElementById('uxww');
        if (el) el.innerHTML = w.ok ? '<div style="font-size:28px;font-weight:800;color:#E8F1FB">' + esc(w.result.temp) + '°C</div>' + esc(w.result.desc) + ' • ' + esc(w.result.min) + '° / ' + esc(w.result.max) + '°' : 'No weather (offline?)';
      });
      U.svc('settings', { op: 'prayer', city }).then(x => {
        if (!x.ok) return;
        const t = x.result.times, hm = d.toTimeString().slice(0, 5), names = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
        const next = names.find(n => t[n] > hm) || 'Fajr';
        const el = document.getElementById('uxwp');
        if (el) el.innerHTML = '<span style="color:#E8F1FB;font-weight:700">' + next + ' ' + t[next] + '</span> • ' + names.map(n => n + ' ' + t[n]).join(' · ');
        const h = document.getElementById('uxwh');
        if (h) h.textContent = 'Hijri ' + x.result.hijri;
      });
    });
  }

  // Win+X: the tools menu, like Windows.
  function tools() {
    const items = [['Task Manager', () => U.spawn('urax-shell --window taskmgr')], ['Settings', () => U.spawn('urax-shell --window settings')],
      ['Files', () => U.spawn('urax-shell --window files')], ['Terminal', () => U.spawn('konsole')], ['Disk management', () => U.spawn('partitionmanager')],
      ['Run', run], ['Lock', () => lock()], ['Switch to Console Mode', () => U.consoleMode()],
      ['Sign out', () => window.uraxCommon.power.signOut()]];
    show('tools', '<div class="uxh">Tools</div>' + items.map((x, i) => '<div class="uxrow click" data-t="' + i + '"><b class="uxgrow">' + x[0] + '</b></div>').join(''), 'left:12px;bottom:76px;width:300px');
    panel.querySelectorAll('[data-t]').forEach(el => el.onclick = e => { e.stopPropagation(); hide(); items[+el.dataset.t][1](); });
  }

  // Win+R: run a program by name.
  function run() {
    show('run', '<div class="uxh">Run</div><div class="uxsub" style="margin-bottom:10px">Type the name of a program or command</div>' +
      '<input class="uxin" id="uxrun" placeholder="for example: konsole"><div class="uxbtns"><button class="uxbtn pri" data-ok="1">OK</button><button class="uxbtn" data-no="1">Cancel</button></div>',
      'left:12px;bottom:76px;width:440px');
    const inp = document.getElementById('uxrun');
    const ok = () => { const v = inp.value.trim(); if (!v) return; desk('run', { cmd: v }).then(r => { if (!r.ok) toast('Could not run ' + v); }); hide(); };
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') ok(); if (e.key === 'Escape') hide(); };
    panel.querySelector('[data-ok]').onclick = e => { e.stopPropagation(); ok(); };
    panel.querySelector('[data-no]').onclick = e => { e.stopPropagation(); hide(); };
    setTimeout(() => inp.focus(), 50);
  }

  // Win+H: voice typing with an offline speech app (installed on demand from the store).
  function voice() {
    U.apps(list => {
      const sn = (list || []).find(x => (x.exec || '').includes('net.mkiol.SpeechNote'));
      if (sn) { U.spawn(sn.exec); return; }
      dgOpen({ t: 'Voice typing', x: 'Voice typing uses Speech Note, which works offline. Install it now?', btns: [
        { t: 'Install', f() { dgClose(); toast('Installing Speech Note…'); U.spawn('flatpak install --system -y --noninteractive flathub net.mkiol.SpeechNote'); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
    });
  }

  // ---- the design's PC Mode controls, made real ----
  const st = (op, x) => U.svc('settings', Object.assign({ op }, x || {}));
  const fsv = (op, x) => U.svc('files', Object.assign({ op }, x || {}));
  const safe = window.uraxCommon.safe;
  document.head.insertAdjacentHTML('beforeend', '<style>#pcnight{display:none!important}' +
    '#pclock .plpin{margin-top:28px;display:flex;flex-direction:column;align-items:center;gap:12px}' +
    '#pclock .plpin input{width:220px;height:48px;font:700 26px Cairo,sans-serif;letter-spacing:10px;text-align:center;border-radius:8px;border:1px solid #2A3A55;background:rgba(11,18,32,.8);color:#E8F1FB}' +
    '#pclock .plpin input.plpw{width:320px;letter-spacing:4px;font-size:22px}#pclock .plerr{color:#ff8a8a;min-height:20px;font-size:16px}' +
    // Our lock screen picture (the default wallpaper until the lock picture is installed).
    '#pclock{background:linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.45)),url("file:///usr/share/uraxos/wallpapers/urax-lock.png") center/cover,url("file:///usr/share/uraxos/wallpapers/urax-default.png") center/cover #05080f!important}</style>');

  // Lock: covers the screen above every window and keeps the keyboard until the profile's
  // PIN is typed (no PIN set: any key or click unlocks, like Windows without a password).
  let me = null, hasPin = false, hasPw = false;
  U.svc('accounts', { op: 'list' }).then(r => {
    const user = (U.sys() || {}).user;
    const a = r.ok && r.result.find(x => x.user === user);
    if (a) { me = a.user; hasPin = !!a.has_pin; hasPw = !!a.password; }
  });
  const _lockDraw = pcLock;
  pcLock = function () {
    U.svc('accounts', { op: 'list' }).then(r => { const a = r.ok && r.result.find(x => x.user === me); if (a) { hasPin = !!a.has_pin; hasPw = !!a.password; } });
    _lockDraw();
    U.setLock(true);
    const el = $('#pclock');
    // A profile with a Linux password and no PIN unlocks with that password (like Windows).
    if (!hasPin && hasPw) { lockWithPassword(el); return; }
    if (!hasPin) { el.onclick = () => unlock(); return; }
    el.onclick = null;
    el.querySelector('.plh').textContent = 'Type your PIN to unlock';
    el.insertAdjacentHTML('beforeend', '<div class="plpin"><input type="password" inputmode="numeric" maxlength="4" autocomplete="off"><div class="plerr"></div></div>');
    const inp = el.querySelector('.plpin input'), err = el.querySelector('.plerr');
    setTimeout(() => inp.focus(), 100);
    inp.onkeydown = e => {
      e.stopPropagation();
      if (e.key !== 'Enter' && inp.value.length < 3) return;
      setTimeout(() => {
        if (inp.value.length !== 4) return;
        U.svc('accounts', { op: 'verify_pin', user: me, pin: inp.value }).then(r => {
          const res = (r.ok && r.result) || {};
          if (res.ok) unlock();
          else { window.uraxCommon.wrong(err, res.locked_for ? 'Too many tries. Wait ' + res.locked_for + ' s' : 'Wrong PIN'); inp.value = ''; }
        });
      }, 0);
    };
  };
  function lockWithPassword(el) {
    el.onclick = null;
    el.querySelector('.plh').textContent = 'Type your password to unlock';
    el.insertAdjacentHTML('beforeend', '<div class="plpin"><input class="plpw" type="password" autocomplete="off" placeholder="Password"><div class="plerr"></div></div>');
    const inp = el.querySelector('.plpin input'), err = el.querySelector('.plerr');
    let busy = false;
    const check = () => {
      if (busy || !inp.value) return;
      busy = true;
      U.svc('me', { op: 'verify-password', password: inp.value }).then(r => {
        busy = false;
        if (r.ok && r.result && r.result.ok) unlock();
        else { window.uraxCommon.wrong(err, 'The password is incorrect. Try again.'); inp.value = ''; }
      });
    };
    inp._enter = check;
    setTimeout(() => inp.focus(), 100);
    inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); check(); } };
  }
  function unlock() { U.setLock(false); pcUnlock(); }
  document.addEventListener('keydown', e => {
    const el = $('#pclock');
    if (el.classList.contains('on') && !hasPin && !hasPw) { e.preventDefault(); unlock(); }
  }, true);

  // Keep the session visible while Plasma handles the sign-out request.
  // Sleep: a PC suspends; the PS4 cannot wake from suspend, so its screen turns off instead.
  restEnter = () => { pcStartT(false); U.svc('settings', { op: 'rest-now' }).then(r => { if (!r.ok) toast(r.error); }); };
  const power = window.uraxCommon.power;
  switchUser = () => power.signOut();
  window.uxPowerMenu = () => [
    { t: 'Lock', ic: 'lock', k: 'Alt+L', f: pcLock },
    { t: 'Sleep', ic: 'moon', f: restEnter },
    { t: 'Switch to Console Mode', ic: 'pad', f: () => pcClose() },
    { t: 'Sign out', ic: 'back', f: () => { pcStartT(false); switchUser(); } },
    { sep: 1 },
    { t: power.ps4 ? 'Restart UraxOS' : 'Restart', ic: 'refresh', f: () => { pcStartT(false); power.restart(); } },
    { t: 'Shut down', ic: 'power', f: () => window.uraxCommon.power.shutdown() },
    ...(power.ps4 ? [{ t: 'Reboot', ic: 'refresh', danger: true, f: () => power.reboot() }] : [])
  ];

  // Quick settings tiles and sliders: brightness, night light, battery saver, airplane mode.
  const seen = { br: S.br, night: pcNight, saver: pcSaver, plane: pcPlane, dnd: S.dnd };
  st('nightlight-get').then(r => { if (r.ok) { pcNight = seen.night = !!r.result.on; } });
  st('brightness-get').then(r => { if (r.ok && r.result.pct != null) { S.br = seen.br = r.result.pct; } });
  U.svc('netx', { op: 'status' }).then(r => { if (r.ok) { pcPlane = seen.plane = !!r.result.airplane; } });
  U.svc('devices', { op: 'bt-state' }).then(r => { if (r.ok) bt = !!r.result.on; });
  st('power-get').then(r => { if (r.ok) { pcSaver = r.result.profile === 'power-saver'; seen.saver = pcSaver; } });
  setInterval(() => {
    if (S.br !== seen.br) { seen.br = S.br; clearTimeout(seen.bt); seen.bt = setTimeout(() => st('brightness', { pct: S.br }).then(r => { if (!r.ok) toast(r.error || 'Brightness is set on the monitor'); }), 250); }
    if (pcNight !== seen.night) { seen.night = pcNight; st('nightlight', { on: pcNight }).then(r => { if (!r.ok) toast(r.error || 'Night light is not available'); }); }
    if (pcSaver !== seen.saver) { seen.saver = pcSaver; st('power-set', { profile: pcSaver ? 'power-saver' : 'balanced' }).then(r => { if (!r.ok) toast(r.error); }); }
    if (pcPlane !== seen.plane) { seen.plane = pcPlane; U.svc('netx', { op: 'airplane', on: pcPlane }); }
    // Do not disturb (the moon tile or Focus) is a profile setting: keep it.
    if (S.dnd !== seen.dnd) { seen.dnd = S.dnd; U.svc('session', { op: 'prefs-set', key: 'dnd', value: S.dnd }); }
  }, 400);

  // No battery (desktop PC): no battery in the tray.
  const _tray = pcTray;
  pcTray = function () {
    _tray.apply(this, arguments);
    if (typeof hasBat !== 'undefined' && !hasBat) {
      const b = document.querySelector('#pctray .pbt');
      if (b) { const pct = b.nextElementSibling; b.remove(); if (pct && /%$/.test(pct.textContent)) pct.remove(); }
    }
  };

  // Notification centre: a notification opens what it belongs to; Focus is the real Focus.
  const _fly = pcFlyDraw;
  pcFlyDraw = function () {
    _fly.apply(this, arguments);
    const el = $('#pcfly');
    el.querySelectorAll('.pnn').forEach(n => n.onclick = () => { const h = nHist[+n.dataset.k]; pcFlyT(null); if (h && h.open) h.open(); });
    const f = el.querySelector('[data-x=focus]');
    if (f) f.onclick = e => { e.stopPropagation(); S.dnd = !S.dnd; desk(S.dnd ? 'focus-start' : 'focus-stop', { minutes: 60 }); pcFlyDraw(); };
  };

  // Files in Start: Recommended = recently opened files; search finds files in the home folder.
  const node = e => ({ n: safe(e.n), t: e.dir ? 'dir' : ({ file: 'doc' }[e.kind] || e.kind), real: e.path, mod: e.mod,
    par: { n: safe((e.where || e.path.replace(/\/[^/]+$/, '')).replace(/^\/var\/home\/[^/]+|^\/home\/[^/]+/, 'Home')), par: null } });
  let RECENT = [];
  const loadRecent = () => fsv('recent', { n: 6 }).then(r => { RECENT = r.ok ? r.result.map(node) : []; });
  loadRecent(); setInterval(loadRecent, 60000);
  pcRecent = () => RECENT;
  const _fsOpen = fsOpen;
  fsOpen = function (x) {
    if (x && x.real) { if (x.t === 'dir') U.spawn('urax-shell --window files ' + "'" + x.real.replace(/'/g, "'\\''") + "'"); else fsv('open', { path: x.real }); return; }
    return _fsOpen.apply(this, arguments);
  };
  let home = null;
  fsv('places').then(r => { if (r.ok) home = r.result.home; });
  const _startDraw = pcStartDraw;
  let sq = '', sqT;
  pcStartDraw = function (q) {
    q = q || '';
    if (q.trim() !== sq) { sq = q.trim(); FS_HOME.ch = []; }
    _startDraw.call(this, q);
    clearTimeout(sqT);
    if (sq.length >= 2 && home && !FS_HOME.ch.length) sqT = setTimeout(() => {
      const want = sq;
      fsv('search', { path: home, q: want }).then(r => {
        const i = $('#pcsq');
        if (!r.ok || want !== sq || !pcStart || !i || i.value.trim() !== want) return;
        FS_HOME.ch = r.result.slice(0, 8).map(node);
        if (!FS_HOME.ch.length) return;
        const pos = i.selectionStart;
        _startDraw(i.value);
        const n = $('#pcsq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); }
      });
    }, 350);
  };
  pcRecent = () => RECENT;

  // Win (alone), Win+L, Win+I, Win+A, Win+N, Win+S from the keyboard shortcuts.
  const start = () => pcStartT();
  const lock = () => { pcCloseAll(); pcLock(); };
  const settings = () => U.spawn('urax-shell --window settings');
  const qs = () => pcFlyT('qs');
  const nc = () => pcFlyT('nc');
  const search = () => { pcStartT(true); };

  const CMDS = { clipboard, widgets, tools, run, voice, start, lock, settings, qs, nc, search };
  window.uxCommand = name => {
    if (kind === name) { hide(); return; }
    if (CMDS[name]) CMDS[name]();
  };
})();
