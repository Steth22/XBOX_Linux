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
  window.uxFlyOpen = () => (prevOpen && prevOpen()) || panel.style.display !== 'none';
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
      ['Run', run], ['Lock', () => U.spawn('loginctl lock-session')], ['Switch to Console Mode', () => U.consoleMode()],
      ['Sign out', () => U.svc('session', { op: 'logout' })]];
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

  const CMDS = { clipboard, widgets, tools, run, voice };
  window.uxCommand = name => {
    if (kind === name) { hide(); return; }
    if (CMDS[name]) CMDS[name]();
  };
})();
