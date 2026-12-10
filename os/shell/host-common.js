// UraxOS shared host pieces, loaded before host.js / host-pc.js (not in the greeter).
// Real notifications and the camera/microphone indicator work the same in Console Mode
// and on the PC Mode taskbar surface; each surface shows them only while it is on screen.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;
  const nsvc = (op, x) => U.svc('notify', Object.assign({ op }, x || {}));

  // System apps under UraxOS names and icons (owner decision 2026-12-10). The Flatpak stays as
  // it is; only how Console and PC Mode show it changes.
  const BRAND = {
    'com.google.Chrome': ['Urax Browser', 'browser'],
    'com.dec05eba.gpu_screen_recorder': ['Urax Recorder', 'recorder'],
    'org.kde.elisa': ['Urax Music', 'music'],
    'org.kde.okular': ['Urax Reader', 'reader'],
    'org.kde.kcalc': ['Urax Calculator', 'calculator'],
    'org.kde.kclock': ['Urax Clock', 'clock'],
    'org.kde.marknote': ['Urax Notes', 'notes'],
    'org.gnome.SoundRecorder': ['Urax Sound Recorder', 'soundrec'],
    'com.usebottles.bottles': ['Urax Windows Apps', 'winapps'],
    'com.heroicgameslauncher.hgl': ['Urax Game Launcher', 'games'],
    'org.kde.kamoso': ['Urax Camera', 'camera'],
    'org.kde.kolourpaint': ['Urax Painter', 'painter'],
    'org.kde.haruna': ['Urax Video Player', 'video'],
  };
  window.uraxBrand = BRAND;
  function catalogApps(callback) {
    U.apps(async list => {
      if (!Array.isArray(list)) { callback(list); return; }
      const ids = [...new Set(list.map(app => app.id).filter(Boolean))];
      const reply = ids.length ? await U.svc('apps', { op: 'icons', ids }) : null;
      const icons = reply?.ok ? reply.result : {};
      callback(list.map(app => {
        const icon = icons?.[app.id];
        const brand = BRAND[app.id];
        if (brand) return { ...app, n: brand[0], icon: 'file:///usr/share/uraxos/ui/apps/' + brand[1] + '.svg' };
        return { ...app, icon: typeof icon === 'string' && icon.startsWith('file:///') ? icon : null };
      }));
    });
  }

  function steamClient(list) {
    const flatpakID = 'com.valvesoftware.Steam';
    const flatpak = list.find(app => app.id === flatpakID);
    const native = list.find(app => app.id === 'steam' && /^steam(?:\s|$)/.test(app.exec || ''));
    if (!flatpak && !native) return null;
    const exec = flatpak ? 'flatpak run ' + flatpakID : 'steam';
    return { id: flatpak?.id || native.id, icon: flatpak?.icon || native?.icon, exec,
      console: exec + ' -gamepadui', game: native ? 'steam' : exec };
  }

  // Real system only: the design page keeps a simulator state (sample users, games, files,
  // notifications) in localStorage and restores it on every load. Never save or restore it.
  saveOff = true;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage unavailable */ }
  // No sample games or pictures on any surface: the design's library also simulates a download
  // ("Dead Cells is ready to play") that would pop up as a notification in PC Mode.
  // Console Mode refills these from the real system (host.js).
  LIB.splice(0, LIB.length);
  GAL.splice(0, GAL.length);

  let notificationVersion = { generation: null, revision: -1 };
  const notificationEpochs = new Set();
  let subscribeStarted = false;
  let clearingNotifications = false;
  function applyNotifications(result) {
    if (!result || !Array.isArray(result.items)) return;
    const { generation, revision } = result;
    const sameDaemon = generation === notificationVersion.generation;
    if (sameDaemon ? revision <= notificationVersion.revision : notificationEpochs.has(generation)) return;
    notificationVersion = { generation, revision };
    notificationEpochs.add(generation);
    const previous = new Map(sameDaemon ? nHist.map(item => [item.id, item]) : []);
    const ids = new Set(result.items.map(item => item.id));
    for (let i = nQ.length - 1; i >= 0; i--) if (!sameDaemon || !ids.has(nQ[i].id)) nQ.splice(i, 1);
    if (nCur && (!sameDaemon || !ids.has(nCur.id)) && nwrap.classList.contains('on')) nHide();
    const items = result.items.map(it => ({ id: it.id, app: safe(it.app), ty: it.ty, t: safe(it.t), x: safe(it.x),
      src: it.src, sticky: it.urgent ? 1 : 0, at: it.at, request: !!it.request, seen: previous.get(it.id)?.seen || false,
      open: it.request ? () => dispatchEvent(new Event('urax-open-notifications')) : () => nsvc('action', { id: it.id, key: 'default' }) }));
    nHist.splice(0, nHist.length, ...items.slice().reverse());
    if (sameDaemon && !document.hidden) items.forEach((item, i) => {
      if (!previous.has(item.id) && !result.items[i].quiet) nNotify(item, true);
    });
    dispatchEvent(new Event('urax-notifications-changed'));
  }

  // Each surface observes the same server history, including clears and dismissals.
  function notifications() {
    if (subscribeStarted) return;
    subscribeStarted = true;
    (async function loop() {
      let delay = 500;
      const started = Date.now();
      try {
        const reply = await nsvc('subscribe', notificationVersion);
        // A long poll that answers at once (nothing new to wait for) must not turn into a
        // loop that starts a helper process back to back.
        if (reply.ok) { applyNotifications(reply.result); delay = Date.now() - started < 400 ? 1000 : 0; }
      } catch (_) { delay = 2000; }
      setTimeout(loop, delay);
    })();
  }

  async function clearNotifications() {
    if (clearingNotifications) return;
    clearingNotifications = true;
    try {
      const reply = await nsvc('clear');
      if (reply.ok) { applyNotifications(reply.result); toast('Notifications cleared'); }
      else toast(reply.error || 'Could not clear notifications');
    } catch (_) { toast('Could not clear notifications'); }
    finally { clearingNotifications = false; }
  }

  function approvalButtons(item) {
    const actions = document.createElement('div');
    actions.className = 'ux-approval-actions';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'uxbtn';
    button.textContent = 'Accept';
    button.onclick = async event => {
      event.stopPropagation();
      button.disabled = true;
      try {
        const reply = await nsvc('action', { id: item.id, key: 'accept' });
        if (!reply.ok) toast(reply.error || 'This request has ended');
      } catch (_) { toast('Could not respond to the request'); }
      finally { button.disabled = false; }
    };
    actions.append(button);
    return actions;
  }

  // Camera / microphone in use: icon + what is used, in the corner opposite the cards.
  function privacy(parent, pos) {
    const el = document.createElement('div');
    el.className = 'uxpill';
    el.style.cssText = 'position:absolute;z-index:10002;display:none;font-size:16px;pointer-events:none;' + pos;
    parent.appendChild(el);
    const MIC = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#ffb04f" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
    const CAM = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#7cc86a" stroke-width="2" stroke-linecap="round"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/></svg>';
    setInterval(() => {
      if (document.hidden) return;
      nsvc('privacy').then(r => {
        const p = (r.ok && r.result) || { mic: [], cam: [] };
        const parts = [];
        if (p.cam.length) parts.push(CAM + '<span>Camera • ' + p.cam[0] + '</span>');
        if (p.mic.length) parts.push(MIC + '<span>Microphone • ' + p.mic[0] + '</span>');
        el.innerHTML = parts.join('');
        el.style.display = parts.length ? 'flex' : 'none';
      });
    }, 3000);
    return el;
  }

  // One look for every panel UraxOS adds (taskbar flyouts, widgets, clipboard, Quick Settings):
  // same radius, spacing, row height, button and switch sizes as the design's own flyouts.
  const css = document.createElement('style');
  css.textContent = [
    // Same tokens as the design's #pcfly / .psb / .pcci: 10px panels, 6px buttons, 20px padding,
    // 15-16px text, filled buttons without borders.
    '.uxp{position:absolute;z-index:10001;background:rgba(14,22,40,.96);backdrop-filter:blur(30px);border:1px solid #2A3A55;border-radius:10px;box-shadow:0 30px 90px rgba(0,0,0,.6);padding:20px;color:#E8F1FB;font-size:16px;line-height:1.35;box-sizing:border-box}',
    '.uxh{font-weight:700;font-size:18px;margin:0 0 10px}',
    '.uxsec{font-weight:700;font-size:15px;color:#E8F1FB;margin:14px 0 4px}',
    '.uxrow{display:flex;align-items:center;gap:12px;min-height:48px;padding:6px 0;border-bottom:1px solid #2A3A55;box-sizing:border-box}',
    '.uxrow:last-child{border-bottom:0}.uxrow.click{cursor:pointer}.uxrow.click:hover{background:rgba(79,179,246,.08)}',
    '.uxgrow{flex:1;min-width:0}.uxgrow b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.uxsub{color:#9FB3C8;font-size:14px}',
    '.uxbtn{min-height:34px;padding:6px 14px;border-radius:6px;border:0;background:rgba(232,241,251,.08);color:#E8F1FB;font:inherit;font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box}',
    '.uxbtn:hover{background:rgba(232,241,251,.16)}.uxbtn.pri{background:var(--blue,#4FB3F6);color:#0B1220;font-weight:700}.uxbtn.pri:hover{filter:brightness(1.08)}',
    '.uxbtn.danger{background:rgba(232,80,58,.16);color:#ff8a75}.uxbtn.danger:hover{background:rgba(232,80,58,.26)}.uxbtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
    '.uxw{width:440px}.uxw.wide{width:520px}',
    '.uxtg{flex:none;width:44px;height:24px;border-radius:12px;position:relative;background:#3a4b63}.uxtg.on{background:var(--blue,#4FB3F6)}',
    '.uxtg i{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s}.uxtg.on i{left:23px}',
    '.uxbar{height:6px;border-radius:3px;background:#2A3A55;overflow:hidden}.uxbar i{display:block;height:100%;background:var(--blue,#4FB3F6)}',
    '.uxpill{display:flex;gap:10px;align-items:center;padding:8px 16px;border-radius:999px;background:rgba(14,22,40,.62);backdrop-filter:blur(24px);border:1px solid #2A3A55;color:#E8F1FB;font-weight:600}',
    '.uxin{width:100%;height:40px;box-sizing:border-box;border-radius:6px;border:1px solid #2A3A55;background:#0B1220;color:#E8F1FB;font:inherit;padding:0 12px}',
    '.uxcard{background:rgba(232,241,251,.05);border:1px solid #2A3A55;border-radius:10px;padding:14px 16px;margin-bottom:12px}',
  ].join('');
  document.head.appendChild(css);

  // Visual polish from the design review (sizes in the PC Mode 1920x1080 scale): one height for
  // controls, one size for side menus, our own scrollbars, visible focus, readable small text.
  const polish = document.createElement('style');
  polish.id = 'urax-polish';
  polish.textContent = [
    // Scrollbars in our colors everywhere (Chromium's grey ones with arrows looked foreign).
    '::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-button{display:none}::-webkit-scrollbar-track,::-webkit-scrollbar-corner{background:transparent}',
    '::-webkit-scrollbar-thumb{background:rgba(232,241,251,.18);border-radius:5px;border:2px solid transparent;background-clip:padding-box}::-webkit-scrollbar-thumb:hover{background-color:rgba(232,241,251,.3)}',
    // Taskbar: the notification badge no longer covers the clock; one corner radius.
    '.ptr.ck{padding-right:32px}.ptb,.ptr{border-radius:6px}',
    // Controls: inputs and address bars 40px, toolbar icon buttons 36px.
    '.pses,.fxs,.fxa,.psts{min-height:40px;height:40px;box-sizing:border-box;padding-top:0;padding-bottom:0}',
    '.fxn button,.fxt button{height:36px;min-width:36px}.uxbtn{min-height:36px}',
    '.fxn button:disabled,.fxt button:disabled,.bt:disabled{opacity:.5}',
    // Side menus (Settings, Files, Task Manager, Store): 48px rows, 16px text.
    '.psei,.ptni,.pstc{min-height:48px;box-sizing:border-box;font-size:16px;padding:0 12px;gap:12px;display:flex;align-items:center}',
    // Task Manager table at the standard size, narrower name column.
    '.pthd,.ptr2{grid-template-columns:minmax(0,1fr) 120px 140px 100px 120px;max-width:1100px}',
    '.ptr2{font-size:16px;min-height:48px;padding:0 12px;border-radius:6px}.pthd{font-size:15px}.ptsec{font-size:15px}',
    '.ptr2 .pai.xs{width:32px;height:32px}',
    // Corners: 6px for controls, 10px for cards; Start search like every other search box.
    '.psi{border-radius:6px}.psta{border-radius:10px}.psq{border-radius:6px}',
    // One window title size.
    '.psec h2{font-size:28px;text-transform:none;letter-spacing:0}.pth b{font:700 28px "Cairo",sans-serif}',
    // Small text no smaller than 14px.
    '.pstt small,.pseu small,.psecb{font-size:14px}',
    // Start menu fits its content instead of a mostly empty 820px panel.
    '#pcstart{height:auto!important;max-height:822px}',
    // The Start button shows the UraxOS logo (the design drew a plain U).
    '.ptb.st svg{display:none!important}.ptb.st::before{content:"";width:32px;height:32px;background:url("file:///usr/share/uraxos/logo-start.png") center/contain no-repeat}',
    // Desktop icon names stay readable over bright parts of the wallpaper.
    '.pdl{text-shadow:0 0 2px #000,0 1px 6px rgba(0,0,0,.9)}',
    // Focus that can be seen (keyboard and controller).
    ':focus-visible{outline:2px solid #4FB3F6;outline-offset:2px}',
    '.uxrow.click:hover,.uxrow.click:focus-visible{background:rgba(79,179,246,.16);box-shadow:inset 0 0 0 2px #4FB3F6}',
    '.uxin:focus,.fxs:focus-within,.psts:focus-within,.pses:focus-within{border-color:#4FB3F6;outline:0;box-shadow:inset 0 0 0 1px #4FB3F6}',
  ].join('');
  document.head.appendChild(polish);

  // Settings sections get UraxOS's own symbols (flat white shapes tinted like the text).
  const GLYPH = { 'Display': 'display', 'Sound': 'sound', 'Network': 'wifi', 'Devices': 'controller', 'Bluetooth devices': 'bluetooth',
    'Accounts and services': 'profiles', 'Accounts': 'profiles', 'Power': 'power', 'Updates': 'update', 'Storage and games': 'storage',
    'Storage': 'storage', 'Personalization': 'personalize', 'Security': 'privacy', 'Privacy and security': 'privacy',
    'Accessibility': 'accessibility', 'Time and language': 'timelang', 'Apps': 'apps', 'Keyboard': 'keyboard', 'Mouse': 'mouse' };
  const glyph = n => { const u = 'url(&quot;file:///usr/share/uraxos/glyphs/' + n + '.png&quot;) center/contain no-repeat'; return '<span class="uxg" style="-webkit-mask:' + u + ';mask:' + u + '"></span>'; };
  polish.textContent += '.uxg{display:inline-block;width:22px;height:22px;flex:none;background:currentColor}';
  const tagSettings = () => document.querySelectorAll('.psei:not([data-g])').forEach(el => {
    el.dataset.g = '1';
    const sc = typeof SC !== 'undefined' && SC[+el.dataset.c];
    const name = sc ? sc.n : (el.textContent || '').trim();
    const svg = el.querySelector('svg');
    if (GLYPH[name] && svg) svg.outerHTML = glyph(GLYPH[name]);
  });
  new MutationObserver(tagSettings).observe(document.documentElement, { childList: true, subtree: true });
  // Names from outside (Wi-Fi networks, Bluetooth/phone names, USB labels, notifications) end up
  // in innerHTML, and the page can run commands. Swap the HTML-special characters for look-alikes,
  // so the text stays readable in both innerHTML and textContent and can never become markup.
  const SAFE = { '<': '‹', '>': '›', '"': '”', "'": '’', '`': 'ˋ', '&': '＆' };
  const safe = s => String(s == null ? '' : s).replace(/[<>"'`&]/g, c => SAFE[c]);
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  // Notification cards work with the mouse: click opens it (like A on the pad), the x closes
  // it, a right-click dismisses it. The design only handled the controller.
  polish.textContent += '#ncard{cursor:pointer;position:relative}#ncard:hover{filter:brightness(1.12)}' +
    '#ncard .uxnx{position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:700 18px Cairo,sans-serif;' +
    'color:#E8F1FB;background:rgba(232,241,251,.12);opacity:0;transition:opacity .15s}#ncard:hover .uxnx{opacity:1}#ncard .uxnx:hover{background:rgba(232,241,251,.25)}';
  if (typeof nDraw === 'function') {
    const _nDraw = nDraw;
    nDraw = function () {
      _nDraw.apply(this, arguments);
      const c = document.getElementById('ncard');
      if (c && !c.querySelector('.uxnx')) c.insertAdjacentHTML('beforeend', '<i class="uxnx" title="Close">×</i>');
    };
    const card = document.getElementById('ncard');
    if (card) {
      card.addEventListener('click', e => {
        e.stopPropagation();
        if (e.target.closest('.uxnx')) { nHide(); return; }
        if (typeof nCur !== 'undefined' && nCur) nPrimary();
      });
      card.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); nHide(); });
    }
  }

  // "Wrong PIN": the message bounces side to side and slows down to a stop.
  polish.textContent += '@keyframes uxbounce{0%{transform:translateX(0)}12%{transform:translateX(-22px)}26%{transform:translateX(17px)}40%{transform:translateX(-12px)}54%{transform:translateX(8px)}68%{transform:translateX(-4px)}82%{transform:translateX(2px)}100%{transform:translateX(0)}}' +
    '.uxbounce{display:inline-block;animation:uxbounce .9s cubic-bezier(.22,.61,.36,1);color:#ff8a8a}';
  function wrong(el, text) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove('uxbounce'); void el.offsetWidth; el.classList.add('uxbounce');
  }

  // Check the file first. Windows executables need confirmation before Wine runs them.
  // "Open with": the installed apps for this file type, the default first. Picking one opens the
  // file once; "Always use..." keeps the picked app as the default for this type.
  function openWith(path, always) {
    const fsv = (op, x) => window.urax.svc('files', Object.assign({ op }, x));
    fsv('apps-for', { path }).then(r => {
      if (!r.ok) { toast(r.error); return; }
      const apps = r.result.apps;
      const pick = a => { dgClose(); fsv('open-with', { path, app: a.id, always: !!always }).then(x => { if (!x.ok) toast(x.error); else if (always) toast(a.n + ' now opens these files'); }); };
      dgOpen({ t: always ? 'Always open this kind of file with' : 'Open with', x: apps.length ? '' : 'No installed app opens this kind of file', list: 1,
        btns: apps.map(a => ({ t: a.n + (a.id === r.result.default ? ' (default)' : ''), f() { pick(a); } }))
          .concat(always || !apps.length ? [] : [{ t: 'Always use an app…', f() { dgClose(); openWith(path, true); } }])
          .concat([{ t: 'Cancel', dn: 1, f() { dgClose(); } }]) });
    });
  }

  const isv = (op, x) => U.svc('installer', Object.assign({ op }, x || {}));
  function install(path, name) {
    toast('Installing ' + name + '…');
    isv('install', { path }).then(j => {
      if (!j.ok) { toast(j.error || 'Install failed'); return; }
      const poll = () => isv('status', { job: j.result.job }).then(s => {
        if (!s.ok) { toast(s.error || 'Could not check installation status'); return; }
        const x = s.result;
        if (!x.done) { setTimeout(poll, 1000); return; }
        if (x.ok) { toast((x.name || name) + ' installed'); if (typeof U.rescan === 'function') U.rescan(); }
        else toast(x.error || 'Install failed');
      });
      setTimeout(poll, 800);
    });
  }

  // Double-click on a Windows .exe: an installed app opens; otherwise a window asks whether to
  // install it (kdialog, run by svc/installer; the page asks itself when kdialog is missing).
  function openExe(path) {
    isv('open', { path }).then(r => {
      const c = r.ok && r.result;
      if (!c || !c.ok) { toast((c && c.why) || r.error || "This file can't be opened"); return; }
      if (c.launched) toast('Opening ' + c.name + '…');
      else if (c.ask === 'yes') install(path, c.name);
      else if (c.ask === 'page') dgOpen({ t: c.name, x: "This App Hasn't been Installed yet, do you want to install it?", btns: [
        { t: 'No', dn: 1, f() { dgClose(); } },
        { t: 'Yes', f() { dgClose(); install(path, c.name); } }] });
    });
  }

  // Proton (or Wine) is fetched once per profile in the background after sign-in, not on the
  // first install. The greeter and app windows leave it to the console or the PC desktop bar.
  if (U.mode() === 'console' || (U.mode() === 'desktop' && U.surface() === 'bar'))
    setTimeout(() => isv('prepare').catch(() => {}), 20000);

  function checkInstaller(path) {
    isv('check', { path }).then(r => {
      const c = r.ok && r.result;
      if (!c || !c.ok) { toast((c && c.why) || r.error || "This file can't be installed"); return; }
      const go = () => install(path, c.name);
      if (c.how === 'wine') {
        dgOpen({ t: 'Run Windows installer?', x: c.name + ' will run with Wine and can access your profile files. Continue only if you trust this installer.', btns: [
          { t: 'Cancel', dn: 1, f() { dgClose(); } },
          { t: 'Install', f() { dgClose(); go(); } }
        ] });
      } else go();
    });
  }

  const transition = document.createElement('div');
  transition.className = 'ux-transition';
  transition.setAttribute('role', 'status');
  transition.setAttribute('aria-hidden', 'true');
  const mark = document.querySelector('.s-boot .lg').cloneNode(true);
  const caption = document.createElement('div');
  caption.className = 'cap';
  const detail = document.createElement('span');
  transition.append(mark, caption, detail);
  stage.append(transition);
  document.head.insertAdjacentHTML('beforeend', '<style>' +
    '.ux-transition{position:absolute;inset:0;z-index:30000;display:grid;place-content:center;justify-items:center;gap:24px;background:#000;color:#e8f1fb;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .38s,visibility 0s .38s}' +
    '.ux-transition.on{opacity:1;visibility:visible;pointer-events:auto;transition-delay:0s}.ux-transition .lg{height:220px;animation:none;filter:drop-shadow(0 0 26px #4fb3f6aa)}.ux-transition .lg path{fill-opacity:1;stroke-opacity:0;animation:none}' +
    '.ux-transition span{min-height:1.4em;font-size:20px}.ux-transition[aria-hidden=true]{pointer-events:none}' +
    '@media(prefers-reduced-motion:reduce){.ux-transition{transition:none}}</style>');

  const splash = {
    get active() { return transition.classList.contains('on'); },
    // instant: cover at once (no fade-in), e.g. at session start so the home never shows through.
    show(label, message = '', instant = false) {
      caption.textContent = label;
      detail.textContent = message;
      transition.setAttribute('aria-hidden', 'false');
      if (instant) { transition.style.transition = 'none'; void transition.offsetWidth; }
      transition.classList.add('on');
      if (instant) { void transition.offsetWidth; transition.style.transition = ''; }
    },
    hide() {
      transition.setAttribute('aria-hidden', 'true');
      transition.classList.remove('on');
    },
    paint() { return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); }
  };

  const power = {
    ps4: false,
    async restart() {
      const state = await U.svc('settings', { op: 'update-status' });
      if (!state.ok) { toast('Could not determine how to restart this device'); return; }
      splash.show('Restarting…');
      await splash.paint();
      if (!state.result.ps4) { U.reboot(); return; }
      const result = await U.svc('settings', { op: 'update', action: 'restart' });
      if (!result.ok) { splash.hide(); toast(result.error || 'Could not restart UraxOS'); }
    },
    async shutdown() {
      splash.show('Shutting down…');
      await splash.paint();
      U.quit();
    },
    reboot() {
      dgOpen({ t: 'Reboot to PS4?', x: 'Open apps and games will close.', list: true, btns: [
        { t: 'Cancel', dn: 1, f() { dgClose(); } },
        { t: 'Reboot', danger: true, async f() { dgClose(); splash.show('Restarting…'); await splash.paint(); U.reboot(); } }] });
    },
    async signOut() {
      if (power.leaving) return;
      power.leaving = true;
      splash.show('Launching…');
      await splash.paint();
      const result = await U.svc('session', { op: 'logout' });
      if (!result.ok) { splash.hide(); toast(result.error || 'Could not sign out'); }
      setTimeout(() => { power.leaving = false; }, 4000);
    }
  };
  U.svc('settings', { op: 'update-status' }).then(r => {
    if (!r.ok) return;
    power.ps4 = !!r.result.ps4;
    if (power.ps4) {
      const cursors = document.createElement('link');
      cursors.rel = 'stylesheet';
      cursors.href = 'urax-cursors.css';
      const themed = new Set(['default', 'pointer', 'text', 'ew-resize', 'ns-resize', 'nesw-resize', 'nwse-resize']);
      function applyCursorRules(rules) {
        for (const rule of rules) {
          const cursor = rule.style?.getPropertyValue('cursor').trim();
          if (themed.has(cursor)) {
            rule.style.setProperty('cursor', `var(--urax-cursor-${cursor}, ${cursor})`, rule.style.getPropertyPriority('cursor'));
          }
          if (rule.cssRules) applyCursorRules(rule.cssRules);
        }
      }
      function applyCursorStylesheets() {
        for (const sheet of document.styleSheets) {
          try { applyCursorRules(sheet.cssRules); } catch (_) { /* ignore inaccessible stylesheets */ }
        }
      }
      cursors.addEventListener('load', () => {
        applyCursorStylesheets();
        new MutationObserver(applyCursorStylesheets).observe(document.head, { childList: true, subtree: true, characterData: true });
      }, { once: true });
      document.head.append(cursors);
    }
  });
  window.uraxCommon = { notifications, clearNotifications, approvalButtons, privacy, nsvc, catalogApps, steamClient, esc, safe, wrong, checkInstaller, openExe, openWith, power, splash };
})();
