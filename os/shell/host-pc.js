// UraxOS PC Mode glue. The same design page runs as two layer-shell surfaces:
//   "desk": wallpaper + desktop icons, below every app window
//   "bar":  taskbar, Start, flyouts, dialogs, above app windows (only the visible parts take clicks)
// Real app windows are KWin windows; the taskbar lists them through urax.windows().
(function () {
  if (!window.urax || window.urax.mode() !== 'desktop') return;
  const U = window.urax, SURF = U.surface();
  const esc = value => window.uraxCommon.esc(value);
  const normalizeApp = value => String(value || '').replace(/\.desktop$/i, '').toLowerCase();

  if (SURF === 'bar') {
    const user = (U.sys() || {}).user;
    if (user) cu = { n: user === 'guest' ? 'Guest' : user, user, guest: user === 'guest' };
    U.svc('session', { op: 'identity' }).then(r => {
      if (!r.ok) return;
      cu = { n: r.result.name, user: r.result.user, guest: r.result.guest, admin: r.result.admin };
      const account = $('#pcstart .psu');
      if (account) {
        account.querySelector('.pav').textContent = cu.n[0] || '';
        account.querySelector('b').textContent = cu.n;
        account.title = cu.admin ? 'Administrator' : cu.guest ? 'Guest' : 'Local account';
      }
    });
  }

  if (SURF === 'bar') {
    const menu = $('#pcctx');
    menu.setAttribute('role', 'menu');
    const showContext = pcCtx;
    pcCtx = function (event, items) {
      const anchor = document.activeElement;
      const bounds = anchor && anchor.getBoundingClientRect();
      const position = bounds && !event.clientX && !event.clientY
        ? { clientX: bounds.left, clientY: bounds.top } : event;
      showContext(position, items);
      const enabled = [...menu.querySelectorAll('.pcci:not(.dis)')];
      menu.querySelectorAll('.pcci').forEach(row => row.setAttribute('role', 'menuitem'));
      enabled.forEach(row => { row.tabIndex = -1; });
      enabled[0]?.focus();
      menu.onkeydown = e => {
        if (!['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Escape'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        const i = enabled.indexOf(document.activeElement);
        if (e.key === 'Escape') { menu.style.display = 'none'; anchor?.focus(); }
        else if (e.key === 'Enter' || e.key === ' ') enabled[i]?.click();
        else if (enabled.length) enabled[(i + (e.key === 'ArrowDown' ? 1 : enabled.length - 1)) % enabled.length].focus();
      };
    };

    let padStatus = 'off';
    const padMessages = {
      off: 'Desktop controller is off.',
      permission: 'Allow keyboard and pointer control in the system prompt.',
      waiting: 'Connect a controller to use desktop controls.',
      on: 'Desktop controller is on.',
      declined: 'Controller access was declined.',
      unavailable: 'Desktop controller is unavailable on this session.'
    };
    let padDialog = false;
    function controllerDialog() {
      const enabled = ['permission', 'waiting', 'on'].includes(padStatus);
      dgOpen({ t: 'Desktop controller',
        x: padMessages[padStatus] || padMessages.unavailable,
        html: () => '<div style="padding:12px;text-align:start;line-height:1.5">' +
          'Left stick moves the pointer. Right stick scrolls. Cross clicks, Square right-clicks, Circle goes back, and Triangle presses Enter. ' +
          'D-pad moves focus, R1 tabs, and Options opens Start. Hold L1 and press Cross to copy, Square to paste, Triangle for full screen, or Options to switch apps.</div>',
        onClose() { padDialog = false; },
        btns: [{ t: enabled ? 'Turn off' : 'Turn on', f() { U.setController(!enabled); } },
          { t: 'Close', dn: 1, f() { padDialog = false; dgClose(); } }] });
    }
    U.controllerStatus(status => { padStatus = status; });
    U.onController(status => {
      padStatus = status;
      if (padDialog && typeof dgOn !== 'undefined' && dgOn) controllerDialog();
    });
    $('#pctbc').addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const buttons = [...$('#pctbc').querySelectorAll('.ptb')];
      const selected = buttons.indexOf(document.activeElement);
      if (selected < 0) return;
      e.preventDefault();
      e.stopPropagation();
      const step = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1;
      buttons[(selected + step + buttons.length) % buttons.length].focus();
    });
    const taskbarContext = $('#pctb').oncontextmenu;
    $('#pctb').oncontextmenu = e => {
      if (e.target.closest('.ptb,.ptr')) return taskbarContext?.call($('#pctb'), e);
      e.preventDefault();
      pcCtx(e, [{ t: 'Desktop controller', f() { padDialog = true; controllerDialog(); } },
        { t: 'Task Manager', f: () => pcTaskMgr() },
        { t: 'Taskbar settings', f: () => pcSettings('Personalization') }]);
    };
  }

  // ---- look: only PC Mode, no console layers, no boot screen ----
  const css = document.createElement('style');
  css.textContent =
    '#boot,#pcxf,#pcur,#pcalt,#kb,#fw,#rest{display:none!important}' +
    '#stage>*:not(#pc):not(#toast):not(#dg):not(#nwrap):not(.ux-transition){display:none!important}' +
    (SURF === 'bar'
      ? 'html,body,#fit,#stage,#pc{background:transparent!important}#pcwall,#pcicons,#pcwins,#pcsnap{display:none!important}'
      : '#pctb,#pcstart,#pcfly,#pctv,#pclock,#pcnight{display:none!important}');
  document.head.appendChild(css);
  css.textContent += '.psh:has(+ .psrc:empty),.psrc:empty{display:none!important}';
  if (typeof FSD !== 'undefined' && FSD.Desktop) FSD.Desktop.ch = [];
  pcRecent = () => [];

  // ---- real apps behind the design's app keys ----
  const REAL = {
    files: { exec: 'urax-shell --window files', app: 'uraxos-files' },  // our Files window (real files)
    // No browser until the app list says which one is installed (Brave arrives from Flathub).
    brave: { exec: '', app: '-none-', n: 'Browser', none: 1 },
    steam: { exec: '', app: 'steam', n: 'Steam' },
    term: { exec: 'konsole', app: 'org.kde.konsole' },
    // Our own Settings (the design's window, wired to the real system like Console Mode).
    settings: { exec: 'urax-shell --window settings', app: 'uraxos-settings' },
    taskmgr: { exec: 'urax-shell --window taskmgr', app: 'uraxos-taskmgr' },  // our Task Manager (real numbers)
    notes: { exec: 'urax-shell --window notes', app: 'uraxos-notes' },    // our Text Editor (real files)
    photos: { exec: 'urax-shell --window photos', app: 'uraxos-photos' }, // our Photos (real pictures)
    calc: { exec: 'urax-shell --window calc', app: 'uraxos-calc' }
  };
  const missing = ['discord', 'store'];
  Object.keys(REAL).forEach(k => {
    const r = REAL[k];
    if (r.n) { PAPPS[k].n = r.n; PAPPS[k].img = null; }
    PAPPS[k].open = () => openApp(k);
  });
  missing.forEach(k => { PAPPS[k].open = () => toast(PAPPS[k].n + ' is not installed yet'); });
  PIN = PIN.filter(k => !missing.includes(k));
  PSTART.splice(0, PSTART.length, ...PSTART.filter(k => !missing.includes(k)));
  PAPPS.console.open = () => U.consoleMode();
  DESK.forEach(d => { if (d.app === 'brave') d.n = 'Browser'; });
  DESK[0].f = () => U.spawn('urax-shell --window files --page pc');
  DESK[1].f = () => U.spawn('urax-shell --window files --page trash');

  // UraxOS app icons (usr/share/icons/hicolor/*/apps/uraxos-*.png) on the desktop, taskbar
  // and Start, instead of the design's flat glyph tiles.
  const UXICON = { files: 'files', settings: 'settings', taskmgr: 'taskmgr', store: 'store', brave: 'browser',
    steam: 'steam', console: 'console', thispc: 'thispc', trashbin: 'trash',
    term: 'terminal', notes: 'notes', calc: 'calc', photos: 'photos' };
  const iconUrl = n => 'file:///usr/share/icons/hicolor/256x256/apps/uraxos-' + n + '.png';
  document.head.insertAdjacentHTML('beforeend', '<style>.pai.uxi{background:none!important;box-shadow:none!important;border-radius:0;overflow:visible}.pai.uxi img{width:100%;height:100%;object-fit:contain}</style>');
  const _appIco = appIco;
  appIco = function (id, cls) {
    const src = PAPPS[id]?.installedIcon || (UXICON[id] ? iconUrl(UXICON[id]) : null);
    return src ? '<span class="pai uxi ' + (cls || '') + '"><img src="' + esc(src) + '" alt=""></span>' : _appIco(id, cls);
  };
  // This PC and Trash become app entries so they get their icons too.
  PAPPS.thispc = { n: 'This PC', c: ['#4A6A8F', '#1E2E45'], i: 'pc', open: DESK[0].f };
  PAPPS.trashbin = { n: 'Trash', c: ['#3A4458', '#161C28'], i: 'trash', open: DESK[1].f };
  DESK[0].app = 'thispc';
  DESK[1].app = 'trashbin';

  // Built-in design windows become the real apps.
  pcExplorer = () => openApp('files');
  pcBrowser = () => openApp('brave');
  pcSteam = () => openApp('steam');
  pcTerm = () => openApp('term');
  // Settings opened at a page (e.g. "Bluetooth devices" from the taskbar) starts on that page.
  pcSettings = cat => {
    if (!cat || !/^[A-Za-z][A-Za-z ,&-]{0,40}$/.test(cat) || WINS.some(w => keyOf(w) === 'settings')) { openApp('settings'); return; }
    pcStartT(false);
    U.spawn("urax-shell --window settings --page '" + cat + "'");
    toast('Opening Settings…');
  };
  pcTaskMgr = () => openApp('taskmgr');
  pcNotes = () => openApp('notes');
  pcPhotos = () => openApp('photos');
  pcDiscord = () => PAPPS.discord.open();
  pcStore = () => PAPPS.store.open();
  pcCalc = () => PAPPS.calc.open();
  pcClose = fast => { pcStartT(false); pcFlyT(null); if (!fast) U.consoleMode(); };
  pcTaskView = () => U.spawn('busctl --user call org.kde.kglobalaccel /component/kwin org.kde.kglobalaccel.Component invokeShortcut s Overview');
  let deskShown = false;
  pcShowDesk = () => { deskShown = !deskShown; U.showDesktop(deskShown); };

  function openApp(k) {
    pcStartT(false);
    const ws = WINS.filter(w => keyOf(w) === k);
    if (ws.length) { U.winActivate(ws[0].id); return; }
    if (!REAL[k].exec) { toast(k === 'steam' ? 'Steam is not installed' : 'No web browser yet. It installs by itself once this PC is online'); return; }
    U.spawn(REAL[k].exec);
    toast('Opening ' + PAPPS[k].n + '…');
  }

  // Built-in apps installed from Flathub on first boot take over the design's app keys.
  // Urax Store: the Flathub catalog through the store app that is installed (Bazaar on
  // Bazzite, else KDE Discover). Our own store window is a later step.
  const FLAT = { brave: ['com.brave.Browser', 'Brave'], discord: ['com.discordapp.Discord', 'Discord'] };
  REAL.store = { exec: 'urax-shell --window store', app: 'uraxos-store', n: 'Urax Store' };  // our store (real Flathub)
  PAPPS.store.open = () => openApp('store');
  const sm = missing.indexOf('store');
  if (sm >= 0) { missing.splice(sm, 1); if (!PSTART.includes('store')) PSTART.push('store'); }
  // The browser icon/tile only exists while a browser is installed (Brave from first boot,
  // or Firefox as RPM/Flatpak); before that it would open nothing.
  const deskBrowser = DESK.find(d => d.app === 'brave');
  function applyFlat(list) {
    list = list || [];
    Object.keys(FLAT).forEach(k => {
      const [id, n] = FLAT[k];
      const installed = list.find(x => x.id === id);
      if (!installed) {
        delete REAL[k];
        PAPPS[k].installedIcon = null;
        if (k !== 'brave') {
          PAPPS[k].open = () => toast(n + ' is not installed yet');
          PSTART.splice(0, PSTART.length, ...PSTART.filter(x => x !== k));
        }
        return;
      }
      REAL[k] = { exec: installed.exec, app: id, n };
      PAPPS[k].n = n;
      PAPPS[k].installedIcon = installed.icon;
      PAPPS[k].open = () => openApp(k);
      const mi = missing.indexOf(k);
      if (mi >= 0) missing.splice(mi, 1);
      if (!PSTART.includes(k)) PSTART.push(k);
    });
    if (!REAL.brave) {
      const firefox = list.find(x => x.id === 'org.mozilla.firefox') || list.find(x => x.id === 'firefox');
      REAL.brave = firefox ? { exec: firefox.exec, app: firefox.id, n: 'Firefox' } : { exec: '', app: '-none-', n: 'Browser', none: 1 };
      PAPPS.brave.installedIcon = firefox?.icon;
    }
    const browser = !REAL.brave.none;
    if (browser) {
      PAPPS.brave.n = REAL.brave.n;
      PAPPS.brave.open = () => openApp('brave');
      if (deskBrowser) { deskBrowser.n = REAL.brave.n; if (!DESK.includes(deskBrowser)) DESK.splice(3, 0, deskBrowser); }
      if (!PSTART.includes('brave')) PSTART.push('brave');
    } else {
      PAPPS.brave.open = () => toast('No web browser is installed yet');
      const di = DESK.indexOf(deskBrowser);
      if (di >= 0) DESK.splice(di, 1);
      PSTART.splice(0, PSTART.length, ...PSTART.filter(k => k !== 'brave'));
    }
  }

  // Extra installed apps (flatpak, desktop files) appear in Start too.
  const taskApps = new Map();
  let catalogSignature;
  const refreshApps = () => window.uraxCommon.catalogApps(list => {
    if (!Array.isArray(list)) return;
    const signature = JSON.stringify(list.map(app => [app.id, app.exec, app.n, app.icon]));
    if (catalogSignature === signature) return;
    catalogSignature = signature;
    applyFlat(list);
    const steam = window.uraxCommon.steamClient(list);
    REAL.steam.exec = steam?.exec || '';
    REAL.steam.app = steam?.id || 'steam';
    PAPPS.steam.installedIcon = steam?.icon;
    list.filter(x => x.src !== 'steam').forEach(x => {
      if (x.id === 'steam' || x.id === 'com.valvesoftware.Steam') return;
      const cmd = x.exec.split(' ')[0];
      // Compare whole commands too: Flatpak apps all start with "flatpak".
      if (Object.values(REAL).some(r => r.exec && (r.exec === x.exec || r.exec === cmd))) return;
      const k = 'x:' + x.n;
      PAPPS[k] = { n: x.n, exec: x.exec, installedIcon: x.icon, c: ['#2A3A55', '#121B2E'], i: 'app', open: () => { pcStartT(false); U.spawn(x.exec); } };
      if (x.id) taskApps.set(normalizeApp(x.id), k);
      if (!PSTART.includes(k)) PSTART.push(k);
    });
    if (SURF === 'bar') {
      pcTaskbar();
      if (pcStart && document.activeElement !== $('#pcsq')) pcStartDraw($('#pcsq')?.value);
    } else pcIcons();
  });
  refreshApps();
  setInterval(refreshApps, 30000);

  // ---- real windows on the taskbar ----
  let WINS = [];
  const keyOf = w => {
    const app = normalizeApp(w.app);
    if (app === 'brave-browser' && REAL.brave?.app === FLAT.brave[0]) return 'brave';
    if (app === 'discord' && REAL.discord) return 'discord';
    if (app === 'steam' || app === 'com.valvesoftware.steam') return 'steam';
    for (const k in REAL) if (normalizeApp(REAL[k].app) === app || normalizeApp(REAL[k].exec) === app) return k;
    if (taskApps.has(app)) return taskApps.get(app);
    const k = 'w:' + encodeURIComponent(app || w.id);
    if (!PAPPS[k]) PAPPS[k] = { n: w.title || w.app || 'Window', c: ['#2A3A55', '#121B2E'], i: 'app',
      img: () => WINS.find(curr => keyOf(curr) === k && curr.icon)?.icon,
      open: () => { const found = WINS.find(curr => keyOf(curr) === k); if (found) U.winActivate(found.id); } };
    return k;
  };
  function refresh() {
    U.windows(list => {
      const next = Array.isArray(list) ? list : [];
      if (JSON.stringify(next) === JSON.stringify(WINS)) return;
      WINS = next;
      if (SURF === 'bar') pcTaskbar();
    });
  }
  U.onWindows(() => { clearTimeout(refresh.t); refresh.t = setTimeout(refresh, 80); });

  const pinCommand = k => REAL[k]?.exec || PAPPS[k]?.exec || '';
  let pinWrites = Promise.resolve();
  if (SURF === 'bar') pinWrites = U.svc('session', { op: 'taskbar-get' }).then(r => {
    const saved = r.ok && r.result;
    if (!Array.isArray(saved)) return;
    PIN = saved.map(x => {
      const k = typeof x === 'string' ? x : x?.k;
      if (typeof k !== 'string') return null;
      if (!PAPPS[k] && typeof x?.exec === 'string' && x.exec) PAPPS[k] = { n: x.n || k, c: ['#2A3A55', '#121B2E'], i: 'app', exec: x.exec, open: () => { pcStartT(false); U.spawn(x.exec); } };
      return k;
    }).filter(k => PAPPS[k]);
    pcTaskbar();
  }).catch(() => toast('Could not load taskbar pins'));

  function togglePin(k) {
    pinWrites = pinWrites.then(async () => {
      const next = PIN.includes(k) ? PIN.filter(a => a !== k) : [...PIN, k];
      const pins = next.filter(a => PAPPS[a]).map(a => ({ k: a, n: PAPPS[a].n, exec: pinCommand(a) }));
      const reply = await U.svc('session', { op: 'taskbar-set', pins });
      if (!reply.ok) throw new Error(reply.error);
      PIN = next;
      pcTaskbar();
    }).catch(() => toast('Could not save taskbar pins'));
  }

  function pinAction(k) {
    return { t: PIN.includes(k) ? 'Unpin from taskbar' : 'Pin to taskbar', f: () => togglePin(k) };
  }

  if (SURF === 'bar') {
    const drawStart = pcStartDraw;
    pcStartDraw = function (query) {
      drawStart(query);
      $('#pcstart').querySelectorAll('.psi[data-a],.psa[data-a]').forEach(row => {
        row.oncontextmenu = event => {
          event.preventDefault();
          event.stopPropagation();
          const k = row.dataset.a;
          const items = [{ t: 'Open', f: () => { pcStartT(false); PAPPS[k].open(); } }];
          if (PIN.includes(k) || pinCommand(k)) items.push(pinAction(k));
          pcCtx(event, items);
        };
      });
    };
  }
  // Properties dialog, like Windows: name, type, version, size, location.
  function showProps(name, p) {
    const rows = [['Type', p.type], ['Version', p.version], ['Size', p.size], ['Source', p.source || p.package], ['Location', p.location], ['App ID', p.id], ['About', p.about]]
      .filter(x => x[1]).map(x => '• ' + x[0] + ': ' + x[1]);
    dgOpen({ t: name + ' Properties', html: () => rows.map(l => '<div style="text-align:left;margin:4px 0;word-break:break-all">' + l.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])) + '</div>').join(''), btns: [{ t: 'OK', f() { dgClose(); } }] });
  }

  pcTbApp = function (a) {
    const ws = WINS.filter(w => keyOf(w) === a);
    if (!ws.length) { PAPPS[a]?.open(); return; }
    if (ws.length === 1) {
      const w = ws[0];
      if (w.active && !w.min && w.canMin) U.winMinimize(w.id);
      else U.winActivate(w.id);
      return;
    }
    const i = ws.findIndex(w => w.active);
    U.winActivate(ws[(i + 1) % ws.length].id);
  };
  const _tb = pcTaskbar;
  pcTaskbar = function () {
    // Feed the design's own taskbar with real windows, then wire the buttons to them.
    const save = pcWins.slice(), saveAct = pcAct;
    pcWins.splice(0, pcWins.length, ...WINS.map(w => ({ app: keyOf(w), desk: pcDesk, min: w.min, real: w })));
    const act = WINS.find(w => w.active);
    pcAct = act ? pcWins.find(x => x.real === act) : null;
    const focus = document.activeElement;
    const key = focus?.closest('#pctbc .ptb') ? [focus.dataset.a, focus.dataset.x] : null;
    _tb();
    pcWins.splice(0, pcWins.length, ...save);
    pcAct = saveAct;
    if (key) [...document.querySelectorAll('#pctbc .ptb')]
      .find(b => b.dataset.a === key[0] && b.dataset.x === key[1])?.focus({ preventScroll: true });
    document.querySelectorAll('#pctbc .ptb.app').forEach(b => {
      const a = b.dataset.a;
      b.oncontextmenu = e => {
        e.preventDefault(); e.stopPropagation();
        const ws = WINS.filter(w => keyOf(w) === a);
        const appId = REAL[a] ? REAL[a].app : ws[0]?.app;
        const as = op => U.svc('appsettings', { op, app: appId });
        const win = ws.find(w => w.active) || ws[0];
        const actions = [];
        if (win) {
          if (win.min || win.canMin) actions.push({ t: win.min ? 'Restore window' : 'Minimize window',
            f: () => win.min ? U.winActivate(win.id) : U.winMinimize(win.id) });
          if (win.canMax && !win.full) actions.push({ t: win.max ? 'Restore window size' : 'Maximize window',
            f: () => U.winMaximize(win.id) });
          if (win.canFull) actions.push({ t: win.full ? 'Exit full screen' : 'Full screen', f: () => U.winFullscreen(win.id) });
          if (ws.length > 1) actions.push(...ws.map(w => ({ t: esc(w.title || w.app), f: () => U.winActivate(w.id) })));
        }
        // Windows-style menu: open, pin, Quick Settings, Properties, file location, End task, close.
        const start = [{ t: esc(PAPPS[a].n), ic: 'app', f: () => PAPPS[a].open() }];
        if (PIN.includes(a) || pinCommand(a)) start.push(pinAction(a));
        pcCtx(e, start
          .concat(actions.length ? [{ sep: 1 }, ...actions] : [])
          .concat(appId && window.uxQuickSettings ? [{ t: 'Quick Settings', f: () => window.uxQuickSettings(appId, PAPPS[a].n) },
            { t: 'Properties', f: () => as('info').then(r => r.ok && showProps(PAPPS[a].n, r.result)) },
            { t: 'Open file location', f: () => as('open-location').then(r => { if (!r.ok) toast('No file location for this app'); }) }] : [])
          .concat(ws.length ? [{ sep: 1 },
            { t: 'End task', ic: 'x', f: () => as('end-task').then(r => toast(r.ok ? PAPPS[a].n + ' was ended' : 'Could not end ' + PAPPS[a].n)) },
            { t: ws.length > 1 ? 'Close all windows' : 'Close window', ic: 'close', f: () => ws.forEach(w => U.winClose(w.id)) }] : []));
      };
    });
  };

  // ---- bar surface: only the visible parts take clicks; reserve the taskbar space ----
  if (SURF === 'bar') {
    let last = '';
    const vis = el => el && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
    const box = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const update = () => {
      const full = pcStart || pcFly || window.uraxCommon.splash.active || (window.uxFlyOpen && window.uxFlyOpen()) || vis($('#pcctx')) || (typeof dgOn !== 'undefined' && dgOn) ||
        $('#pclock').classList.contains('on') || $('#pctv').classList.contains('on');
      let rects;
      if (full) rects = [{ x: 0, y: 0, w: innerWidth, h: innerHeight }];
      else {
        rects = [box($('#pctb'))];
        const t = $('#toast');
        if (t.classList.contains('show')) rects.push(box(t));
        rects = rects.filter(r => r.w > 0 && r.h > 0 && r.x > -r.w && r.x < innerWidth);
        document.querySelectorAll('#nwrap > *').forEach(n => { if (vis(n)) rects.push(box(n)); });
      }
      const key = JSON.stringify(rects.map(r => [r.x, r.y, r.w, r.h].map(Math.round)));
      if (key !== last) {
        last = key;
        U.setInput(rects);
        // Gauge: the whole screen taking clicks hides every window below from the mouse.
        if (full) {
          const why = [pcStart && 'start', pcFly && 'flyout', window.uraxCommon.splash.active && 'splash', window.uxFlyOpen && window.uxFlyOpen() && 'fly2',
            vis($('#pcctx')) && 'menu', typeof dgOn !== 'undefined' && dgOn && 'dialog', $('#pclock').classList.contains('on') && 'lock',
            $('#pctv').classList.contains('on') && 'taskview'].filter(Boolean).join(',');
          console.warn('[urax-slow] bar takes the whole screen: ' + why);
        } else console.warn('[urax-slow] bar takes the taskbar only');
      }
    };
    // The polling alone was late or stopped (Chromium slows timers of pages it thinks are
    // covered), and until the clickable area was updated a click on a just-opened menu or
    // notification fell through to the desktop below: "the button does nothing". Update
    // right away when anything on the page changes, and keep the poll as a fallback.
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => { queued = false; update(); });
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
    addEventListener('resize', update);
    setInterval(update, 120);
    update();

    // After sign-in (and after the taskbar was hidden for Console Mode or a full-screen game)
    // another layer could end up stacked above the taskbar layer and swallow its clicks; only
    // Win+L fixed it, because locking moves this layer up to the top and back. Do that same
    // move (without the lock screen) at those moments and whenever a menu opens.
    let lastLift = 0;
    const lift = () => {
      if (!U.setLock || $('#pclock').classList.contains('on')) return;
      const now = Date.now();
      if (now - lastLift < 1500) return;
      lastLift = now;
      U.setLock(true);
      setTimeout(() => { if (!$('#pclock').classList.contains('on')) U.setLock(false); last = ''; update(); }, 150);
    };
    [4000, 15000, 40000].forEach(ms => setTimeout(lift, ms));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(lift, 300); });
    let wasOpen = false;
    setInterval(() => {
      const open = !!(pcStart || pcFly || (window.uxFlyOpen && window.uxFlyOpen()));
      if (open && !wasOpen) lift();
      wasOpen = open;
    }, 150);
    let ex = -1;
    const reserve = () => { const px = Math.ceil(innerHeight - $('#pctb').getBoundingClientRect().top); if (px !== ex) { ex = px; U.setExclusive(px); } };
    setInterval(reserve, 1000);
    reserve();
  }

  // ---- taskbar surface: notifications, camera/mic indicator, downloads, accessory batteries ----
  if (SURF === 'bar') {
    const notify = window.uraxCommon;
    notify.notifications();
    notify.privacy($('#pc'), 'left:24px;top:24px');
    const drawFly = pcFlyDraw;
    pcFlyDraw = function () {
      const panel = $('#pcfly');
      const scroll = panel.querySelector('.pnl')?.scrollTop || 0;
      drawFly();
      if (pcFly !== 'nc') return;
      const clear = panel.querySelector('[data-x="clr"]');
      if (clear) clear.onclick = event => { event.stopPropagation(); notify.clearNotifications(); };
      panel.querySelectorAll('.pnn').forEach(row => {
        const item = nHist[Number(row.dataset.k)];
        if (!item) return;
        if (item.request) {
          row.lastElementChild?.append(notify.approvalButtons(item));
          row.onclick = () => row.querySelector('button')?.focus();
        } else row.onclick = () => item.open?.();
      });
      const list = panel.querySelector('.pnl');
      if (list) list.scrollTop = scroll;
    };
    addEventListener('urax-notifications-changed', () => {
      if (pcFly === 'nc') pcFlyDraw();
      pcTray();
    });
    addEventListener('urax-open-notifications', () => { if (pcFly !== 'nc') pcFlyT('nc'); });
    document.head.insertAdjacentHTML('beforeend', '<style>.ux-approval-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}.pnn:has(.ux-approval-actions){min-height:fit-content}.pnn em{white-space:normal}</style>');

    const fly = document.createElement('div');
    fly.id = 'uxfly';
    fly.className = 'uxp uxw';
    fly.style.cssText = 'right:12px;bottom:76px;max-height:calc(100% - 100px);overflow:auto;display:none';
    $('#pc').appendChild(fly);
    const flyPrev = window.uxFlyOpen;
    window.uxFlyOpen = () => (flyPrev && flyPrev()) || getComputedStyle(fly).display !== 'none';
    let flyKind = null;
    const flyShow = (kind, html) => { flyKind = kind; fly.innerHTML = html; fly.style.display = 'block'; };
    const flyHide = () => { flyKind = null; fly.style.display = 'none'; };
    document.addEventListener('click', e => { if (!fly.contains(e.target) && !e.target.closest('.uxtb')) flyHide(); });

    const ICON = {
      dl: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#E8F1FB" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
      pad: '<path d="M6 9h12a4 4 0 0 1 0 8c-1.5 0-2.3-1-3-2H9c-.7 1-1.5 2-3 2a4 4 0 0 1 0-8zM8 11v3M6.5 12.5h3"/>',
      kb: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10"/>',
      mouse: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3"/>',
      audio: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3z"/>',
      phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
      other: '<circle cx="12" cy="12" r="3"/><path d="M7 7l10 10L12 22V2l5 5L7 17"/>'
    };
    const ico = (ty, s) => '<svg viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="#E8F1FB" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICON[ty] || ICON.other) + '</svg>';
    let DL = [], BATS = [];
    let downloadSamples = new Map();
    function trackDownloadSpeed(downloads, now) {
      const samples = new Map();
      for (const item of downloads) {
        if (item.paused || item.phase === 'install' || (!item.total && !item.done)) continue;
        const key = JSON.stringify([item.src, item.id || item.n]);
        const previous = downloadSamples.get(key);
        const elapsed = previous ? (now - previous.time) / 1000 : 0;
        const delta = previous ? item.done - previous.done : 0;
        if (elapsed > 0 && elapsed < 20 && delta >= 0) {
          const rate = delta / elapsed;
          item.speed = rate > 0 && previous.speed > 0 ? 0.6 * rate + 0.4 * previous.speed : rate;
          if (item.speed > 0 && item.total > item.done) item.eta = (item.total - item.done) / item.speed;
        }
        samples.set(key, { time: now, done: item.done, speed: item.speed });
      }
      downloadSamples = samples;
      return downloads;
    }
    let downloadPoll = false;
    const dev = (op, x) => U.svc('devices', Object.assign({ op }, x || {}));
    async function pollDownloads() {
      if (downloadPoll) return;
      downloadPoll = true;
      try {
        const r = await U.svc('downloads', { op: 'list' });
        if (r.ok && Array.isArray(r.result)) {
          DL = trackDownloadSpeed(r.result, performance.now());
          pcTray();
          if (flyKind === 'dl') dlFly();
        }
      } finally {
        downloadPoll = false;
      }
    }
    function pollBatteries() {
      dev('batteries').then(r => { BATS = (r.ok && r.result) || []; pcTray(); if (flyKind === 'bat') batList(); });
    }
    setInterval(() => { if (flyKind === 'dl' || DL.length) pollDownloads(); }, 2500);
    setInterval(() => { if (flyKind !== 'dl' && !DL.length) pollDownloads(); }, 15000);
    setInterval(pollBatteries, 15000);
    setTimeout(() => { pollDownloads(); pollBatteries(); }, 1500);

    const bytes = value => {
      const units = ['B', 'KB', 'MB', 'GB', 'TB'];
      const n = Math.max(0, Number(value) || 0);
      const level = n >= 1000 ? Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1000))) : 0;
      return new Intl.NumberFormat(undefined, { maximumFractionDigits: level > 0 ? 1 : 0 }).format(n / 1000 ** level) + ' ' + units[level];
    };
    const duration = seconds => {
      const s = Math.ceil(seconds);
      const pad = n => String(n).padStart(2, '0');
      return (s >= 3600 ? Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60);
    };

    function dlFly() {
      const E = window.uraxCommon.esc;
      const active = document.activeElement;
      const focusedControl = fly.contains(active) ? active.dataset.downloadKey : null;
      const rows = DL.length ? DL.map((d, index) => {
        const pct = Number.isFinite(d.pct) ? Math.round(Math.max(0, Math.min(100, d.pct))) : null;
        const name = E(d.n || 'Download');
        const amount = d.paused ? 'Paused' : d.phase === 'install' ? 'Installing' : d.total ? bytes(d.done) + ' / ' + bytes(d.total)
          : d.done ? bytes(d.done) : pct === null ? 'Waiting for progress…' : '';
        const progress = pct === null ? '<progress aria-label="' + name + '"></progress>'
          : '<progress aria-label="' + name + '" max="100" value="' + pct + '"></progress>';
        const transfer = [];
        if (!d.paused && d.phase !== 'install') {
          if (Number.isFinite(d.speed)) transfer.push(bytes(d.speed) + '/s');
          if (d.total > d.done) transfer.push(bytes(d.total - d.done) + ' left');
          if (Number.isFinite(d.eta) && d.eta > 0) transfer.push('~' + duration(d.eta) + ' remaining');
        }
        const button = (action, label) => '<button type="button" class="uxbtn" data-download-index="' + index +
          '" data-download-action="' + action + '" data-download-key="' +
          E((d.id || d.control) + ':' + (action === 'cancel' ? 'cancel' : 'toggle')) + '">' + label + '</button>';
        const controls = d.control ? '<div style="display:flex;gap:6px;margin-top:6px">' +
          button(d.paused ? 'resume' : 'pause', d.paused ? 'Resume' : 'Pause') + button('cancel', 'Cancel') + '</div>' : '';
        return '<div class="uxrow" style="display:block"><div style="display:flex;justify-content:space-between;gap:12px">' +
          '<b class="uxgrow" title="' + name + '" dir="auto" style="overflow-wrap:anywhere;min-width:0">' + name + '</b>' +
          '<span class="uxsub">' + E(d.src) + '</span></div>' +
          progress + '<div class="uxsub" style="display:flex;justify-content:space-between"><span>' + amount +
          '</span>' + (pct === null ? '' : '<b>' + pct + '%</b>') + '</div>' +
          (transfer.length ? '<div class="uxsub" dir="auto">' + E(transfer.join(' · ')) + '</div>' : '') + controls + '</div>';
      }).join('') : '<div class="uxsub">Nothing is downloading</div>';
      const scroll = flyKind === 'dl' ? fly.scrollTop : 0;
      flyShow('dl', '<div class="uxh">Downloads</div>' + rows);
      fly.scrollTop = scroll;
      fly.querySelectorAll('[data-download-action]').forEach(button => {
        if (button.dataset.downloadKey === focusedControl) button.focus({ preventScroll: true });
        const download = DL[Number(button.dataset.downloadIndex)];
        button.onclick = async event => {
          event.stopPropagation();
          button.disabled = true;
          const action = button.dataset.downloadAction;
          try {
            const reply = download.control === 'store' ? await U.svc('store', { op: action, id: download.id })
              : await U.svc('settings', { op: 'update', value: download.id,
                action: download.control === 'system' ? action : download.control + '-' + action });
            if (!reply.ok) toast(reply.error || 'Could not control the download');
            await pollDownloads();
          } finally {
            button.disabled = false;
          }
        };
      });
    }

    // Battery panel for one device: name, %, time left, link, last 12 h + next 12 h.
    function batGraph(d) {
      const W = 380, H = 110, now = Date.now() / 1000, x = t => W / 2 + (t - now) / (12 * 3600) * (W / 2), y = p => H - 8 - p / 100 * (H - 16);
      const past = (d.hist || []).map(s => x(s[0]).toFixed(1) + ',' + y(s[1]).toFixed(1)).join(' ');
      let fut = '';
      if (!d.charging && d.hoursLeft) {
        const end = Math.max(0, d.pct - d.pct / d.hoursLeft * 12), tEnd = Math.min(12, d.hoursLeft);
        fut = '<polyline points="' + x(now) + ',' + y(d.pct) + ' ' + x(now + tEnd * 3600) + ',' + y(d.pct > 0 && tEnd < 12 ? 0 : end) + '" fill="none" stroke="' + (end < 15 ? '#e8503a' : '#7cc86a') + '" stroke-width="2.5" stroke-dasharray="5 5"/>';
      }
      const grid = [25, 50, 75].map(p => '<line x1="0" x2="' + W + '" y1="' + y(p) + '" y2="' + y(p) + '" stroke="#2A3A55" stroke-dasharray="2 4"/>').join('');
      return '<svg width="' + W + '" height="' + H + '" style="display:block;margin-top:6px">' + grid +
        '<line x1="' + W / 2 + '" x2="' + W / 2 + '" y1="0" y2="' + H + '" stroke="#3a4b63" stroke-dasharray="2 4"/>' +
        (past ? '<polyline points="' + past + '" fill="none" stroke="#7cc86a" stroke-width="2.5" stroke-dasharray="5 4"/>' : '') + fut +
        '<circle cx="' + W / 2 + '" cy="' + y(d.pct) + '" r="5" fill="#7cc86a"/></svg>' +
        '<div style="display:flex;justify-content:space-between;color:#9FB3C8;font-size:13px"><span>12h ago</span><span>Now</span><span>in 12h</span></div>';
    }
    function batPanel(d) {
      const title = '<div class="uxh" style="display:flex;align-items:center;gap:10px">' + ico(d.ty, 22) + window.uraxCommon.esc(d.n) + '</div>';
      if (d.pct == null) {
        flyShow('batone', title + '<div class="uxsub">Battery level unavailable</div>');
        return;
      }
      const left = d.charging ? 'charging' : (d.hoursLeft ? 'about ' + Math.round(d.hoursLeft) + ' h left' : '');
      flyShow('batone', title +
        '<div style="font-size:40px;font-weight:800;line-height:1.1">' + d.pct + '%</div><div class="uxsub" style="color:#cfdced">' + left + '</div>' +
        '<div class="uxbar" style="height:8px;margin:12px 0 8px"><i style="width:' + d.pct + '%;background:' + (d.pct < 15 ? '#e8503a' : '#7cc86a') + '"></i></div>' +
        '<div class="uxsub">' + d.link + '</div><div class="uxsub" style="margin-top:14px">Last 12 hours and the next 12 (forecast)</div>' + batGraph(d));
    }
    function batList() {
      const rows = BATS.map((d, k) => '<div class="uxrow">' + ico(d.ty, 24) +
        '<div class="uxgrow"><b>' + window.uraxCommon.esc(d.n) + '</b><span class="uxsub">' + (d.pct == null ? 'Battery level unavailable' : d.pct + '%') + ' • ' + d.link + '</span></div>' +
        (d.mac && d.ty === 'audio' ? '<button data-k="' + k + '" class="uxbtn uxab">Use for audio</button>' : '') +
        (d.mac ? '<button data-k="' + k + '" class="uxbtn uxdc">Disconnect</button>' : '') + '</div>').join('');
      flyShow('bat', '<div class="uxh">Devices</div>' + (rows || '<div class="uxsub">No rechargeable devices</div>'));
      fly.querySelectorAll('.uxab').forEach(b => b.onclick = async e => {
        e.stopPropagation();
        const d = BATS[+b.dataset.k];
        b.disabled = true;
        const r = await dev('bt-audio', { mac: d.mac });
        toast(r.ok ? 'Audio output switched to ' + d.n : r.error || 'Could not switch audio output');
        b.disabled = false;
      });
      fly.querySelectorAll('.uxdc').forEach(b => b.onclick = e => {
        e.stopPropagation();
        const d = BATS[+b.dataset.k];
        dev('bt-disconnect', { mac: d.mac }).then(r => { toast(r.ok ? d.n + ' disconnected' : 'Could not disconnect ' + d.n); pollBatteries(); });
      });
    }

    // Per-app Quick Settings (owner's batch-9 idea): permissions + other settings for one app,
    // opened from the app's right-click menu on the taskbar.
    window.uxQuickSettings = function (app, title) {
      const as = (op, x) => U.svc('appsettings', Object.assign({ op, app }, x || {}));
      const row = (label, sub, on, key) => '<div class="uxrow click uxqs" data-k="' + key + '"><div class="uxgrow"><b>' + label + '</b>' + (sub ? '<span class="uxsub">' + sub + '</span>' : '') + '</div>' +
        '<span class="uxtg' + (on ? ' on' : '') + '"><i></i></span></div>';
      const act = (label, key, danger) => '<button class="uxbtn uxqa' + (danger ? ' danger' : '') + '" data-k="' + key + '">' + label + '</button>';
      function draw(s) {
        let h = '<div class="uxh" style="margin-bottom:2px">' + window.uraxCommon.esc(title || s.name) + '</div><div class="uxsub" style="margin-bottom:8px">Quick Settings</div>';
        if (s.flatpak) {
          const p = s.perms;
          h += '<div class="uxsec">Permissions</div>' +
            row('Network', 'Internet and local network', p.network, 'network') +
            row('All files', 'Your home folder', p.files, 'files') +
            row('Pictures', 'The Pictures folder', p.pictures, 'pictures') +
            row('Microphone', 'Also controls this app\'s sound', p.mic, 'mic') +
            row('Camera', '', p.cam, 'cam') +
            row('Location', 'Your approximate place, when the app asks', p.location, 'location') +
            '<div class="uxsub" style="margin-top:6px">Changes apply the next time the app starts.</div>';
        } else {
          h += '<div class="uxsub" style="padding:6px 0">Built-in system app: it is not sandboxed, so permissions do not apply.</div>';
        }
        if (s.flatpak && s.gpus > 1) h += row('Use the dedicated graphics card', 'Faster for games and 3D; uses more power', s.gpu, 'gpu');
        h += '<div class="uxsec">Other settings</div>' +
          row('Notifications', 'Show this app\'s notifications', s.notify, 'notify') +
          (s.hasDesktop ? row('Start after sign-in', '', s.autostart, 'autostart') : '');
        if (s.flatpak) h += '<div class="uxbtns">' + act('Reset app data', 'reset', true) + act('Uninstall', 'uninstall', true) + '</div>';
        fly.innerHTML = h;
        flyKind = 'qs';
        fly.style.display = 'block';
        fly.querySelectorAll('.uxqs').forEach(el => el.onclick = e => {
          e.stopPropagation();
          const k = el.dataset.k, cur = k in (s.perms || {}) ? s.perms[k] : s[k];
          as('set', { key: k, value: !cur }).then(r => { if (!r.ok) toast(r.error || 'Could not change that'); load(); });
        });
        fly.querySelectorAll('.uxqa').forEach(el => el.onclick = e => {
          e.stopPropagation();
          const k = el.dataset.k;
          if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.textContent = 'Press again to confirm'; return; }
          if (k === 'reset') as('reset').then(r => { toast(r.ok ? (title || s.name) + ' was reset' : r.error); load(); });
          else U.svc('apps', { op: 'uninstall', id: app }).then(r => { toast(r.ok ? (title || s.name) + ' removed' : (r.error || 'Could not remove it')); flyHide(); });
        });
      }
      function load() { as('get').then(r => { if (r.ok) draw(r.result); else toast('No settings for this app'); }); }
      load();
    };

    // Our buttons sit at the start of the design's tray.
    const _tray = pcTray;
    pcTray = function () {
      _tray();
      const tray = $('#pctray');
      if (!tray) return;
      const wrap = document.createElement('span');
      wrap.style.cssText = 'display:flex;align-items:center;gap:4px';
      const dl = document.createElement('button');
      dl.className = 'ptr uxtb';
      dl.title = 'Downloads';
      dl.innerHTML = ICON.dl + (DL.length ? '<i class="pdot">' + DL.length + '</i>' : '');
      dl.onclick = e => {
        e.stopPropagation();
        if (flyKind === 'dl') flyHide();
        else { dlFly(); pollDownloads(); }
      };
      wrap.appendChild(dl);
      if (BATS.length) {
        const b = document.createElement('button');
        b.className = 'ptr uxtb';
        b.innerHTML = BATS.slice(0, 3).map((d, k) => '<span data-k="' + k + '" style="display:flex;align-items:center;gap:4px">' + ico(d.ty) + '<span>' + (d.pct == null ? '—' : d.pct + '%') + '</span></span>').join('');
        b.querySelectorAll('[data-k]').forEach(s => s.onmouseenter = () => { if (flyKind !== 'bat') batPanel(BATS[+s.dataset.k]); });
        b.onmouseleave = () => { if (flyKind === 'batone') flyHide(); };
        b.onclick = e => { e.stopPropagation(); flyKind === 'bat' ? flyHide() : batList(); };
        wrap.appendChild(b);
      }
      tray.insertBefore(wrap, tray.firstChild);
      // Hijri calendar (Settings > Time and language) shows on the taskbar date too.
      const small = tray.querySelector('.ck small');
      if (small && HIJRI) small.textContent = HIJRI;
    };
    let HIJRI = '';
    const MONTHS = ['Muharram', 'Safar', 'Rabi I', 'Rabi II', 'Jumada I', 'Jumada II', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qi'dah", 'Dhu al-Hijjah'];
    const loadCal = () => U.svc('session', { op: 'prefs-get' }).then(r => {
      const cal = r.ok && r.result && r.result.cal;
      if (cal !== 'Hijri') { HIJRI = ''; return; }
      U.svc('settings', { op: 'prayer', city: r.result.pcity || 'Riyadh' }).then(p => {
        if (!p.ok) return;
        const [y, m, d] = p.result.hijri.split('-').map(Number);
        HIJRI = d + ' ' + MONTHS[m - 1] + ' ' + y;
        pcTray();
      });
    });
    loadCal();
    setInterval(loadCal, 60000);
  }

  // ---- profile look: theme color and wallpaper (picture or looping video) from the prefs ----
  Object.assign(THEMES, { Orange: '#FF9F4A', Pink: '#FF6FB5', Red: '#FF5A5F', Gold: '#F2C14E', Teal: '#2EC4B6' });
  const fileUrl2 = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
  let lastWall = '';
  // The UraxOS wallpaper until the profile picks its own (Personalization or Gallery).
  const DEFAULT_WALL = '/usr/share/uraxos/wallpapers/urax-default.png';
  function applyLook() {
    U.svc('session', { op: 'prefs-get' }).then(r => {
      const p = (r.ok && r.result) || {};
      if (p.theme && p.theme !== S.theme) { S.theme = p.theme; applyS(); }
      // Taskbar alignment, 24-hour clock and Do not disturb follow the profile's settings.
      let tray = false;
      [['tbal', 'tbal'], ['t24', 't24'], ['dnd', 'dnd'], ['notif', 'notif'], ['font', 'font'], ['contrast', 'contrast'], ['motion', 'motion']].forEach(([k, s]) => { if (p[k] !== undefined && S[s] !== p[k]) { S[s] = p[k]; tray = true; } });
      if (tray) { applyS(); if (SURF === 'bar') { pcTaskbar(); pcTray(); } }
      const wp = p.wallpaper || DEFAULT_WALL;
      if (SURF !== 'desk' || wp === lastWall) return;
      lastWall = wp;
      const wall = $('#pcwall');
      const logo = wall.querySelector('.pclogo');  // the picture has its own mark
      if (logo) logo.style.display = 'none';
      const old = document.getElementById('uxvwall');
      if (old) old.remove();
      if (/\.(mp4|webm|mkv)$/i.test(wp)) {
        const v = document.createElement('video');
        v.id = 'uxvwall'; v.src = fileUrl2(wp); v.autoplay = true; v.loop = true; v.muted = true; v.playsInline = true;
        v.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;pointer-events:none';
        wall.appendChild(v);
      } else {
        wall.style.background = "center/cover no-repeat url('" + fileUrl2(wp) + "')";
      }
    });
  }
  applyLook();
  setInterval(() => { if (!document.hidden) applyLook(); }, 10000);
  window.addEventListener('focus', applyLook);

  // ---- system state (same switches as Console Mode) ----
  let st = { vol, wifi, bt };
  setInterval(() => {
    if (vol !== st.vol) U.setVolume(vol);
    if (wifi !== st.wifi) U.setWifi(wifi);
    if (bt !== st.bt) U.setBt(bt);
    st = { vol, wifi, bt };
  }, 400);
  U.volume(v => { if (typeof v === 'number' && v >= 0) { vol = v; st.vol = v; } });
  // Real Wi-Fi in the quick settings (the design only pretended to connect).
  const safe = window.uraxCommon.safe;
  const loadNets = () => U.net(o => {
    if (!o || !Array.isArray(o.nets)) return;
    WIFI.nets = o.nets.map(n => Object.assign({}, n, { raw: n.s, s: safe(n.s) }));
    WIFI.cur = o.current ? safe(o.current) : null;
    if (pcFly === 'qs') pcFlyDraw();
  });
  loadNets();
  setInterval(() => { if (pcFly === 'qs') loadNets(); }, 20000);
  wifiConnect = function (n) {
    const box = document.getElementById('pcwp');
    const pw = box ? box.value : '';
    toast('Connecting to ' + n.s + '…');
    U.wifiConnect(n.raw || n.s, pw, r => {
      if (r === 'ok') { WIFI.cur = n.s; n.saved = 1; wifi = true; toast('Connected to ' + n.s); }
      else { n.saved = 0; toast(r && r !== 'fail' ? r : 'Could not connect to ' + n.s); }
      loadNets(); pcTray();
    });
  };
  // ---- taskbar Activity + Status buttons (empty side of the taskbar; flips with the UI direction) ----
  // Icons are PNG artwork in ui/tb/ (no SVG). Activity = things in progress (apps opening,
  // installs/removals, system jobs), not file downloads (those have their own tray button).
  if (SURF === 'bar') {
    const E = window.uraxCommon.esc;
    document.head.insertAdjacentHTML('beforeend', '<style>' +
      '#uxtbx{position:absolute;inset-inline-start:12px;top:50%;transform:translateY(-50%);display:flex;gap:8px;align-items:center}' +
      '#uxtbx button{border:0;color:#E8F1FB;font:600 13px/1 inherit;cursor:pointer;display:flex;align-items:center;gap:8px;height:44px;border-radius:12px;padding:0 12px;background:rgba(232,241,251,.06);transition:background .6s}' +
      '#uxtbx button:hover,#uxtbx button:focus-visible{outline:2px solid #5EE6F0;outline-offset:1px}' +
      '#uxtbx img{width:30px;height:30px;object-fit:contain}' +
      '#uxact .n{min-width:18px;height:18px;border-radius:9px;background:#5EE6F0;color:#0B1220;font-size:11px;display:none;align-items:center;justify-content:center;padding:0 5px}' +
      '#uxact.busy .n{display:flex}#uxact.busy img{animation:uxspin 1.6s linear infinite}@keyframes uxspin{to{transform:rotate(360deg)}}' +
      '#uxstat{min-width:150px}#uxstat .t{display:flex;flex-direction:column;gap:3px;text-align:start}#uxstat small{font-weight:500;opacity:.85}' +
      '#uxtbp{position:absolute;inset-inline-start:12px;bottom:76px;width:330px;display:none}' +
      '#uxtbp .row{display:flex;gap:10px;align-items:center;padding:8px 4px}#uxtbp .row img{width:64px;height:64px;object-fit:contain}' +
      '#uxtbp progress{width:100%}#uxtbp .k{opacity:.7;font-size:12px}' +
      '</style>');
    const box = document.createElement('div');
    box.id = 'uxtbx';
    box.innerHTML = '<button id="uxact" type="button" title="Activity"><img src="tb/activity.png" alt=""><span class="n">0</span></button>' +
      '<button id="uxstat" type="button" title="Status"><img alt=""><span class="t"><span>--°C</span><small>--</small></span></button>';
    $('#pctb').appendChild(box);
    // Until the PNG artwork is installed, show the button's name instead of an empty image.
    box.querySelectorAll('img').forEach(i => { i.onerror = () => { i.style.display = 'none'; if (i.parentNode.id === 'uxact' && !i.parentNode.querySelector('.lb')) i.insertAdjacentHTML('afterend', '<span class="lb">Activity</span>'); }; });
    const pop = document.createElement('div');
    pop.id = 'uxtbp';
    pop.className = 'uxp uxw';
    // Hidden by the stylesheet only, the inline display was '' and read as "open": the bar
    // kept the whole screen and every click on a window landed on the bar instead.
    pop.style.display = 'none';
    $('#pc').appendChild(pop);
    const prevOpen = window.uxFlyOpen;
    window.uxFlyOpen = () => (prevOpen && prevOpen()) || getComputedStyle(pop).display !== 'none';
    let popKind = null, STAT = null, TASKS = [];
    const LAUNCH = new Map();  // apps opening: id -> {name, since, wins}
    // Keep the taskbar clear of the buttons when tasks are left-aligned.
    const place = () => {
      const tasks = $('#pctbc');
      box.style.insetInlineStart = tasks?.classList.contains('left') ? (tasks.getBoundingClientRect().width + 24) + 'px' : '12px';
    };

    // Temperature -> colour: normal surface up to 60°C, then towards red at 90°C.
    const heat = t => {
      const k = t == null ? 0 : Math.max(0, Math.min(1, (t - 60) / 30));
      return 'rgba(' + Math.round(232 - 22 * k) + ',' + Math.round(241 - 191 * k) + ',' + Math.round(251 - 201 * k) + ',' + (0.06 + 0.5 * k).toFixed(2) + ')';
    };
    const gb = n => (n / 1e9).toFixed(n >= 1e11 ? 0 : 1) + ' GB';
    function drawStatus() {
      if (!STAT) return;
      const b = $('#uxstat');
      b.querySelector('img').src = 'tb/' + STAT.kind + '.png';
      b.querySelector('.t span').textContent = STAT.temp == null ? '--' : STAT.temp + '°C';
      b.querySelector('small').textContent = STAT.speed;
      b.style.background = heat(STAT.temp);
      b.title = STAT.model + ' - ' + STAT.speed;
      if (popKind === 'stat') statPop();
    }
    function statPop() {
      const s = STAT || {};
      const pct = s.total ? Math.round(s.used * 100 / s.total) : 0;
      pop.innerHTML = '<div class="row"><img src="tb/' + E(s.kind || 'pc') + '.png" alt=""><div><b>' + E(s.model || '') + '</b>' +
        '<div class="k">Speed: ' + E(s.speed || '') + '</div></div></div>' +
        '<div class="row"><div style="flex:1"><div class="k">Temperature</div><b>' + (s.temp == null ? 'Unavailable' : s.temp + '°C') + '</b></div></div>' +
        '<div class="row"><div style="flex:1"><div class="k">Storage used</div><b>' + gb(s.used || 0) + ' of ' + gb(s.total || 0) + ' (' + pct + '%)</b>' +
        '<progress max="100" value="' + pct + '"></progress></div></div>';
    }
    function actPop() {
      const all = allTasks();
      const label = { open: 'Opening', install: 'Installing', remove: 'Removing', system: 'System' };
      pop.innerHTML = '<b>Activity</b>' + (all.length ? all.map(t => '<div class="row"><div style="flex:1"><div class="k">' + E(label[t.kind] || 'Working') + '</div><b>' + E(t.name) + '</b>' +
        (t.note ? '<div class="k">' + E(t.note) + '</div>' : '') +
        (Number.isFinite(t.pct) && t.pct > 0 ? '<progress max="100" value="' + Math.round(t.pct) + '"></progress>' : '<progress></progress>') +
        (amount(t) ? '<div class="k">' + E(amount(t)) + '</div>' : '') + '</div></div>').join('')
        : '<div class="row k">Nothing is running right now</div>');
    }
    // Same figures as the downloads list: "120 MB / 900 MB • 51 KB/s • 4:10:00 left".
    const size = n => { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; n = Math.max(0, Number(n) || 0); while (n >= 1000 && i < 3) { n /= 1000; i++; } return (i ? n.toFixed(1) : Math.round(n)) + ' ' + u[i]; };
    const clock = sec => { const x = Math.ceil(sec), p = v => String(v).padStart(2, '0'); return (x >= 3600 ? Math.floor(x / 3600) + ':' + p(Math.floor(x / 60) % 60) : Math.floor(x / 60)) + ':' + p(x % 60); };
    function amount(t) {
      const parts = [];
      if (t.total > 0) parts.push(size(t.done) + ' / ' + size(t.total));
      else if (Number.isFinite(t.pct) && t.pct > 0) parts.push(Math.round(t.pct) + '%');
      if (Number.isFinite(t.speed) && t.speed > 0) parts.push(size(t.speed) + '/s');
      if (Number.isFinite(t.eta) && t.eta > 0) parts.push(clock(t.eta) + ' left');
      return parts.join(' • ');
    }
    const allTasks = () => [...LAUNCH.values()].map(l => ({ kind: 'open', name: l.name })).concat(TASKS);
    function drawActivity() {
      const n = allTasks().length, b = $('#uxact');
      b.classList.toggle('busy', n > 0);
      b.querySelector('.n').textContent = n;
      if (popKind === 'act') actPop();
    }
    const toggle = kind => {
      if (popKind === kind) { popKind = null; pop.style.display = 'none'; return; }
      popKind = kind;
      kind === 'act' ? actPop() : statPop();
      pop.style.display = 'block';
    };
    $('#uxact').onclick = e => { e.stopPropagation(); toggle('act'); };
    $('#uxstat').onclick = e => { e.stopPropagation(); toggle('stat'); };
    document.addEventListener('click', e => { if (popKind && !pop.contains(e.target)) { popKind = null; pop.style.display = 'none'; } });
    document.addEventListener('keydown', e => { if (popKind && e.key === 'Escape') { popKind = null; pop.style.display = 'none'; } });

    // Apps opening: from the launch call until a new window shows up (or 30 s).
    const launch = U.launch;
    U.launch = function (exec) {
      const word = String(exec || '').trim().split(/\s+/).find(w => !/^(env|flatpak|run|-\S*|\w+=\S*)$/.test(w)) || 'App';
      const name = word.split('/').pop().split('.').pop().replace(/^\w/, c => c.toUpperCase());
      const id = Math.random().toString(36).slice(2);
      LAUNCH.set(id, { name, since: Date.now(), wins: (typeof WINS !== 'undefined' ? WINS.length : 0) });
      drawActivity();
      return launch.apply(this, arguments);
    };
    setInterval(() => {
      const now = Date.now(), wins = typeof WINS !== 'undefined' ? WINS.length : 0;
      let changed = false;
      for (const [id, l] of LAUNCH) if (wins > l.wins || now - l.since > 30000) { LAUNCH.delete(id); changed = true; }
      if (changed) drawActivity();
      place();
    }, 1000);

    const poll = () => {
      if (document.hidden) return;
      U.svc('activity', { op: 'status' }).then(r => { if (r.ok) { STAT = r.result; drawStatus(); } });
      U.svc('activity', { op: 'tasks' }).then(r => { if (r.ok) { TASKS = r.result || []; drawActivity(); } });
    };
    setTimeout(poll, 1200);
    setInterval(poll, 5000);
  }

  // Start PC Mode only after every override is in place.
  // PC Mode never keeps the Console Mode full-screen rule (it may be left on if the console was closed).
U.svc('session', { op: 'console-apps', on: false });
pcOpen();
  if (SURF === 'bar') U.svc('accounts', { op: 'set_mode', mode: 'pc' });  // sign-in screen: Windows style next time
  const xf = document.getElementById('pcxf');
  if (xf) xf.className = '';
  refresh();
})();

// Alt+F4 on the desktop or taskbar does nothing (a slip must never shut down or end the
// session; quitting the shell here used to take the whole PS4 down).
(function () {
  const U = window.urax;
  if (!U || !U.onAltF4) return;
  U.onAltF4(() => {
    if (typeof pcOn !== 'undefined' && pcOn && typeof pcAct !== 'undefined' && pcAct && typeof pcCloseWin === 'function') pcCloseWin(pcAct);
  });
})();
