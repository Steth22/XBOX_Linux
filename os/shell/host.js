// UraxOS host glue: runs after the UI page loads and wires the design to the real Linux system.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;
  const fileUrl = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
  const steamArt = (id, f) => 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + id + '/' + f;

  // Extra icons for real apps (same stroke style as the design icons).
  const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  I.web = svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>');
  I.files = svg('<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/>');
  I.game = svg('<rect x="2.5" y="7" width="19" height="10" rx="5"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r=".6"/><circle cx="18" cy="13" r=".6"/>');

  // Standalone apps have their own host scripts and do not need console services.
  if (U.mode() === 'window' && U.sys()?.window !== 'settings') return;

  // 1) The greeter already showed the boot animation and profile picker: greet the signed-in
  //    profile and go Home. Without accounts (older image), fall back to the design's power-on.
  const me = (U.sys() || {}).user;
  const SESSION_KIND = U.svc('session', { op: 'session-kind' }).then(r => (r.ok && r.result) || '', () => '');
  // urax-shell --window (e.g. Settings as its own PC Mode window): same wiring, no console screens.
  const WIN = U.mode() === 'window';
  let profileBadge;
  if (!WIN) {
    // Keep desktop windows in PC Mode while the console is on screen. A deliberate
    // app launch or PC Mode switch hides this view and hands focus to the other window.
    let windowTimer;
    let handoffUntil = 0;
    const protectConsole = () => {
      clearTimeout(windowTimer);
      // The Quick Menu over a game (qpOverlay below): the game stays where it is.
      if (document.hidden || window.uxOverlay) return;
      windowTimer = setTimeout(() => {
        // The PS button sets uxOverlay just before the window shows; wait for it a little.
        if (document.hidden || window.uxOverlay || Date.now() < handoffUntil || Date.now() - (window.uxOverlayAt || 0) < 1500) return;
        U.windows(windows => {
          if (document.hidden || window.uxOverlay || Date.now() < handoffUntil || !Array.isArray(windows)) return;
          windows.filter(w => w.canMin && !w.min).forEach(w => U.winMinimize(w.id));
        });
      }, Math.max(300, handoffUntil - Date.now() + 20));
    };
    for (const action of ['launch', 'pcMode']) {
      const forward = U[action];
      U[action] = (...args) => {
        handoffUntil = Date.now() + 500;
        forward(...args);
        protectConsole();
      };
    }
    U.onWindows(protectConsole);
    // Back to an app that is already running (Play on it, or closing the Quick Menu over it).
    // As a launch, so this view steps aside like it does for a new app; then KWin restores the
    // window (its own activate request leaves a minimized window minimized).
    window.uxRaise = app => {
      if (!/^[A-Za-z0-9._-]{1,80}$/.test(app || '')) return;
      U.launch("printf '%s' '" + JSON.stringify({ op: 'raise', app }) + "' | /usr/libexec/urax/svc/session");
    };
    document.addEventListener('visibilitychange', protectConsole);
    protectConsole();

    const settingsIcons = {
      Display: 'display', Sound: 'sound', Network: 'wifi', Devices: 'controller',
      'Accounts and services': 'profiles', Power: 'power', Updates: 'update',
      'Storage and games': 'storage', Apps: 'apps', Personalization: 'personalize',
      'Time and language': 'timelang', Security: 'privacy', Accessibility: 'accessibility',
      'Parental controls': 'privacy', 'Backup and reset': 'storage', Developer: 'terminal', About: 'settings',
    };
    const setIcon = (container, name) => {
      const original = container?.querySelector('svg');
      if (!original || !name) return;
      const icon = document.createElement('img');
      icon.className = 'ux-settings-icon';
      icon.alt = '';
      icon.onerror = () => icon.replaceWith(original);
      icon.src = 'settings-icons/' + name + '.png';
      original.replaceWith(icon);
    };
    const drawSettingsList = sDrawList;
    sDrawList = function () {
      drawSettingsList();
      $('#sl').querySelectorAll('.sli').forEach((row, index) => setIcon(row, settingsIcons[SC[index]?.n]));
    };
    setIcon($('#set .st'), 'settings');
    profileBadge = document.createElement('div');
    profileBadge.id = 'ux-home-profile';
    $('#status').prepend($('#clock'));
    stage.append(profileBadge);
    // Connected devices next to the clock: an icon per device and its battery, like a console.
    const devBox = document.createElement('span');
    devBox.id = 'ux-devs';
    $('#status').prepend(devBox);
    const DEV_ICON = {
      pad: '<path d="M6 9h12a4 4 0 0 1 0 8c-1.5 0-2.3-1-3-2H9c-.7 1-1.5 2-3 2a4 4 0 0 1 0-8zM8 11v3M6.5 12.5h3"/>',
      kb: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10"/>',
      mouse: '<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3"/>',
      audio: '<path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3z"/>',
      phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
      other: '<circle cx="12" cy="12" r="3"/><path d="M7 7l10 10L12 22V2l5 5L7 17"/>'
    };
    let devKey = '';
    const loadDevs = () => !document.hidden && U.svc('devices', { op: 'batteries' }).then(r => {
      const list = ((r.ok && r.result) || []).filter(d => d.mac || d.ty !== 'other');
      const key = JSON.stringify(list.map(d => [d.ty, d.pct, d.charging, d.n]));
      if (key === devKey) return;
      devKey = key;
      devBox.innerHTML = list.map(d => {
        const low = d.pct != null && d.pct < 15 && !d.charging;
        const title = String(d.n || '').replace(/[&<>"']/g, '') + (d.pct == null ? '' : ' ' + d.pct + '%');
        return '<span class="uxdv' + (low ? ' low' : '') + '" title="' + title + '"><svg viewBox="0 0 24 24">' + (DEV_ICON[d.ty] || DEV_ICON.other) + '</svg>' +
          (d.pct == null ? '' : '<small>' + (d.charging ? '⚡' : '') + d.pct + '%</small>') + '</span>';
      }).join('');
    });
    loadDevs();
    setInterval(loadDevs, 20000);
    document.addEventListener('visibilitychange', loadDevs);
    document.head.insertAdjacentHTML('beforeend', '<style>' +
      '#ux-devs{display:flex;align-items:center;gap:18px}#ux-devs .uxdv{display:flex;align-items:center;gap:6px;font-size:22px;color:var(--mist)}#ux-devs .uxdv svg{height:28px}#ux-devs .uxdv.low{color:#ff7a66}#ux-devs .uxdv.low svg{stroke:#ff7a66}' +
      '#status #clock{position:static;opacity:1;font-variant-numeric:tabular-nums;margin-inline-end:4px}' +
      '#ux-home-profile{position:absolute;top:36px;left:56px;display:flex;align-items:center;gap:12px;color:var(--mist);font-size:27px;font-weight:700;max-width:36%;opacity:0;pointer-events:none;transition:opacity .25s}' +
      '.ready #ux-home-profile:not(:empty){opacity:1}#ux-home-profile .ux-home-avatar{width:42px;height:42px;border-radius:50%;flex:none;display:grid;place-items:center;overflow:hidden;font-size:20px;background:#38516a}' +
      '#ux-home-profile img{width:100%;height:100%;object-fit:cover}#ux-home-profile b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}</style>');
    document.head.insertAdjacentHTML('beforeend', '<style>#set .ux-settings-icon{flex:none;width:34px;height:34px;object-fit:contain}#set .st .ux-settings-icon{width:56px;height:56px}</style>');
  }
  function showHomeProfile(name, photo, color) {
    if (!profileBadge || !name) return;
    const avatar = document.createElement('span');
    avatar.className = 'ux-home-avatar';
    avatar.style.background = avBg(color || AVC[0]);
    const initials = () => { avatar.textContent = ini({ n: name }); };
    if (typeof photo === 'string' && photo.startsWith('/')) {
      const image = document.createElement('img');
      image.alt = '';
      image.onerror = initials;
      image.src = fileUrl(photo);
      avatar.append(image);
    } else initials();
    const label = document.createElement('b');
    label.dir = 'auto';
    label.textContent = name;
    profileBadge.replaceChildren(avatar, label);
  }
  const startupPrefs = U.svc('session', { op: 'prefs-get' }).then(r => (r.ok && r.result) || {}, () => ({}));
  const startupAccounts = U.svc('accounts', { op: 'list' }).catch(() => ({ ok: false }));
  const launchScreen = window.uraxCommon.splash;
  // Launching covers the page from the start and lifts only once the home is drawn behind it
  // (at least a moment on screen, so it never flickers over a half-built home).
  const launchShown = performance.now();
  // A memory-guard reload (main.cpp) happens out of sight: no launch screen, no mode switch.
  const quietReload = sessionStorage.uxQuietReload === '1';
  delete sessionStorage.uxQuietReload;
  if (!WIN && !quietReload) launchScreen.show('Launching…', '', true);
  login = function (user) {
    cu = user;
    $('#boot').classList.add('gone');
    stage.classList.add('ready');
    go(1, true);
    const wait = Math.max(0, 1200 - (performance.now() - launchShown));
    setTimeout(() => launchScreen.paint().then(() => launchScreen.hide()), wait);
  };
  Promise.all([startupAccounts, startupPrefs]).then(([r, p]) => {
    const a = r.ok && r.result.find(x => x.user === me);
    if (!a && !me) { launchScreen.hide(); return; }
    const u = a ? { n: a.name, c: AVC[a.color % AVC.length], pin: a.has_pin ? '****' : '', user: a.user,
      guest: !!a.guest, admin: !!a.admin } : { n: me === 'guest' ? 'Guest' : me, c: AVC[0], user: me, guest: me === 'guest' };
    users.splice(0, users.length, u);
    if (p.bootMode) S.bootMode = p.bootMode;
    if (WIN) { cu = u; return; }  // no welcome animation inside an app window
    showHomeProfile(u.n, a?.photo, u.c);
    login(u);
    // With separate sessions the sign-in script already started the chosen mode.
    if (!quietReload && (S.bootMode === 'PC Mode' || (S.bootMode === 'Last used' && p.lastMode === 'pc'))) SESSION_KIND.then(k => { if (!k) U.pcMode(); });
  });

  // "console" (lean Console Mode session), "pc" (Plasma: this page only offers to switch) or
  // "" (the old single session, Console Mode as a window over Plasma).
  window.uraxSessionKind = SESSION_KIND;
  // The console's own PIN screen (after a restart from Console Mode) checks the PIN with the
  // accounts service, like the sign-in screen; the design compared it inside the page.
  pDigit = function (d) {
    if (pbuf.length >= 4) return;
    pbuf += d;
    pDraw();
    if (pbuf.length < 4) return;
    U.svc('accounts', { op: 'verify_pin', user: pfor.user, pin: pbuf }).then(r => {
      const res = (r.ok && r.result) || {};
      if (res.ok) { login(pfor); return; }
      window.uraxCommon.wrong($('#pm'), res.locked_for > 0 ? 'Too many tries. Wait ' + res.locked_for + ' s' : 'Wrong PIN');
      $('#pd').classList.remove('shk'); void $('#pd').offsetWidth; $('#pd').classList.add('shk');
      pbuf = ''; setTimeout(pDraw, 350);
    });
  };

  // Switch user = sign out; greetd shows the profile picker again. Open apps close (owner
  // decision: PS4-style switching, not fast user switching).
  switchUser = function () {
    dgOpen({ t: 'Switch user', x: 'Open apps and games will close.', btns: [
      { t: 'Switch user', f() { dgClose(); window.uraxCommon.power.signOut(); } },
      { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
  };

  // Start in Console Mode, PC Mode, or whichever was used last (Settings › Accounts).
  const pref = (k, v) => U.svc('session', { op: 'prefs-set', key: k, value: v });
  startupPrefs.then(() => {
    let seen = S.bootMode;
    setInterval(() => { if (S.bootMode !== seen) { seen = S.bootMode; pref('bootMode', seen); } }, 1000);
  });
  if (!WIN) document.addEventListener('visibilitychange', () => { if (!document.hidden) { SESSION_KIND.then(k => { if (!k) pref('lastMode', 'console'); }); consoleApps(false); } });
  // Apps and games started here open full screen, like on a console (not as desktop windows).
  let consoleAppsOn = null;
  function consoleApps(on) {
    if (WIN || consoleAppsOn === on) return;
    consoleAppsOn = on;
    U.svc('session', { op: 'console-apps', on });
  }
  consoleApps(false);

  // 2) Real launches. Built-ins (Gallery, Library, PC Mode) stay inside the UI.
  let steamClient = null;
  const run = (name, exec, again) => {
    // A PS4 game that is already running: bring its window back (shadPS4 runs one game; a second
    // start used to open a second copy, and the installer now refuses one, which left a black screen).
    if (!again && /--launch-ps4 /.test(exec)) {
      // Match this game's title ID in the window title (shadPS4 shows it there): another PS4
      // game in front must not be raised under this game's name (Codex audit #4).
      const tid = (exec.match(/--launch-ps4 ([A-Z]{4}\d{5})/) || [])[1];
      U.windows(list => {
        const ps4 = (Array.isArray(list) ? list : []).filter(w => /shadps4/i.test((w.app || '') + ' ' + (w.title || '')));
        const mine = ps4.find(w => tid && (w.title || '').includes(tid));
        const other = ps4.find(w => /[A-Z]{4}\d{5}/.test(w.title || '') && !(tid && (w.title || '').includes(tid)));
        if (mine || (ps4.length && !other)) { toast('Back to ' + name); window.uxRaise((mine || ps4[0]).app); }
        else if (other) toast('Another PS4 game is running. Close it first (Quick Menu > Close app)');
        else run(name, exec, true);
      });
      return;
    }
    const steamGame = exec.match(/^steam (steam:\/\/rungameid\/\d+)$/);
    toast('Starting ' + name + '…');
    // Each console launch arms a fresh one-minute full-screen window watcher (Console Mode only).
    consoleAppsOn = null; consoleApps(true);
    clearTimeout(run.off); run.off = setTimeout(() => consoleApps(false), 60000);
    U.launch(steamGame && steamClient ? steamClient.game + ' ' + steamGame[1] : exec);
  };
  const _launch = launch;
  launch = function (i, obj) {
    const a = obj || apps[i];
    if (a && a.exec) { run(a.n, a.exec); return; }
    return _launch(i, obj);
  };
  // The sign-in screen looks like the mode used last: report Console Mode whenever it shows.
  const reportMode = () => { if (!WIN && !document.hidden) U.svc('accounts', { op: 'set_mode', mode: 'console' }); };
  document.addEventListener('visibilitychange', reportMode);
  setTimeout(reportMode, 3000);
  if (!WIN) pcOpen = function () { qpClose(); toast('Switching to PC Mode'); pref('lastMode', 'pc'); consoleApps(false); U.pcMode(); };
  libRun = function (it) {
    if (it.exec) { libClose(); run(it.n, it.exec); return; }
    toast(it.n + ' is not installed');
  };
  const _libCov = libCov;
  libCov = function (it) {
    if (it.sid) return "center/cover no-repeat url('" + steamArt(it.sid, 'library_600x900.jpg') + "'),linear-gradient(160deg," + it.c[0] + ',' + it.c[1] + ')';
    if (it.icon) return 'center/54% auto no-repeat url("' + it.icon + '"),linear-gradient(160deg,' + it.c[0] + ',' + it.c[1] + ')';
    return _libCov(it);
  };

  const _libGlyph = libGlyph;
  libGlyph = it => it.sid || it.icon ? '' : _libGlyph(it);

  const _artBg = artBg;
  artBg = a => a.icon ? 'center/59% auto no-repeat url("' + a.icon + '"),linear-gradient(135deg,' + a.c[0] + ',' + a.c[1] + ')' : _artBg(a);

  const power = window.uraxCommon.power;
  const quickPower = QRALL.find(item => item.t === 'Power');
  Object.defineProperty(quickPower, 's', { get: () => [
    { n: 'Rest mode', f() { restEnter(); } },
    { n: 'Switch user', f() { switchUser(); } },
    { n: power.ps4 ? 'Restart UraxOS' : 'Restart', f() { qpClose(); power.restart(); } },
    { n: 'Shut down', f() { window.uraxCommon.power.shutdown(); } },
    ...(power.ps4 ? [{ n: 'Reboot', cls: 'ux-reboot', f() { qpClose(); power.reboot(); } }] : [])
  ] });

  // 4) Home tiles and Library from the installed apps and Steam games.
  const PAL = [['#4FB3F6', '#1d3a6a'], ['#e8503a', '#3a0f14'], ['#7cc86a', '#2b6a3a'], ['#e86aa8', '#5a2a7a'], ['#ffb04f', '#3a2a1a']];
  // Drop the design's sample games, apps and pictures right away, so nothing fake shows while
  // the real lists load (or if one of them fails): Home keeps only the built-in tiles.
  // The design's Steam/Brave tiles stay as templates (look only) for the real apps below.
  const TPL = apps.slice();
  apps.splice(0, apps.length, ...apps.filter(a => ['gallery', 'lib', 'pc'].includes(a.i)));
  track.innerHTML = '';
  apps.forEach(mkTile);
  go(Math.min(1, apps.length - 1), true);
  LIB.splice(0, LIB.length);
  GAL.splice(0, GAL.length);
  // Library > Add app: the real app store instead of the design's sample list.
  libAddApp = () => U.launch('urax-shell --window store');
  let appsSig = '';
  const openSteamPage = uri => {
    if (!steamClient) { toast('Steam is not installed'); return; }
    U.launch(steamClient.exec + ' ' + uri);
  };
  function applyApps(list, force = false) {
    if (!Array.isArray(list)) return;
    // Apps installed later (first-boot Flathub apps, the store) show up without signing out.
    const sig = JSON.stringify(list.map(x => [x.exec, x.n, x.icon]));
    if (!force && sig === appsSig) return;
    const first = !appsSig;
    appsSig = sig;
    steamClient = window.uraxCommon.steamClient(list);
    const keep = apps[idx] && apps[idx].n;
    const items = list.map((x, k) => ({
      n: x.n, k: x.k, src: x.src, exec: x.exec,
      sid: x.sid, icon: x.icon, inst: 1, last: 0, hrs: 0, gb: x.gb || 0,
      key: x.exec && (x.exec.startsWith('firefox') || x.exec.includes('org.mozilla.firefox')) ? 'web' : (x.k === 'game' ? 'game' : undefined),
      c: PAL[k % PAL.length]
    }));
    LIB.splice(0, LIB.length, ...items);
    // Favorites and "Pin to Home" are kept per profile.
    LIB.forEach(it => { const id = it.exec || it.n; if (HOMEPINS.some(p => p.exec === it.exec)) it.pin = 1; if (FAVS.includes(id)) it.fav = 1; });

    const by = n => list.find(x => x.exec && x.exec.split(' ')[0] === n);
    const tiles = [TPL.find(a => a.i === 'gallery')];
    // The two most recently played Steam games, like a PS5 Home row.
    const played = sid => { const x = LIBX.steam.find(g => g.sid === sid); return x ? x.lastPlayed || 0 : 0; };
    list.filter(x => x.src === 'steam').sort((a, b) => played(b.sid) - played(a.sid)).slice(0, 2).forEach((g, k) => {
      const key = 'st' + g.sid;
      ART[key] = { t: steamArt(g.sid, 'header.jpg'), b: steamArt(g.sid, 'library_hero.jpg') };
      tiles.push({ n: g.n, s: 'From Steam', exec: g.exec, i: key, c: PAL[k], bg: 'linear-gradient(160deg,#162536,#0B1220 75%)' });
    });
    const steam = TPL.find(a => a.i === 'steam');
    // No games yet: a clear next step instead of an empty Home.
    if (!list.some(x => x.k === 'game')) {
      tiles.push(Object.assign({}, steamClient ? steam : TPL.find(a => a.i === 'lib'), {
        n: 'Add games', s: steamClient ? 'Sign in to Steam to get your games' : 'Get games in the Urax Store',
        exec: steamClient?.console || 'urax-shell --window store', icon: steamClient?.icon }));
    }
    if (steamClient) tiles.push(Object.assign({}, steam, { exec: steamClient.console, icon: steamClient.icon }));
    const brave = list.find(x => (x.exec || '').includes('com.brave.Browser'));
    const ff = by('firefox') || list.find(x => (x.exec || '').includes('org.mozilla.firefox'));  // RPM or Flatpak
    if (brave) tiles.push(Object.assign({}, TPL.find(a => a.i === 'brave') || { n: 'Brave', s: 'Web browser', i: 'web', c: ['#fb542b', '#7a1f0f'] }, { exec: brave.exec, icon: brave.icon }));
    else if (ff) tiles.push({ n: 'Firefox', s: 'Web browser', exec: ff.exec, i: 'web', icon: ff.icon, c: ['#ff7a3d', '#7a2a8a'], bg: 'radial-gradient(70% 60% at 70% 30%,#ff7a3d55,transparent 70%),linear-gradient(160deg,#2a1430,#0b0d14 75%)' });
    const fm = by('dolphin');
    if (fm) tiles.push({ n: 'Files', s: 'Your files', exec: 'urax-shell --window files', i: 'files', c: ['#4FB3F6', '#1d5a8a'], bg: 'radial-gradient(70% 60% at 50% 30%,#4FB3F655,transparent 70%),linear-gradient(160deg,#10243a,#0b0d14 75%)' });
    // Apps and games pinned to Home from the Library (only those still installed).
    HOMEPINS.filter(p => list.some(x => x.exec === p.exec) && !tiles.some(t => t && t.exec === p.exec)).forEach((p, k) => {
      tiles.push({ n: p.n, s: isPs4Exec(p.exec) ? 'PS4 game' : p.game ? 'From Library' : 'App', exec: p.exec, icon: list.find(x => x.exec === p.exec)?.icon,
        i: p.sid ? 'st' + p.sid : (p.key || 'game'), c: PAL[(k + 3) % PAL.length],
        bg: 'radial-gradient(70% 60% at 50% 30%,' + PAL[(k + 3) % PAL.length][0] + '66,transparent 70%),linear-gradient(160deg,' + PAL[(k + 3) % PAL.length][1] + ',#0b0d14 80%)' });
    });
    tiles.push(TPL.find(a => a.i === 'lib'), TPL.find(a => a.i === 'pc'));
    apps.splice(0, apps.length, ...tiles.filter(Boolean));
    track.innerHTML = '';
    apps.forEach(mkTile);
    const k = first ? -1 : apps.findIndex(a => a.n === keep);  // stay on the same tile
    go(k >= 0 ? k : Math.min(1, apps.length - 1), true);
  }
  let HOMEPINS = [], FAVS = [];
  // PS4 games (svc/installer --launch-ps4): games, also when pinned before they were marked so.
  function isPs4Exec(exec) { return /--launch-ps4 /.test(exec || ''); }
  U.svc('session', { op: 'prefs-get' }).then(r => {
    const p = (r.ok && r.result) || {};
    HOMEPINS = Array.isArray(p.homePins) ? p.homePins : [];
    FAVS = Array.isArray(p.libFav) ? p.libFav : [];
    window.uraxCommon.catalogApps(applyApps);
  });
  setInterval(() => { if (!appOpen && !document.hidden) window.uraxCommon.catalogApps(applyApps); }, 30000);
  if (!WIN) {
    libPin = function (it) {
      if (it.pin) { toast('Already pinned to Home'); return; }
      if (!it.exec) { toast('This one cannot be pinned'); return; }
      it.pin = 1;
      HOMEPINS.push({ n: it.n, exec: it.exec, sid: it.sid || null, key: it.key || null, game: it.k === 'game' || isPs4Exec(it.exec) });
      pref('homePins', HOMEPINS);
      toast('Pinned “' + it.n + '” to Home');
      window.uraxCommon.catalogApps(list => applyApps(list, true));
      libDetDraw();
    };
    // The design's Favorite button only changes the item in memory: save the set when it changes.
    let favKey = '';
    setInterval(() => {
      const now = LIB.filter(it => it.fav).map(it => it.exec || it.n).sort().join('|');
      if (now === favKey) return;
      if (favKey || now) { FAVS = now ? now.split('|') : []; pref('libFav', FAVS); }
      favKey = now;
    }, 1500);
  }

  // 5) Gallery from ~/Pictures/Screenshots; screenshots are real files.
  function addPic(p, front) {
    GSRC.push(fileUrl(p.path));
    const it = { id: ++gseq, t: 'img', g: 'Screenshots', m: Math.max(0, Math.round((Date.now() - p.mtime) / 60000)), s: GSRC.length - 1, file: p.path };
    front ? GAL.unshift(it) : GAL.push(it);
  }
  U.pictures(list => {
    GAL.splice(0, GAL.length);
    (list || []).forEach(p => addPic(p));
  });
  // Item options on a picture/clip: real actions on the real file (the design only simulated
  // wallpaper, sharing, USB copy, trimming and deleting).
  const safe = window.uraxCommon.safe, safeN = d => Object.assign({}, d, { n: safe(d.n) });
  const shq = f => "'" + String(f).replace(/'/g, "'\\''") + "'";  // shell-quote a path
  gMenuItems = function () {
    const it = gvList[gv];
    if (!it || !it.file) return [{ t: 'Back', dn: 1, f() { gMenuClose(); } }];
    return [
      ...(it.t === 'img' ? [{ t: 'Set as wallpaper', f() { pref('wallpaper', it.file).then(() => toast('Wallpaper changed')); gMenuClose(); } }] : []),
      { t: 'Show in Files', f() { gMenuClose(); U.launch('urax-shell --window files ' + shq(it.file.split('/').slice(0, -1).join('/'))); } },
      { t: gdel ? 'Press again to delete' : 'Delete', dn: 1, f() {
        if (!gdel) { gdel = true; gMenuDraw(); return; }
        U.svc('media', { op: 'trash', path: it.file }).then(r => { if (r.ok) gDelete(); else { toast(r.error); gMenuClose(); } });
      } },
      { t: 'Back', dn: 1, f() { gMenuClose(); } }];
  };
  // Alt+F4 or a window-close request in Console Mode asks first (the design powered off at once).
  if (!WIN) U.onAltF4(() => {
    if (typeof pcOn !== 'undefined' && pcOn && pcAct) { pcCloseWin(pcAct); return; }
    dgOpen({ t: 'Power', x: 'What do you want to do?', list: true, btns: [
      { t: 'Rest mode', f() { dgClose(); restEnter(); } },
      { t: power.ps4 ? 'Restart UraxOS' : 'Restart', f() { dgClose(); power.restart(); } },
      { t: 'Shut down', f() { dgClose(); window.uraxCommon.power.shutdown(); } },
      ...(power.ps4 ? [{ t: 'Reboot', danger: true, f() { dgClose(); power.reboot(); } }] : []),
      { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
  });
  // An app or game that could not start says so (the Console used to come back silently).
  if (U.onLaunchFailed) U.onLaunchFailed(what => toast('Could not start ' + (what || 'the app') + '. It may not be installed'));
  // The first connected controller drives the UI (the design used slot 0 only, so a second
  // pad stopped working when the first one was switched off).
  const _getPad = getPad;
  getPad = function () {
    // Real game pads only (motion sensors and touchpads of some pads show up as extra devices).
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected && p.buttons.length >= 10) : [];
    return pads[0] || _getPad();
  };
  const padName = id => /054c|sony|wireless controller|dualsense|dualshock/i.test(id) ? 'PlayStation controller'
    : /045e|xbox|x-box/i.test(id) ? 'Xbox controller' : /057e|nintendo|pro controller/i.test(id) ? 'Nintendo controller' : 'Controller';
  if (!WIN) {
    addEventListener('gamepadconnected', e => toast(padName(e.gamepad.id) + ' connected'));
    addEventListener('gamepaddisconnected', e => toast(padName(e.gamepad.id) + ' disconnected'));
  }
  galAddShot = function () {
    U.screenshot(path => { if (path) addPic({ path, mtime: Date.now() }, true); else toast('Screenshot failed'); });
  };

  // 6) Volume, Wi-Fi radio and Bluetooth follow the UI switches.
  let last = { vol, wifi, bt };
  setInterval(() => {
    if (vol !== last.vol) U.setVolume(vol);
    if (wifi !== last.wifi) U.setWifi(wifi);
    if (bt !== last.bt) U.setBt(bt);
    last = { vol, wifi, bt };
  }, 400);
  window.uxSyncVolume = v => {
    if (typeof v === 'number' && v >= 0) { vol = v; last.vol = v; }
  };
  U.volume(window.uxSyncVolume);

  // 7) Real Wi-Fi networks (NetworkManager).
  function loadNets(done, rescan) {
    U.net(o => {
      if (!o || !Array.isArray(o.nets)) return done && done();
      WIFI.nets = o.nets.map(n => Object.assign({}, n, { raw: n.s, s: safe(n.s) }));
      WIFI.cur = o.current ? safe(o.current) : null;
      if (o.wired === 'connected' || o.current) { wifi = true; last.wifi = true; }
      stat();
      done && done();
    }, rescan);
  }
  loadNets();
  wifiScan = function () {
    WIFI.scan = true; sDraw();
    loadNets(() => { WIFI.scan = false; if (setOpen) sDraw(); }, true);
  };
  function connect(n, pw) {
    toast('Connecting to ' + n.s + '…');
    U.wifiConnect(n.raw || n.s, pw, r => {
      if (r === 'ok') { WIFI.cur = n.s; n.saved = 1; wifi = true; stat(); toast('Connected to ' + n.s); }
      else { n.saved = 0; toast(r && r !== 'fail' ? r + ' • ' + n.s : 'Could not connect to ' + n.s); }
      if (setOpen) sDraw();
    });
  }
  // 8) Bluetooth devices (bluetoothctl through svc/devices).
  const dev = (op, x) => U.svc('devices', Object.assign({ op }, x || {}));
  let btAdapter = null;
  const readBtAdapter = () => dev('bt-state').then(r => {
    if (!r.ok) return;
    const different = JSON.stringify(btAdapter) !== JSON.stringify(r.result);
    btAdapter = r.result;
    if (different) {
      bt = last.bt = !!btAdapter.on;
      stat();
      redraw();
    }
  });
  const originalBtRows = btRows;
  btRows = function () {
    if (btAdapter && !btAdapter.adapter) return [inf('Status', btAdapter.error || 'Linux did not detect a Bluetooth adapter')];
    const rows = originalBtRows();
    if (bt && btAdapter?.adapter) {
      rows.push(ac(btAdapter.visible ? 'Hide this device' : 'Make discoverable for 2 minutes', () => {
        dev('bt-visible', { on: !btAdapter.visible }).then(r => {
          if (!r.ok) toast(r.error || 'Could not change Bluetooth visibility');
          readBtAdapter();
        });
      }));
    }
    return rows;
  };
  function loadBt() {
    return dev('bt-list').then(r => {
      if (!r.ok) return;
      const paired = r.result.map(safeN);
      if (JSON.stringify(paired) === JSON.stringify(BTD.paired)) return;
      BTD.paired = paired;
      redraw();
    });
  }
  loadBt();
  setInterval(loadBt, 30000);
  // The switches start at the real state (the design always showed Bluetooth on).
  readBtAdapter();
  setInterval(() => { if (setOpen || (WIN && pcSetW)) readBtAdapter(); }, 5000);
  btScan = function () {
    if (BTD.scan) return;
    BTD.scan = true; redraw();
    dev('bt-scan').then(r => {
      BTD.scan = false; sAnim = 1;
      BTD.found = r.ok ? r.result.map(safeN) : [];
      if (!r.ok) toast(r.error || 'Bluetooth scan failed');
      else if (!BTD.found.length) toast('No devices found. Put the controller or phone in pairing mode.');
      redraw();
    });
  };
  btDev = function (d) {
    const act = async (op, msg, done) => {
      dgClose();
      toast(msg + '…');
      const r = await dev(op, { mac: d.mac });
      toast(r.audioError || (r.ok ? done : r.error || 'Could not reach ' + d.n));
      loadBt();
      if (d.ty === 'audio') loadAud();
    };
    const charge = d.bat != null ? ' • battery ' + d.bat + '%' : d.ty === 'audio' ? ' • Battery level unavailable' : '';
    dgOpen({ t: d.n, x: d.on ? 'Connected' + charge : 'Not connected', btns: () => [
      ...(d.on && d.ty === 'audio' ? [{ t: 'Use for audio', f() { act('bt-audio', 'Switching audio output', 'Audio output switched to ' + d.n); } }] : []),
      { t: d.on ? 'Disconnect' : 'Connect', f() { act(d.on ? 'bt-disconnect' : 'bt-connect', d.on ? 'Disconnecting' : 'Connecting', d.n + (d.on ? ' disconnected' : ' connected')); } },
      { t: 'Forget device', dn: 1, f() { dgClose(); dev('bt-forget', { mac: d.mac }).then(() => { toast('Forgot ' + d.n); loadBt(); }); } },
      { t: 'Close', dn: 1, f() { dgClose(); } }] });
  };
  btPair = function (d) {
    toast('Pairing with ' + d.n + '…');
    dev('bt-pair', { mac: d.mac }).then(r => {
      toast(r.audioError || (r.ok ? d.n + ' is ready' : 'Pairing failed. Put ' + d.n + ' in pairing mode and try again'));
      BTD.found = BTD.found.filter(x => x.mac !== d.mac);
      loadBt();
      if (d.ty === 'audio') loadAud();
    });
  };

  // 9) Light bar: the profile's color, or the color of the app/game being played.
  function lightbar(c) { if (c) dev('lightbar', { color: S.lb === 'Off' ? '#000000' : c }); }
  const profileColor = () => (users[0] && users[0].c && users[0].c[0]) || '#4FB3F6';
  setTimeout(() => lightbar(profileColor()), 4000);
  const _launch2 = launch;
  launch = function (i, obj) {
    const a = obj || apps[i];
    if (S.lb === 'Follow the game' && a && a.c) lightbar(a.c[0]);
    return _launch2(i, obj);
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lightbar(profileColor()); });
  let lbSeen = S.lb;
  setInterval(() => { if (S.lb !== lbSeen) { lbSeen = S.lb; lightbar(profileColor()); } }, 1000);

  // 10) Real notifications and 11) the camera/microphone indicator: shared with PC Mode.
  const nsvc = window.uraxCommon.nsvc;
  if (!WIN) {
    const notify = window.uraxCommon;
    const panel = $('#qs');
    let tab = 0, selected = 0;
    const isNotifications = () => qpo && pf && QR[pr]?.id === 'notifications';
    const canControlNotifications = () => isNotifications() && !dgOn && !kbOn && !restOn && !nMode;
    document.head.insertAdjacentHTML('beforeend', '<style>' +
      '.ux-notification-tabs{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 0 16px}.ux-notification-tabs button{border:1px solid #50647a;background:#19283a;color:#e8f1fb;border-radius:8px;padding:12px;font:inherit;font-size:23px}.ux-notification-tabs button[aria-selected=true]{background:#72def0;color:#091a21}' +
      '.ux-notification-list{max-height:640px;overflow:auto;overscroll-behavior:contain;padding:4px 8px 8px 4px;scrollbar-width:thin}.ux-notification-list .qr{height:auto;min-height:64px;margin-bottom:6px}.ux-notification-list .nt2{min-width:0;overflow-wrap:anywhere}.ux-notification-list .nt2 em{white-space:normal}.ux-notification-list .nrow{align-items:center}.ux-approval-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px}.ux-notification-list .fc .uxbtn{color:#0a1b27;border:1px solid #245968}.ux-approval-actions .uxbtn:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
      '.ux-notification-footer{display:flex;justify-content:flex-end;padding-top:12px}.ux-notification-footer button{font-size:22px}.ux-notification-footer button:disabled{opacity:.55;cursor:default}' +
      '</style>');

    function rows() {
      return [...panel.querySelectorAll('.ux-notification-list .qr[data-selectable]')];
    }
    function focusNotification(scroll) {
      const list = rows();
      selected = Math.max(0, Math.min(selected, list.length - 1));
      list.forEach((row, index) => row.classList.toggle('fc', index === selected));
      if (scroll) list[selected]?.scrollIntoView({ block: 'nearest' });
    }
    function clearNotificationList() {
      if (nHist.length) notify.clearNotifications();
    }
    function drawNotifications() {
      const previous = panel.querySelector('.ux-notification-list');
      const scroll = previous?.scrollTop || 0;
      const previousId = previous?.querySelector('.fc')?.dataset.notificationId;
      const tabs = document.createElement('div');
      tabs.className = 'ux-notification-tabs';
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', 'Notification center');
      ['Notifications', 'Settings'].forEach((title, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = title;
        button.id = 'ux-notification-tab-' + index;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-selected', String(tab === index));
        button.setAttribute('aria-controls', 'ux-notification-panel');
        button.onclick = () => switchNotificationTab(index);
        tabs.append(button);
      });
      const list = document.createElement('div');
      list.className = 'ux-notification-list';
      list.id = 'ux-notification-panel';
      list.setAttribute('role', 'tabpanel');
      list.setAttribute('aria-labelledby', 'ux-notification-tab-' + tab);
      if (tab === 1) {
        for (const [title, key] of [['Show notifications', 'notif'], ['Do not disturb', 'dnd']]) {
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'qr';
          row.dataset.selectable = '';
          row.textContent = title + ' · ' + (S[key] ? 'On' : 'Off');
          row.onclick = () => { S[key] = !S[key]; drawNotifications(); };
          list.append(row);
        }
      } else if (!nHist.length) {
        const empty = document.createElement('div');
        empty.className = 'qr';
        empty.textContent = 'No notifications';
        list.append(empty);
      } else {
        for (const item of nHist) {
          item.seen = true;
          const row = document.createElement('div');
          row.className = 'qr nrow';
          row.dataset.selectable = '';
          row.dataset.notificationId = String(item.id);
          const text = document.createElement('div');
          text.className = 'nt2';
          text.innerHTML = '<b>' + item.t + '</b><em>' + item.x + '</em>';
          if (item.request) text.append(notify.approvalButtons(item));
          row.append(text);
          row.onclick = () => {
            selected = rows().indexOf(row);
            focusNotification(false);
            if (item.request) row.querySelector('button')?.focus();
            else item.open?.();
          };
          list.append(row);
        }
      }
      panel.replaceChildren(tabs, list);
      if (tab === 0) {
        const footer = document.createElement('div');
        footer.className = 'ux-notification-footer';
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'uxbtn';
        clear.innerHTML = '<span aria-hidden="true">△</span> Clear';
        clear.disabled = !nHist.length;
        clear.onclick = clearNotificationList;
        footer.append(clear);
        panel.append(footer);
      }
      if (previousId) {
        const index = rows().findIndex(row => row.dataset.notificationId === previousId);
        if (index >= 0) selected = index;
      }
      list.scrollTop = scroll;
      qpDraw();
      focusNotification(false);
    }
    function switchNotificationTab(next) {
      if (tab === next) return;
      tab = next;
      selected = 0;
      panel.querySelector('.ux-notification-list')?.scrollTo(0, 0);
      drawNotifications();
    }
    const originalDraw = qsDraw;
    qsDraw = function (animate) {
      if (isNotifications()) { tab = 0; selected = 0; drawNotifications(); }
      else originalDraw(animate);
    };
    const originalNav = qNav;
    qNav = function (dx, dy) {
      if (!canControlNotifications()) return originalNav(dx, dy);
      const active = document.activeElement;
      if (dy) {
        active?.blur();
        selected += dy;
        focusNotification(true);
      } else if (dx < 0) originalNav(dx, dy);
    };
    const originalOK = qOk;
    qOk = function () {
      if (!isNotifications()) return originalOK();
      const row = rows()[selected];
      const active = document.activeElement;
      if (row?.contains(active) && active?.closest('.ux-approval-actions')) active.click();
      else row?.click();
    };
    const originalLibraryTabs = libTabStep, originalGalleryTabs = gTabStep;
    libTabStep = step => { if (!isNotifications()) originalLibraryTabs(step); };
    gTabStep = step => { if (!isNotifications()) originalGalleryTabs(step); };
    addEventListener('urax-notifications-changed', () => { if (isNotifications()) drawNotifications(); });
    addEventListener('urax-open-notifications', () => {
      if (!qpo) qpOpen();
      const index = QR.findIndex(row => row.id === 'notifications');
      if (index < 0) return;
      pr = index;
      pf = 1;
      qsDraw(false);
      qpDraw();
    });
    addEventListener('keydown', event => {
      if (!canControlNotifications()) return;
      const { key } = event;
      if (!['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', '[', ']', 'Delete'].includes(key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (key === 'ArrowUp' || key === 'ArrowDown') qNav(0, key === 'ArrowUp' ? -1 : 1);
      else if (key === 'PageUp' || key === 'PageDown') qNav(0, key === 'PageUp' ? -6 : 6);
      else if (!event.repeat && key === 'Delete') clearNotificationList();
      else if (!event.repeat) switchNotificationTab(key === '[' ? 0 : 1);
    }, true);
    let pressed = [];
    function notificationPad() {
      const buttons = getPad()?.buttons;
      const next = [3, 4, 5].map(index => !!buttons?.[index]?.pressed);
      if (canControlNotifications()) {
        if (next[0] && !pressed[0]) clearNotificationList();
        if (next[1] && !pressed[1]) switchNotificationTab(0);
        if (next[2] && !pressed[2]) switchNotificationTab(1);
      }
      pressed = next;
      requestAnimationFrame(notificationPad);
    }
    requestAnimationFrame(notificationPad);
    notify.notifications();
  }
  window.uraxCommon.privacy(stage, 'left:56px;top:118px;font-size:22px');  // console scale (1920x1080 stage)

  // 12) What's new after a system update: stays until OK; More shows the full list.
  setTimeout(() => nsvc('whatsnew').then(r => {
    const w = r.ok && r.result;
    if (!w || w.seen || !w.version || !w.changelog) return;
    const lines = w.changelog.split('\n').filter(l => l.trim());
    const seen = () => nsvc('whatsnew-seen');
    const full = () => dgOpen({ t: "What's new in " + w.version, x: lines.map(l => l.replace(/^[-*]\s*/, '• ')).join('\n'), btns: [{ t: 'OK', f() { dgClose(); seen(); } }] });
    nNotify({ app: 'System', ty: 'sys', t: 'UraxOS updated to ' + w.version, x: lines.slice(0, 2).map(l => l.replace(/^[-*]\s*/, '')).join(' • '), sticky: 1,
      open: () => dgOpen({ t: 'UraxOS ' + w.version, x: lines.slice(0, 3).map(l => l.replace(/^[-*]\s*/, '• ')).join('\n'), btns: [
        { t: 'OK', f() { dgClose(); seen(); } },
        { t: 'More', f() { dgClose(); full(); } }] }) });
  }), 6000);

  // 13) Settings backed by the real system (svc/settings).
  const st = (op, x) => U.svc('settings', Object.assign({ op }, x || {}));
  const cat = n => SC.find(c => c.n === n);
  // watch: react to the user changing a row; put: change a value from the system without
  // triggering the watcher (otherwise reading the display mode would 'change' it).
  const W = {};
  // Switches whose change takes time (a service, an administrator step) spin and stay locked
  // until the work ends (owner decision 2026-12-10). Keyed by setting key, or by row title.
  const BUSY = new Set();
  const busyRun = (id, p) => {
    BUSY.add(id); redraw();
    const done = () => { BUSY.delete(id); redraw(); };
    Promise.resolve(p).then(done, done);
    setTimeout(done, 180000);  // never locked for good
    return p;
  };
  window.uxTgBusy = r => BUSY.has(r.k || r.t) || BUSY.has(r.t);
  window.uxTgRun = (r, p) => busyRun(r.k || r.t, p);
  const watch = (k, f) => { const w = W[k] = W[k] || { v: S[k], fs: [] }; w.fs.push(f); if (w.fs.length > 1) return;
    setInterval(() => { if (S[k] !== w.v) { const old = w.v; w.v = S[k];
      const ps = w.fs.map(g => g(w.v, old)).filter(p => p && typeof p.then === 'function');
      if (ps.length) busyRun(k, Promise.allSettled(ps)); } }, 700); };
  window.uxBusyRun = busyRun;
  const put = o => Object.entries(o).forEach(([k, v]) => { S[k] = v; if (W[k]) W[k].v = v; });
  st('nightlight-get').then(r => { if (r.ok) put({ night: !!r.result.on }); });
  st('brightness-get').then(r => { if (r.ok && r.result.pct != null) put({ br: r.result.pct }); });
  const redraw = () => { if (WIN && pcSetW) pcSetRender(); else if (setOpen) sDraw(); };
  Object.assign(S, { shareType: 'Standard', shotFmt: 'JPG', capMic: true, capConfirm: true, vrr: false, night: false, mic: '', micv: 80, tz: '', cal: 'Gregorian', pcity: 'Riyadh', pnotif: true });

  // Per-profile choices that are not system settings live in the profile's prefs.
  const KEEP = ['cal', 'pcity', 'pnotif', 'lb', 'notif', 'dnd', 't24', 'theme', 'font', 'contrast', 'motion', 'tbal', 'lang',
    'uis', 'rumble', 'sens', 'sleep', 'off', 'proton', 'dlrest', 'autolog', 'preset', 'replay', 'padswap',
    'shareType', 'shotFmt', 'capMic', 'capConfirm'];
  U.svc('session', { op: 'prefs-get' }).then(r => {
    const p = (r.ok && r.result) || {};
    KEEP.forEach(k => { if (k in p) put({ [k]: p[k] }); });
    if (typeof applyS === 'function') applyS();
    KEEP.forEach(k => watch(k, v => pref(k, v)));
    // Rest mode and auto power-off are Plasma power settings: apply what the profile chose
    // (also at sign-in, through Console Mode) and follow changes.
    const idle = () => st('power-idle', { rest: S.sleep, off: S.off });
    if (U.mode() === 'console') idle();
    watch('sleep', idle);
    watch('off', idle);
    // Auto sign-in is kept by the account service (the sign-in screen cannot read prefs).
    const autolog = (v, said) => U.svc('accounts', { op: 'set_autolog', on: !!v }).then(r => {
      if (said && v && r.ok && r.result && !r.result.possible) toast('Auto sign-in works only for a profile without a PIN or password');
    });
    if (U.mode() === 'console') autolog(S.autolog, false);
    watch('autolog', v => autolog(v, true));
    // Console Mode and the PC Mode Settings window share these choices: when this page comes
    // back to the front, take what the other one changed meanwhile.
    const refresh = () => U.svc('session', { op: 'prefs-get' }).then(r => {
      const p = (r.ok && r.result) || {};
      const diff = KEEP.filter(k => k in p && JSON.stringify(p[k]) !== JSON.stringify(S[k]));
      if (!diff.length) return;
      diff.forEach(k => put({ [k]: p[k] }));
      if (diff.includes('lang') && window.uraxI18n) window.uraxI18n.setLang(S.lang !== 'English');
      if (typeof applyS === 'function') applyS();
      redraw();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    addEventListener('focus', refresh);
    // Arabic: this page now, and the profile's Linux apps from the next sign-in.
    watch('lang', v => { const ar = v !== 'English'; window.uraxI18n && window.uraxI18n.setLang(ar); U.svc('session', { op: 'set-locale', ar }); if (ar) toast('العربية: التطبيقات الأخرى تتغير بعد تسجيل الدخول القادم'); });
  });

  // Display: modes, HDR and VRR from KScreen; a change must be confirmed within 15 s.
  let DISP = null;
  function loadDisp() {
    return st('display-get').then(r => {
      if (!r.ok || !r.result.length) return;
      DISP = r.result[0];
      const [res, hz] = DISP.current.split('@');
      put({ res: res.replace('x', '×'), hz: hz + 'Hz', hdr: DISP.hdr, vrr: DISP.vrr });
      redraw();
    });
  }
  loadDisp();
  const modesFor = res => DISP.modes.filter(m => m.startsWith(res.replace('×', 'x') + '@')).map(m => m.split('@')[1] + 'Hz');
  cat('Display').r = () => {
    if (!DISP) return [inf('Display', 'Reading display information…')];
    const res = [...new Set(DISP.modes.map(m => m.split('@')[0].replace('x', '×')))];
    return [se('Resolution', 'res', res), se('Refresh rate', 'hz', modesFor(S.res)), sl('Brightness', 'br'),
      DISP.hdrCapable ? tg('HDR', 'hdr') : inf('HDR', 'Not supported by this display'),
      tg('Variable refresh rate (VRR)', 'vrr'), tg('Night light', 'night')];
  };
  function setMode(prev) {
    const hzs = modesFor(S.res);
    if (!hzs.includes(S.hz)) put({ hz: hzs[0] });
    const mode = S.res.replace('×', 'x') + '@' + parseInt(S.hz, 10);
    st('display-set', { output: DISP.name, mode }).then(r => {
      if (!r.ok) { toast('That display mode did not work'); loadDisp(); return; }
      let left = 15, t;
      const revert = () => { clearInterval(t); dgClose(); st('display-set', { output: DISP.name, mode: prev }).then(loadDisp); };
      dgOpen({ t: 'Keep these display settings?', html: () => 'Going back in ' + left + ' s', btns: [
        { t: 'Keep', f() { clearInterval(t); dgClose(); loadDisp(); } },
        { t: 'Go back', dn: 1, f: revert }] });
      t = setInterval(() => { if (--left <= 0) revert(); else dgDraw(); }, 1000);
    });
  }
  const curMode = () => DISP && DISP.current;
  watch('res', () => DISP && setMode(curMode()));
  watch('hz', () => DISP && setMode(curMode()));
  watch('hdr', v => DISP && st('display-set', { output: DISP.name, hdr: v }));
  watch('vrr', v => DISP && st('display-set', { output: DISP.name, vrr: v }));
  watch('night', v => st('nightlight', { on: v }));
  watch('br', v => st('brightness', { pct: v }).then(r => { if (!r.ok) toast(r.error || 'Brightness is set on the monitor'); }));

  // Sound: outputs, microphone (level + test) and a volume per app.
  let AUD = null;
  function loadAud() {
    return st('audio-get').then(r => {
      if (!r.ok) return;
      AUD = r.result;
      const o = AUD.outputs.find(x => x.default), i = AUD.inputs.find(x => x.default);
      if (o) put({ out: o.n });
      if (i) { put({ mic: i.n }); if (i.vol != null) put({ micv: i.vol }); }
      redraw();
    });
  }
  loadAud();
  function micTest() {
    toast('Speak now… (3 seconds)');
    st('mic-test').then(r => toast(r.ok ? (r.result.level > 5 ? 'Microphone works • level ' + r.result.level + '%' : 'No sound heard. Check the microphone') : 'Microphone test failed'));
  }
  cat('Sound').r = () => {
    if (!AUD) return [inf('Sound', 'Reading audio devices…')];
    const rows = [se('Audio output', 'out', AUD.outputs.map(x => x.n)), sl('Volume', 'vol', () => vol, v => vol = v),
      hd('Microphone'), AUD.inputs.length ? se('Input device', 'mic', AUD.inputs.map(x => x.n)) : inf('Input device', 'None'),
      sl('Microphone level', 'micv'), ac('Test microphone', micTest)];
    if (AUD.apps.length) {
      rows.push(hd('Apps'));
      AUD.apps.forEach(a => rows.push(sl(a.n, 'app' + a.id, () => a.vol, v => { a.vol = v; st('audio-volume', { id: a.id, pct: v }); })));
    }
    rows.push(tg('Interface sounds', 'uis'));
    return rows;
  };
  watch('out', async v => {
    const o = AUD?.outputs.find(x => x.n === v);
    if (!o) return;
    const r = await st('audio-default', { id: o.id, kind: 'output' });
    if (!r.ok) toast(r.error || 'Could not change the audio output');
    loadAud();
  });
  watch('mic', v => { const o = AUD && AUD.inputs.find(x => x.n === v); if (o) st('audio-default', { id: o.id }); });
  watch('micv', v => st('audio-volume', { id: 'mic', pct: v }));
  setInterval(() => { if (setOpen) loadAud(); }, 10000);

  // Power: performance mode = power-profiles-daemon.
  const PERF = { Saver: 'power-saver', Balanced: 'balanced', Performance: 'performance', 'Maximum Performance': 'maximum' };
  let maxPerformance = null;
  function readPower() {
    return st('power-get').then(r => {
      if (!r.ok) return;
      maxPerformance = r.result.maximum || null;
      put({ perf: Object.keys(PERF).find(k => PERF[k] === r.result.profile) || 'Balanced' });
      redraw();
    });
  }
  readPower();
  watch('perf', async value => {
    const reply = await st('power-set', { profile: PERF[value] });
    if (!reply.ok) toast(reply.error || 'Performance mode is not available here');
    readPower();
  });
  const basePower = cat('Power').r;
  cat('Power').r = () => {
    const rows = basePower();
    if (!maxPerformance) return rows;
    const index = rows.findIndex(row => row.k === 'perf');
    if (index < 0) return rows;
    rows[index].o.push('Maximum Performance');
    if (maxPerformance.enabled) {
      const active = [maxPerformance.cpu ? 'CPU' : '', maxPerformance.gpu ? 'GPU' : '',
                      maxPerformance.platform ? 'System performance profile' : ''].filter(Boolean);
      rows.splice(index + 1, 0, inf('Active performance controls', active.join(' · ') || 'Unavailable on this boot'));
    }
    return rows;
  };

  // Storage: real space.
  let STO = null;
  let resumedStorageJob;
  async function resumeStorage() {
    const id = STO?.ps4Growth?.job?.id;
    if (!id || resumedStorageJob === id || !(cu?.admin || U.sys()?.admin)) return;
    resumedStorageJob = id;
    const reply = await st('storage-resume');
    if (!reply.ok) toast(reply.error || 'Could not finish expanding storage');
  }
  const readStorage = () => st('storage').then(r => {
    if (!r.ok) return;
    STO = r.result;
    if (STO.ps4Growth?.ready) resumeStorage();
    redraw();
  });
  Promise.all([startupAccounts, startupPrefs]).then(() => { if (STO?.ps4Growth?.ready) resumeStorage(); });
  readStorage();
  setInterval(() => {
    if (setOpen && SC[sci]?.n === 'Storage and games') readStorage();
  }, 5000);
  function openAddStorage() {
    const info = STO?.ps4Growth;
    if (!info?.internal || !info.supported) {
      dgOpen({ t: 'Add Storage', x: info?.internal ? 'Start UraxOS with the storage-enabled Multiboot first.' :
        'Add Storage requires UraxOS on the internal PS4 drive.', btns: [{ t: 'OK', f: dgClose }] });
      return;
    }
    if (info.job?.state === 'queued' || info.job?.state === 'finishing') {
      dgOpen({ t: 'Add Storage', x: 'An expansion is already in progress or waiting for a Multiboot restart.', btns: [{ t: 'OK', f: dgClose }] });
      return;
    }
    if (!info.maxGB) { toast('There is no space available to add'); return; }
    let submitting = false;
    dgOpen({ t: 'Add Storage', x: 'Enter a whole number from 1 to ' + info.maxGB + ' GB. The space is added on the next Multiboot start and takes about 3 minutes per GB (the PS4 drive is slow to allocate), so 20 GB is about an hour.',
      input: { ph: 'Additional GB' }, btns: [{ t: 'OK', async f() {
        if (submitting) return;
        const value = $('#dgin').value.trim(), gib = Number(value);
        if (!/^\d{1,6}$/.test(value) || !Number.isInteger(gib) || gib < 1 || gib > info.maxGB) {
          toast('Enter a whole number from 1 to ' + info.maxGB + ' GB');
          return;
        }
        submitting = true;
        try {
          const reply = await st('storage-add', { gb: gib });
          if (!reply.ok) { toast(reply.error || 'Could not queue the storage expansion'); return; }
          dgClose();
          toast('Space requested. Restart from PS4 Multiboot to add it.');
          readStorage();
        } finally { submitting = false; }
      } }, { t: 'Cancel', dn: 1, f: dgClose }] });
    $('#dgin')?.setAttribute('inputmode', 'numeric');
  }
  const _sto = cat('Storage and games').r;
  cat('Storage and games').r = () => {
    const rows = _sto();
    rows[0] = inf('Storage', '…');  // never the design's sample "412 / 1000 GB"
    rows[1] = inf('Game library', 'Shared by all profiles');
    if (STO) {
      const g = b => Math.round(b / 1e9), p = Math.round(100 * STO.used / STO.total);
      rows[0] = inf('Storage', g(STO.used) + ' / ' + g(STO.total) + ' GB <span class="sb" style="display:inline-block;width:220px;vertical-align:middle;margin-inline-start:14px"><i style="width:' + p + '%"></i></span>');
      rows[1] = inf('Game library', 'Shared by all profiles');
    }
    if (STO?.ps4Growth) {
      rows.splice(1, 0, ac('Add Storage', openAddStorage));
      const job = STO.ps4Growth.job;
      if (job?.state === 'queued' && STO.ps4Growth.ready) rows.splice(2, 0, inf('Storage expansion', 'Finishing filesystem expansion…'));
      else if (job?.state === 'queued') rows.splice(2, 0, inf('Storage expansion', job.gb + ' GB · waiting for Multiboot restart'),
        ac('Restart to add storage', () => window.uraxCommon.power.reboot()));
      else if (job?.state === 'finishing') rows.splice(2, 0, inf('Storage expansion', job.message || 'Finishing filesystem expansion…'));
      else if (job?.state === 'failed') rows.splice(2, 0, inf('Storage expansion', job.message || 'The expansion could not finish'));
    }
    return rows;
  };

  // Updates: version, check, download, channel, roll back (administrator profile only).
  let UPD = null;
  const readUpdateStatus = () => st('update-status').then(r => {
    if (r.ok) { UPD = r.result; put({ chan: UPD.channel === 'beta' ? 'Beta' : 'Release', autoupd: UPD.auto }); redraw(); }
    if (r.ok && r.result.ps4) st('update', { action: 'undo-info' }).then(u => { ps4Undo = u && u.ok && u.result && u.result.available ? u.result : null; redraw(); }).catch(() => {});
  });
  readUpdateStatus();
  const upd = (action, value, msg) => { toast(msg); return st('update', { action, value }); };
  let ps4Update = null, ps4UpdateBusy = false, ps4RestartReady = false, ps4Undo = null;
  let ps4ApplyProgress = null;
  async function ps4UpdateAction(action) {
    if (ps4UpdateBusy) return;
    ps4UpdateBusy = true;
    ps4ApplyProgress = action === 'apply' ? {} : null;
    if (action === 'apply') launchScreen.show('Updating…');
    let polling = false;
    const timer = action === 'apply' ? setInterval(async () => {
      if (polling) return;
      polling = true;
      try {
        const reply = await U.svc('downloads', { op: 'system-progress' });
        if (ps4ApplyProgress && reply.ok && reply.result) {
          const next = reply.result;
          if (next.pct !== ps4ApplyProgress.pct || next.phase !== ps4ApplyProgress.phase || next.paused !== ps4ApplyProgress.paused) {
            ps4ApplyProgress = next;
            if (next.phase === 'install') launchScreen.show('Updating…', Number.isFinite(next.pct) ? next.pct + '%' : '');
            else launchScreen.hide();
            redraw();
          }
        }
      } catch (_) {
        // Keep the last measured percentage if a poll fails.
      } finally {
        polling = false;
      }
    }, 600) : null;
    redraw();
    try {
      const reply = await upd(action, null, action === 'apply' ? 'Installing changed files…' : action === 'restart' ? 'Restarting UraxOS…' : 'Checking for updates…');
      if (!reply.ok) { toast(reply.error || 'Update failed'); return; }
      if (reply.result?.cancelled) { toast('Update download canceled'); return; }
      if (action === 'check') {
        ps4Update = reply.result;
        toast(ps4Update.available ? 'An update is available' : 'UraxOS is up to date');
      } else if (action === 'apply') {
        ps4RestartReady = reply.result.files > 0;
        ps4Update = null;
        toast(ps4RestartReady ? 'Update installed. Restart UraxOS to finish.' : 'UraxOS is up to date');
        readUpdateStatus();
      }
    } catch (_) {
      toast('The PS4 update service did not respond');
    } finally {
      clearInterval(timer);
      if (action === 'apply') launchScreen.hide();
      ps4ApplyProgress = null;
      ps4UpdateBusy = false;
      redraw();
    }
  }
  async function ps4UpdateControl(action) {
    const reply = await st('update', { action });
    if (!reply.ok) toast(reply.error || 'Could not control the update');
  }
  function ps4UpdateRows() {
    const rows = [inf('Version', 'UraxOS ' + UPD.version)];
    if (ps4ApplyProgress) {
      const { phase, pct, paused } = ps4ApplyProgress;
      const label = phase === 'install' ? 'Installing update' : paused ? 'Paused' : 'Downloading update';
      rows.push(Number.isFinite(pct) ? inf(label, pct + '%') : inf('Update', 'Preparing…'));
      if (phase === 'download') rows.push(ac(paused ? 'Resume download' : 'Pause download', () => ps4UpdateControl(paused ? 'resume' : 'pause')),
                                          ac('Cancel download', () => ps4UpdateControl('cancel')));
      return rows;
    }
    if (ps4UpdateBusy) return rows.concat([inf('Update', 'Working…')]);
    rows.push(ac('Check for updates', () => ps4UpdateAction('check')));
    if (ps4Update && ps4Update.available) {
      const amount = ps4Update.bytes < 1048576 ? Math.ceil(ps4Update.bytes / 1024) + ' KB' : (ps4Update.bytes / 1048576).toFixed(1) + ' MB';
      rows.push(inf('Download size', amount), ac('Download and install update', () => ps4UpdateAction('apply')));
    }
    if (ps4RestartReady) rows.push(ac('Restart UraxOS', () => dgOpen({ t: 'Restart UraxOS?', x: 'Open apps and games will close.', btns: [
      { t: 'Restart', f() { dgClose(); ps4UpdateAction('restart'); } }, { t: 'Cancel', dn: 1, f: dgClose }
    ] })));
    if (ps4Undo && !ps4RestartReady) rows.push(ac('Undo last update', () => dgOpen({ t: 'Undo the last update?',
      x: 'UraxOS puts back the ' + ps4Undo.files + ' files the last update changed. Your apps, games and files stay as they are.', btns: [
      { t: 'Undo update', async f() {
        dgClose(); ps4UpdateBusy = true; redraw(); toast('Undoing the last update…');
        try {
          const r = await st('update', { action: 'undo' });
          if (!r.ok) toast(r.error || 'Could not undo the update');
          else { ps4Undo = null; ps4Update = null; ps4RestartReady = true; toast('Update undone. Restart UraxOS to finish.'); }
        } catch (_) { toast('The PS4 update service did not respond'); }
        ps4UpdateBusy = false; redraw();
      } }, { t: 'Cancel', dn: 1, f: dgClose }
    ] })));
    return rows;
  }
  cat('Updates').r = () => !UPD ? [inf('Version', 'Reading update information…')] : UPD.ps4 ? ps4UpdateRows() : [inf('Version', 'UraxOS ' + UPD.version),
    ac('Check for updates', () => upd('check', null, 'Checking…').then(r => toast(!r.ok ? (r.error || 'Could not check for updates') : r.result && r.result.available ? 'An update is available' : 'UraxOS is up to date'))),
    ac('Download update now', () => upd('apply', null, 'Downloading the update…').then(r => toast(r.ok ? 'Update ready. It is used after a restart' : 'Only the administrator profile can update'))),
    tg('Auto update', 'autoupd'), se('Update channel', 'chan', ['Release', 'Beta']),
    ac('Roll back to previous version', () => dgOpen({ t: 'Roll back?', x: 'After a restart UraxOS goes back to the previous version.', btns: [
      { t: 'Roll back', f() { dgClose(); upd('rollback', null, 'Preparing…').then(r => toast(r.ok ? 'Restart to use the previous version' : 'Only the administrator profile can do this')); } },
      { t: 'Cancel', dn: 1, f() { dgClose(); } }] }))];
  watch('autoupd', v => upd('auto', v ? 'on' : 'off', v ? 'Auto update on' : 'Auto update off'));
  watch('chan', v => upd('channel', v.toLowerCase(), 'Switching to ' + v + '…').then(r => toast(r.ok ? v + ' channel: used after a restart' : 'Only the administrator profile can change this')));

  // Time and language: time zone, Hijri calendar, prayer times (Umm al-Qura).
  const ZONES = ['Asia/Riyadh', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Bahrain', 'Asia/Dubai', 'Asia/Muscat', 'Asia/Baghdad', 'Asia/Amman', 'Africa/Cairo', 'Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'UTC'];
  let PRAY = null;
  const loadPray = () => st('prayer', { city: S.pcity }).then(r => { if (r.ok) { PRAY = r.result; redraw(); } });
  st('time-get').then(r => { if (r.ok) { put({ tz: r.result.zone }); if (!ZONES.includes(S.tz)) ZONES.unshift(S.tz); redraw(); } });
  setTimeout(loadPray, 1500);
  SC.splice(SC.indexOf(cat('Personalization')) + 1, 0, {
    n: 'Time and language', d: 'Time zone, typing languages, calendar and prayer times',
    i: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    r: () => [se('Time zone', 'tz', ZONES), se('Calendar', 'cal', ['Gregorian', 'Hijri']),
      inf('Today (Hijri)', PRAY ? PRAY.hijri : '…'), hd('Prayer times'),
      se('City', 'pcity', PRAY ? PRAY.cities : ['Riyadh']), tg('Prayer time notifications', 'pnotif'),
      ...(PRAY ? Object.entries(PRAY.times).map(([k, v]) => inf(k, v)) : []),
      hd('Typing languages'), se('Keyboard languages', 'kblang', TYPING.choices), se('Switch language with', 'kbswitch', TYPING.switches),
      inf('Tip', 'Press ' + (S.kbswitch || 'Alt+Shift') + ' to switch while typing')]
  });
  // Typing languages: the shell keeps the choice in kxkbrc, so KWin applies it to every app.
  const TYPING = { choices: ['English', 'English + Arabic', 'Arabic + English'], switches: ['Alt+Shift', 'Win+Space', 'Ctrl+Shift'] };
  let kbReady = false;
  st('keyboard-get').then(r => { if (r.ok) { put({ kblang: r.result.layouts, kbswitch: r.result.switch }); redraw(); } kbReady = true; });
  const kbSave = () => kbReady && st('keyboard-set', { layouts: S.kblang || 'English + Arabic', switch: S.kbswitch || 'Alt+Shift' })
    .then(r => toast(r.ok ? 'Typing languages: ' + S.kblang : 'Could not change the typing languages'));
  watch('kblang', kbSave);
  watch('kbswitch', kbSave);
  watch('tz', v => st('time-zone', { zone: v }).then(r => toast(r.ok ? 'Time zone: ' + v : 'Could not change the time zone')));
  watch('pcity', loadPray);
  const prayed = {};
  setInterval(() => {
    if (!PRAY || !S.pnotif) return;
    const d = new Date(), now = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (PRAY.date !== d.toISOString().slice(0, 10) && d.getHours() === 0) loadPray();
    Object.entries(PRAY.times).forEach(([k, v]) => {
      if (k === 'Sunrise' || v !== now || prayed[k + PRAY.date]) return;
      prayed[k + PRAY.date] = 1;
      nNotify({ app: 'Prayer times', ty: 'sys', t: k, x: 'It is time for ' + k + ' prayer • ' + S.pcity });
    });
  }, 20000);

  // 14) First sign-in on a PC that also has Windows: offer to copy files over (read-only).
  if (!WIN) U.svc('session', { op: 'prefs-get' }).then(r => {
    if (r.ok && r.result && r.result.winImportAsked) return;
    pref('winImportAsked', true);
    U.svc('windows-import', { op: 'detect' }).then(d => {
      const wins = (d.ok && d.result || []).filter(w => w.users.length);
      if (!wins.length) return;
      const w = wins[0];
      const run = user => {
        toast('Copying your files from Windows…');
        U.svc('windows-import', { op: 'import', dev: w.dev, user, what: ['pictures', 'documents', 'desktop', 'music', 'videos', 'wallpaper'] }).then(x => {
          if (!x.ok) { toast(x.error || 'Import failed'); return; }
          const n = Object.values(x.result.counts).reduce((a, b) => a + b, 0);
          nNotify({ app: 'System', ty: 'sys', t: 'Import from Windows finished', x: n + ' files copied to "From Windows"' });
        });
      };
      nNotify({ app: 'System', ty: 'sys', t: 'Windows found on this PC', x: 'Copy your pictures, documents and wallpaper?', sticky: 1,
        open: () => dgOpen({ t: 'Import from Windows', x: 'Nothing on Windows is changed. Choose the Windows account:', list: true,
          btns: w.users.map(u => ({ t: u, f() { dgClose(); run(u); } })).concat([{ t: 'Not now', dn: 1, f() { dgClose(); } }]) }) });
    });
  });

  // 15) App Library: play time, last played, Linux compatibility, Heroic games, cached art.
  const lib = (op, x) => U.svc('library', Object.assign({ op }, x || {}));
  let LIBX = { steam: [], heroic: [], customArt: {} };
  const artUrl = it => {
    const x = it.sid && LIBX.steam.find(g => g.sid === it.sid);
    if (x && x.art && x.art.cover) return fileUrl(x.art.cover);
    const c = LIBX.customArt[(it.key || it.n || '').replace(/[^\w.-]/g, '_')];
    return c ? fileUrl(c) : null;
  };
  const ART_ASKED = new Set();
  function mergeLib() {
    const now = Date.now() / 1000;
    LIBX.steam.forEach(g => {
      const it = LIB.find(x => x.sid === g.sid);
      if (!it) return;
      it.hrs = g.hrs;
      it.last = g.lastPlayed ? Math.round((now - g.lastPlayed) / 60) : 99999;
      if (g.compat) it.compat = g.compat;
      // Ask for a missing cover once per session: games without art asked again every refresh.
      if ((!g.art || !g.art.cover) && !ART_ASKED.has(g.sid)) { ART_ASKED.add(g.sid); lib('art', { appid: g.sid }).then(r => { if (r.ok) g.art = r.result; }); }
    });
    LIBX.heroic.forEach((h, k) => {
      if (LIB.some(x => x.key === h.key)) return;
      LIB.push({ n: h.n, k: 'game', src: h.src, exec: h.exec, key: h.key, inst: 1, last: 99999, hrs: 0, gb: 0, c: PAL[k % PAL.length] });
    });
    if (libOpen) libRedraw();
  }
  let homeOrder = '';
  function loadLib() {
    lib('list').then(r => {
      if (!r.ok) return;
      LIBX = r.result; mergeLib();
      // Re-pick the Home games when what was played last changes.
      const o = LIBX.steam.slice().sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 2).map(g => g.sid).join();
      if (o !== homeOrder) { const first = !homeOrder; homeOrder = o; if (!first && !appOpen) window.uraxCommon.catalogApps(list => applyApps(list, true)); }
    });
  }
  setTimeout(loadLib, 2000);
  setInterval(loadLib, 120000);
  const _libCov2 = libCov;
  libCov = function (it) {
    const u = artUrl(it);
    return u ? "center/cover no-repeat url('" + u + "'),linear-gradient(160deg," + it.c[0] + ',' + it.c[1] + ')' : _libCov2(it);
  };
  // Custom picture only for apps the system has no real art for (owner decision).
  const _libBtns = libBtns;
  libBtns = function (it) {
    const b = _libBtns(it);
    if (it.inst && !it.sid) b.push({ t: 'Change picture', dn: 1, f() {
      toast('Choose a picture in the window that opens');
      lib('set-art', { key: it.key || it.n }).then(r => { if (r.ok) { toast('Picture changed'); loadLib(); } else if (r.error !== 'cancelled') toast(r.error || 'Could not change the picture'); });
    } });
    // Hide a game or app from the Library (gamer request: hide demos and games you never play).
    // Hidden items still turn up when you search for them, where they can be shown again.
    if (!it.add) {
      const id = libHideId(it), hidden = HIDDEN.has(id);
      b.push({ t: hidden ? 'Show in Library' : 'Hide from Library', dn: 1, f() {
        if (hidden) HIDDEN.delete(id); else HIDDEN.add(id);
        pref('hiddenLib', [...HIDDEN]);
        toast(hidden ? 'Shown in your Library again' : 'Hidden. Search for it to find it again');
        libCloseDet();
      } });
    }
    return b;
  };
  const libHideId = it => String(it.sid || it.key || it.n);
  const HIDDEN = new Set();
  startupPrefs.then(p => { (p.hiddenLib || []).forEach(x => HIDDEN.add(String(x))); if (HIDDEN.size && libOpen) libDraw(); });
  const _libItems = libItems;
  libItems = function () {
    const a = _libItems();
    return libQ ? a : a.filter(x => x.add || !HIDDEN.has(libHideId(x)));
  };

  // Storage cleaner in Settings > Storage and games.
  let CLEAN = null;
  const loadClean = () => lib('clean-info').then(r => { if (r.ok) { CLEAN = r.result; redraw(); } });
  loadClean();
  const _sto2 = cat('Storage and games').r;
  cat('Storage and games').r = () => {
    const g = b => (b / 1e9).toFixed(1) + ' GB';
    // Steam moves installed games between drives itself (Storage: pick games > Move).
    const rows = _sto2().map(r => r && r.t === 'Move games' ? ac('Move games', () => dgOpen({ t: 'Move games to another drive',
      x: 'In Steam: Storage > choose the drive > tick the games > Move. Steam keeps them playable while it copies.', btns: [
        { t: 'Open Steam storage', f() { dgClose(); openSteamPage('steam://open/settings/storage'); } },
        { t: 'Close', dn: 1, f() { dgClose(); } }] })) : r);
    // Games installed once for every profile: add the shared folder as a Steam library.
    rows.push(ac('Shared game folder in Steam', () => dgOpen({ t: 'Install games once for everyone',
      x: 'In Steam: Storage > Add Drive > choose /var/lib/urax/games. Games installed there appear for every profile.', btns: [
        { t: 'Open Steam storage', f() { dgClose(); openSteamPage('steam://open/settings/storage'); } },
        { t: 'Close', dn: 1, f() { dgClose(); } }] })));
    rows.push(hd('Clean up'));
    rows.push(ac('Shader cache' + (CLEAN ? ' • ' + g(CLEAN.shader) : ''), () => lib('clean', { what: ['shader'] }).then(r => { toast(r.ok ? 'Freed ' + g(r.result.freed) + '. Games rebuild it as needed' : 'Could not clean'); loadClean(); })));
    rows.push(ac('Picture cache' + (CLEAN ? ' • ' + g(CLEAN.cache) : ''), () => lib('clean', { what: ['cache'] }).then(r => { toast(r.ok ? 'Freed ' + g(r.result.freed) : 'Could not clean'); loadClean(); })));
    return rows;
  };

  // 16) Steam friends in the Quick Menu and on the MQM's fifth slot.
  let FRIENDS = null;
  const FICO = '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5M16 5.5a3 3 0 0 1 0 5.6M18 14.2c1.6.6 2.7 2.2 3 4.8"/>';
  function loadFriends(key) {
    return lib('friends', key ? { key } : {}).then(r => {
      if (r.ok) FRIENDS = Array.isArray(r.result) ? r.result.map(safeN) : r.result;
      else FRIENDS = { error: r.error };
      return FRIENDS;
    });
  }
  function askKey() {
    dgOpen({ t: 'Steam friends', x: 'Paste your Steam Web API key (from steamcommunity.com/dev/apikey). It stays on this profile.', input: { ph: 'API key' }, btns: [
      { t: 'Save', f() { const v = $('#dgin').value.trim(); if (!/^[0-9A-Fa-f]{32}$/.test(v)) { dgC.err = 'A Steam key has 32 letters and numbers.'; dgDraw(); return; } dgClose(); loadFriends(v).then(showFriends); } },
      { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
  }
  function showFriends() {
    if (!FRIENDS || FRIENDS.error === 'need-key') { askKey(); return; }
    if (FRIENDS.error) { toast(FRIENDS.error); return; }
    dgOpen({ t: 'Friends', x: FRIENDS.filter(f => f.online).length + ' online', list: true,
      btns: FRIENDS.slice(0, 30).map(f => ({ t: f.n, r: f.status, f() { dgClose(); openSteamPage('steam://open/friends'); } }))
        .concat([{ t: 'Close', dn: 1, f() { dgClose(); } }]) });
  }
  const friendsRow = { t: () => 'Friends' + (Array.isArray(FRIENDS) ? ' (' + FRIENDS.filter(f => f.online).length + ' online)' : ''), p: FICO, act: 1, f() { qpClose(); loadFriends().then(showFriends); } };
  QRALL.splice(Math.max(0, QRALL.findIndex(r => typeof r.t === 'string' && r.t === 'Sound')), 0, friendsRow);
  Object.assign(Q[4], { n: 'Friends', p: FICO, f() { loadFriends().then(showFriends); } });
  const wi = document.querySelectorAll('#wheel .wi')[4];
  if (wi) wi.innerHTML = '<svg viewBox="0 0 24 24">' + FICO + '</svg>';
  setTimeout(() => loadFriends(), 5000);

  // 17) Per-game settings (App Library > Game settings), applied by urax-run at launch.
  LCFG.push(['d3d', 'Windows graphics', ['Auto', 'DXVK (Vulkan)', 'WineD3D (OpenGL)']],
    ['overlay', 'Performance overlay', ['Off', 'FPS', 'Full']],
    ['fsr', 'FSR upscaling', ['Off', 'On']],
    ['fg', 'Frame generation', ['Off', '2x', '3x']]);
  const GDEF = { pad: 'Default', perf: 'Balanced', res: 'Auto', fps: 'No limit', proton: 'Proton (official)', d3d: 'Auto', overlay: 'Off', fsr: 'Off', fg: 'Off' };
  const gid = it => it.sid || it.key || it.n;
  let GCAPS = null;
  setTimeout(() => U.svc('games', { op: 'caps' }).then(r => { if (r.ok) GCAPS = r.result; }).catch(() => {}), 6000);
  const _libToggleSet = libToggleSet;
  libToggleSet = function () {
    const it = libDet;
    if (!it || libSetOpen) { _libToggleSet(); return; }
    U.svc('games', { op: 'get', id: gid(it) }).then(r => {
      it.cfg = Object.assign({}, GDEF, (r.ok && r.result) || {});
      _libToggleSet();
    });
  };
  const _libSetCycle = libSetCycle;
  libSetCycle = function (dx) {
    _libSetCycle(dx);
    const it = libDet, row = LCFG[libSi];
    if (!it || !it.cfg) return;
    const needVk = (row[0] === 'fg' && it.cfg.fg !== 'Off') || (row[0] === 'fsr' && it.cfg.fsr !== 'Off') || (row[0] === 'res' && it.cfg.res !== 'Auto');
    if (needVk && GCAPS && GCAPS.vulkan === 'none') toast('This option needs Vulkan graphics, which this system does not have. The game still starts without it.');
    else if (needVk && row[0] !== 'fg' && GCAPS && !GCAPS.gamescope) toast('This option needs gamescope, which is not installed');
    else if (row[0] === 'fg' && it.cfg.fg !== 'Off') toast('Frame generation needs Lossless Scaling on Steam');
    if (row[0] === 'pad' && it.cfg.pad !== 'Default') toast('Controller layouts are edited in Steam Input for now');
    clearTimeout(libSetCycle.t);
    libSetCycle.t = setTimeout(() => U.svc('games', { op: 'set', id: gid(it), cfg: it.cfg }).then(r => {
      if (!r.ok) toast('Could not save the game settings');
      else if (r.result.note) toast(r.result.note);
    }), 600);
  };

  // 18) Capture, modeled on the PS5 Create button: Share shortcuts (tap / hold / double press,
  // three types), the Create menu (recently created, save recent gameplay, screenshot, new
  // recording, broadcast, capture options), Settings > Captures, the recording timer, trim.
  const cap = (op, x) => U.svc('capture', Object.assign({ op }, x || {}));
  let CAP = { record: false, replay: false, stream: false, available: true, recordSince: 0, replaySec: 0, recordMax: 3600 };
  const capStatus = () => cap('status').then(r => { if (r.ok) CAP = r.result; recTick(); if (cmOn) cmDraw(); return CAP; });
  const REPLAY = ['Off', '30 sec', '1 min', '5 min', '15 min'];
  const secOf = v => v === 'Off' || !v ? 0 : /sec/.test(v) ? parseInt(v, 10) : parseInt(v, 10) * 60;
  const lenName = s => s < 60 ? s + ' sec' : (s / 60) + ' min';
  if (!REPLAY.includes(S.replay)) S.replay = secOf(S.replay) >= 600 ? '15 min' : S.replay;
  function replayApply() {
    const s = secOf(S.replay);
    cap('replay-stop').then(() => s > 0
      ? cap('replay-start', { seconds: s }).then(r => { if (!r.ok) toast(r.error || 'Recent gameplay could not start'); capStatus(); })
      : capStatus());
  }
  // Recent gameplay records the screen all the time. On the PS4 that steals processor and GPU
  // time from games (Minecraft stuttered): it starts off there, once; Settings turns it back on.
  if (!WIN) setTimeout(() => {
    if (uraxCommon.power.ps4 && !S.replayPs4) {
      S.replayPs4 = 1;
      if (S.replay !== 'Off') { S.replay = 'Off'; toast('Recent gameplay is off to keep games smooth. Turn it on in Settings > Captures.'); }
      if (typeof saveState === 'function') try { saveState(); } catch (_) {}
    }
    replayApply();
  }, 8000);  // app windows must not restart the replay buffer
  watch('replay', replayApply);

  // After a capture: a short message (the PS5 save confirmation), unless turned off.
  const saved = msg => { if (S.capConfirm !== false) toast(msg); };
  function takeShot(quiet) {
    U.screenshot(path => {
      if (!path) { toast('Screenshot failed'); return; }
      addPic({ path, mtime: Date.now() }, true);
      if (!quiet) saved('Screenshot saved to Gallery');
    }, S.shotFmt === 'PNG' ? 'png' : 'jpg');
  }
  galAddShot = () => takeShot(true);  // the design's flash() says "saved" itself
  function recToggle() {
    if (CAP.record) cap('record-stop').then(r => { saved(r.ok ? 'Recording saved to Gallery' : 'Could not stop recording'); setTimeout(capStatus, 800); setTimeout(loadVideos, 2000); });
    else cap('record-start').then(r => { toast(r.ok ? 'Recording started. Up to 60 minutes' : (r.error || 'Could not start recording')); capStatus(); });
  }
  function replaySave(sec) {
    if (!CAP.replay) {
      dgOpen({ t: 'Recent gameplay is off', x: 'Turn it on to save what just happened. On this console it can lower game speed a little.', btns: [
        { t: 'Turn on (1 min)', f() { dgClose(); S.replay = '1 min'; } },
        { t: 'Captures settings', f() { dgClose(); openSet('Captures'); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
      return;
    }
    toast('Saving recent gameplay…');
    cap('replay-save', { seconds: sec || 0 }).then(r => {
      saved(r.ok ? 'Saved the last ' + lenName(r.result.sec || sec || CAP.replaySec) + ' to Gallery' : (r.error || 'Could not save recent gameplay'));
      setTimeout(loadVideos, 800);
    });
  }
  function goLive(service) {
    const start = key => cap('stream-start', { service, key }).then(r => {
      if (r.error === 'need-key') {
        dgOpen({ t: 'Broadcast on ' + (service === 'twitch' ? 'Twitch' : 'YouTube'), x: 'Paste your stream key. It stays on this profile.', input: { ph: 'Stream key', pw: 1 }, btns: [
          { t: 'Go live', f() { const v = $('#dgin').value.trim(); if (v.length < 8) { dgC.err = 'That does not look like a stream key.'; dgDraw(); return; } dgClose(); start(v); } },
          { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
        return;
      }
      toast(r.ok ? 'You are live' : (r.error || 'Could not go live'));
      capStatus();
    });
    start();
  }
  const streamStop = () => cap('stream-stop').then(() => { toast('Broadcast ended'); capStatus(); });

  // Recording timer in the status bar (PS5 shows the time while it records); it stops at 60:00.
  const recEl = document.createElement('div');
  recEl.id = 'uxrec';
  stage.appendChild(recEl);
  let recWarned = false;
  function recTick() {
    const on = CAP.record && CAP.recordSince;
    recEl.classList.toggle('on', !!on);
    if (!on) { recWarned = false; return; }
    const s = Math.max(0, Math.floor((Date.now() - CAP.recordSince) / 1000));
    recEl.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (s >= CAP.recordMax - 300 && !recWarned) { recWarned = true; toast('Recording stops by itself in 5 minutes'); }
    if (s >= CAP.recordMax + 5) capStatus().then(() => { if (!CAP.record) { saved('Recording saved to Gallery (60-minute limit)'); loadVideos(); } });
  }
  setInterval(() => { if (CAP.record) recTick(); }, 1000);

  // The Create menu: a bar along the bottom, square tiles with slightly sharp corners.
  document.head.insertAdjacentHTML('beforeend', '<style>' +
    '#uxrec{position:absolute;top:44px;left:50%;transform:translateX(-50%);z-index:60;display:none;align-items:center;gap:10px;padding:6px 16px;border-radius:3px;background:rgba(10,14,20,.82);color:#fff;font-size:22px;font-variant-numeric:tabular-nums}' +
    '#uxrec.on{display:flex}#uxrec::before{content:"";width:14px;height:14px;border-radius:50%;background:#ff4d4d}' +
    '#cm{position:absolute;inset:0;z-index:50;display:none;flex-direction:column;justify-content:flex-end;padding:24px 72px 34px;color:#e8f1fb;background:linear-gradient(rgba(3,8,14,.5),rgba(3,8,14,.62) 45%,rgba(4,9,16,.96) 58%,rgba(4,9,16,.98))}' +
    '#cm.on{display:flex}#cm .ch{font-size:20px;opacity:.75;margin:0 0 10px}' +
    '#cm .cr{display:flex;gap:10px;min-height:100px;margin-bottom:20px;overflow:hidden}' +
    '#cm .ct{flex:none;width:178px;height:100px;border-radius:3px;background:#1a2a3d center/cover no-repeat;border:2px solid #2a3d55;position:relative}' +
    '#cm .ct b{position:absolute;right:6px;bottom:5px;font-weight:500;font-size:15px;background:rgba(0,0,0,.7);padding:1px 6px;border-radius:2px}' +
    '#cm .ce{font-size:19px;opacity:.6;align-self:center}' +
    '#cm .cw{display:flex;gap:16px;align-items:stretch}#cm .cg{flex:1}' +
    '#cm .cb{flex:none;width:156px;height:156px;box-sizing:border-box;border-radius:4px;background:#15253a;border:2px solid #2a3d55;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:10px;text-align:center;font-size:18px;line-height:1.2}' +
    '#cm .cb svg{width:44px;height:44px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}' +
    '#cm .cb.rec svg{color:#ff5a5a}' +
    '#cm .cs{display:flex;gap:12px;margin-top:16px;min-height:62px}' +
    '#cm .co{flex:none;min-width:128px;height:58px;box-sizing:border-box;padding:0 20px;border-radius:3px;background:#15253a;border:2px solid #2a3d55;display:flex;align-items:center;justify-content:center;font-size:18px}' +
    '#cm .f{border-color:#fff;background:#244263;box-shadow:0 0 0 3px rgba(114,222,240,.35)}' +
    '#cm .cn{margin-top:14px;font-size:17px;opacity:.6}' +
    '</style>');
  const cm = document.createElement('div');
  cm.id = 'cm';
  stage.appendChild(cm);
  const CMI = {
    save: '<path d="M4 7h11v10H4zM15 10l5-3v10l-5-3"/><path d="M8 4h9"/>',
    shot: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    rec: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    live: '<path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13"/><circle cx="12" cy="12" r="1.6"/>',
    opt: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'
  };
  let cmOn = false, cmRow = 1, cmI = 0, cmSubOf = -1, cmSubI = 0, cmGame = null;
  const recent = () => GAL.filter(x => x.file).slice(0, 15);
  function cmItems() {
    return [
      { k: 'save', t: 'Save recent gameplay', sub: () => {
        const max = CAP.replay ? CAP.replaySec : 0;
        const lens = [15, 30, 60, 300, 900].filter(s => s <= max);
        return max ? lens.map(s => ({ t: 'Last ' + lenName(s), f() { cmClose(); replaySave(s); } })) : null;
      }, f() { cmClose(); replaySave(0); } },
      { k: 'shot', t: 'Take screenshot', f() { cmShot(); } },
      { k: 'rec', t: CAP.record ? 'Stop recording' : 'Start new recording', cls: CAP.record ? 'rec' : '', f() { cmClose(); recToggle(); } },
      { k: 'live', t: CAP.stream ? 'Stop broadcast' : 'Broadcast', sub: () => CAP.stream ? null : [
        { t: 'Twitch', f() { cmClose(true); goLive('twitch'); } },
        { t: 'YouTube', f() { cmClose(true); goLive('youtube'); } }], f() { cmClose(); streamStop(); } },
      { gap: 1 },
      { k: 'opt', t: 'Capture options', sub: () => [
        { t: () => 'Screenshot: ' + (S.shotFmt === 'PNG' ? 'PNG' : 'JPG'), f() { S.shotFmt = S.shotFmt === 'PNG' ? 'JPG' : 'PNG'; cmDraw(); } },
        { t: () => 'Microphone: ' + (S.capMic === false ? 'Off' : 'On'), f() { S.capMic = S.capMic === false; cmDraw(); } },
        { t: () => 'Recent gameplay: ' + S.replay, f() { S.replay = REPLAY[(REPLAY.indexOf(S.replay) + 1) % REPLAY.length]; cmDraw(); } },
        { t: 'All capture settings', f() { cmClose(true); openSet('Captures'); } }] }
    ];
  }
  const tiles = () => cmItems().filter(x => !x.gap);
  const lb2 = x => typeof x === 'function' ? x() : x;
  function cmDraw() {
    if (!cmOn) return;
    const rc = recent(), ts = tiles(), sub = cmSubOf >= 0 && ts[cmSubOf] && ts[cmSubOf].sub ? ts[cmSubOf].sub() : null;
    if (cmRow === 0 && !rc.length) cmRow = 1;
    if (cmRow === 2 && !sub) cmRow = 1;
    const fc = (row, i) => cmRow === row && cmI === i ? ' f' : '';
    let h = '<div class="ch">Recently created</div><div class="cr">';
    h += rc.length ? rc.slice(0, 8).map((x, i) => '<div class="ct' + (cmRow === 0 && cmI === i ? ' f' : '') + '" style="background-image:url(\'' +
      (x.s != null && GSRC[x.s] ? String(GSRC[x.s]).replace(/['\\]/g, '') : '') + '\')">' + (x.t === 'vid' ? '<b>' + (x.du || 'Video') + '</b>' : '') + '</div>').join('')
      : '<div class="ce">Your screenshots and video clips show up here.</div>';
    h += '</div><div class="cw">';
    let n = 0;
    cmItems().forEach(x => {
      if (x.gap) { h += '<div class="cg"></div>'; return; }
      h += '<div class="cb' + (x.cls ? ' ' + x.cls : '') + fc(1, n) + '"><svg viewBox="0 0 24 24">' + CMI[x.k] + '</svg><span>' + safe(lb2(x.t)) + '</span></div>';
      n++;
    });
    h += '</div><div class="cs">';
    if (sub) h += sub.map((o, i) => '<div class="co' + (cmRow === 2 && cmSubI === i ? ' f' : '') + '">' + safe(lb2(o.t)) + '</div>').join('');
    h += '</div><div class="cn">' + (CAP.replay ? 'Recent gameplay: last ' + lenName(CAP.replaySec) + ' kept' : 'Recent gameplay is off') +
      ' • Share button: ' + safe(S.shareType || 'Standard') + '</div>';
    cm.innerHTML = h;
  }
  function cmOpen() {
    if (typeof qpo !== 'undefined' && qpo) qpClose();
    cmOn = true; cmRow = 1; cmI = 0; cmSubOf = 0; cmSubI = 0;
    cm.classList.add('on');
    capStatus();
    cmDraw();
  }
  // keepConsole: the chosen item shows a console screen (a dialog, Settings), so the game stays behind.
  function cmClose(keepConsole) {
    if (!cmOn) return;
    cmOn = false;
    cm.classList.remove('on');
    const root = document.documentElement;
    if (!root.classList.contains('qov') || !cmGame) return;
    setTimeout(() => {
      root.classList.remove('qov');
      window.uxOverlay = false;
      if (!keepConsole && !(typeof dgOn !== 'undefined' && dgOn)) { window.uxRaise(cmGame); window.uxResumedAt = performance.now(); }
      cmGame = null;
    }, 80);
  }
  // A screenshot from the menu over a game: back to the game first, then the shot of it.
  function cmShot() {
    const overGame = !!cmGame;
    cmClose();
    if (overGame) setTimeout(() => takeShot(), 700);
    else { flash(); }
  }
  function cmMove(d) {
    if (cmRow === 0) cmI = Math.max(0, Math.min(Math.min(recent().length, 8) - 1, cmI + d));
    else if (cmRow === 1) { cmI = Math.max(0, Math.min(tiles().length - 1, cmI + d)); cmSubOf = cmI; cmSubI = 0; }
    else { const s = tiles()[cmSubOf].sub(); cmSubI = Math.max(0, Math.min(s.length - 1, cmSubI + d)); }
    cmDraw();
  }
  function cmVert(d) {
    if (d < 0 && cmRow === 1 && recent().length) { cmRow = 0; cmI = 0; }
    else if (d < 0 && cmRow === 2) { cmRow = 1; cmI = cmSubOf; }
    else if (d > 0 && cmRow === 0) { cmRow = 1; cmI = 0; cmSubOf = 0; }
    else if (d > 0 && cmRow === 1 && tiles()[cmI].sub && tiles()[cmI].sub()) { cmSubOf = cmI; cmRow = 2; cmSubI = 0; }
    cmDraw();
  }
  function cmOk() {
    if (cmRow === 0) {
      const it = recent()[cmI];
      cmClose(true);
      if (it) { galOpenUI(); setTimeout(() => { const k = gList().findIndex(x => x.id === it.id); if (k >= 0) gOpenV(k); }, 450); }
      return;
    }
    if (cmRow === 2) { const s = tiles()[cmSubOf].sub(); s[cmSubI].f(); return; }
    const t = tiles()[cmI];
    const s = t.sub && t.sub();
    if (s) { cmSubOf = cmI; cmRow = 2; cmSubI = 0; cmDraw(); return; }
    t.f();
  }
  // While the menu is open it takes the pad and keys (the design's handlers call these).
  const _move = move, _ok = ok, _back = back, _qNav = qNav;
  move = function (d) { if (cmOn && !dgOn) return cmMove(d); return _move.apply(this, arguments); };
  ok = function () { if (cmOn && !dgOn) return cmOk(); return _ok.apply(this, arguments); };
  back = function () { if (cmOn && !dgOn) { if (cmRow === 2) { cmRow = 1; cmI = cmSubOf; cmDraw(); } else cmClose(); return; } return _back.apply(this, arguments); };
  qNav = function (dx, dy) { if (cmOn && !dgOn && dy) return cmVert(dy); return _qNav.apply(this, arguments); };

  // One entry for the Share button (urax-guide over a game, the pad here in Console Mode).
  const gameUp = cb => U.windows(list => {
    list = Array.isArray(list) ? list : [];
    cb(list.find(w => w.active) || list.find(w => w.full && !w.min) || list.find(w => !w.min) || null);
  });
  window.uxCapture = function (what, snapshot) {
    if (what === 'shot') { if (document.hidden) takeShot(); else flash(); return; }
    if (what === 'save') { replaySave(0); return; }
    if (what !== 'menu') return;
    if (cmOn) { cmClose(); return; }
    if (snapshot === undefined) { cmOpen(); return; }
    // Over a game: its snapshot behind the menu (as the Quick Menu does), the game back on close.
    window.uxOverlay = true;
    gameUp(g => {
      if (!g) { window.uxOverlay = false; cmGame = null; cmOpen(); return; }
      cmGame = g.app;
      const root = document.documentElement;
      root.style.setProperty('--qov-bg', snapshot ? 'url("' + String(snapshot).replace(/["\\]/g, '') + '")' : 'none');
      root.classList.add('qov');
      cmOpen();
    });
  };
  const SHARE = { Standard: ['menu', 'shot', 'save'], 'Easy screenshots': ['shot', 'menu', 'save'], 'Easy video clips': ['save', 'menu', 'shot'] };
  const shareDo = g => window.uxCapture((SHARE[S.shareType] || SHARE.Standard)[g]);
  let shareAt = 0, shareHeld = false, shareTap = 0;
  (function sharePoll() {
    if (WIN) return;  // capture belongs to Console Mode, not to an app window
    const p = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(Boolean);
    const down = !!(p && p.buttons[8] && p.buttons[8].pressed);
    const now = performance.now();
    if (!document.hidden) {
      if (down && !shareAt) {
        if (shareTap && now - shareTap < 300) { shareTap = 0; shareHeld = true; shareDo(2); }
        else { shareHeld = false; }
        shareAt = now;
      }
      if (down && shareAt && !shareHeld && now - shareAt >= 600) { shareHeld = true; shareDo(1); }
      if (!down && shareAt) { if (!shareHeld) shareTap = now; shareAt = 0; }
      if (shareTap && !down && now - shareTap >= 300) { shareTap = 0; shareDo(0); }
    } else { shareAt = 0; shareTap = 0; }
    requestAnimationFrame(sharePoll);
  })();

  // The Quick Menu's game row keeps the capture items too.
  const appRow = QRALL.find(r => r.ap);
  if (appRow && Array.isArray(appRow.s)) {
    const shot = appRow.s.find(x => x.n === 'Screenshot');
    const keep = appRow.s.filter(x => x.n !== 'Save last 15 minutes');
    appRow.s.splice(0, appRow.s.length, ...keep.slice(0, keep.indexOf(shot) + 1),
      { get n() { return 'Save recent gameplay' + (S.replay === 'Off' ? ' (off)' : ''); }, f() { qpClose(); replaySave(0); } },
      { get n() { return CAP.record ? 'Stop recording' : 'Start new recording'; }, f() { qpClose(); recToggle(); } },
      { n: 'Create menu', f() { qpClose(); setTimeout(() => window.uxCapture('menu'), 120); } },
      ...keep.slice(keep.indexOf(shot) + 1));
  }

  // Settings > Captures (PS5: Settings > Captures and Broadcasts).
  cat('Storage and games').r = (r0 => () => r0().filter(x => x.t !== 'Replay buffer'))(cat('Storage and games').r);
  const SHARE_TXT = { Standard: 'Press: Create menu • Hold: screenshot • Press twice: save recent gameplay',
    'Easy screenshots': 'Press: screenshot • Hold: Create menu • Press twice: save recent gameplay',
    'Easy video clips': 'Press: save recent gameplay • Hold: Create menu • Press twice: screenshot' };
  SC.splice(SC.indexOf(cat('Storage and games')) + 1, 0, {
    n: 'Captures', d: 'Share button, screenshots, recent gameplay and recordings',
    i: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    r: () => [
      hd('Share button'),
      se('Shortcuts for the Share button', 'shareType', Object.keys(SHARE)),
      inf('What it does', SHARE_TXT[S.shareType] || SHARE_TXT.Standard),
      hd('Screenshots'),
      se('Screenshot format', 'shotFmt', ['JPG', 'PNG']),
      tg('Show save confirmation', 'capConfirm'),
      hd('Video'),
      se('Recent gameplay to keep', 'replay', REPLAY),
      tg('Include microphone audio', 'capMic'),
      inf('New recording', 'Up to 60 minutes'),
      inf('Saved to', '~/Pictures/Screenshots and ~/Videos/UraxOS')]
  });

  // Recordings and recent gameplay in the Gallery.
  const seenVid = new Set();
  function loadVideos() {
    cap('videos').then(r => {
      ((r.ok && r.result) || []).forEach(v => {
        if (seenVid.has(v.path)) return;
        seenVid.add(v.path);
        let s;
        if (v.thumb) { GSRC.push(fileUrl(v.thumb)); s = GSRC.length - 1; }
        const du = v.sec != null ? Math.floor(v.sec / 60) + ':' + String(v.sec % 60).padStart(2, '0') : '';
        GAL.push({ id: ++gseq, t: 'vid', g: v.replay ? 'Replays' : 'Recordings', m: Math.max(0, Math.round((Date.now() - v.mtime) / 60000)), s, du, mb: v.sec || 0, file: v.path });
      });
      GAL.sort((a, b) => a.m - b.m);
      if (cmOn) cmDraw();
    });
  }
  // Trim in the Gallery's item options: keep the end of a clip (stream copy, a new file).
  const _gMenu = gMenuItems;
  gMenuItems = function () {
    const items = _gMenu.apply(this, arguments);
    const it = gvList[gv];
    if (!it || it.t !== 'vid' || !it.file || !(it.mb > 20)) return items;
    const lens = [15, 30, 60, 300].filter(s => s < it.mb);
    items.splice(Math.max(0, items.length - 2), 0, { t: 'Trim', f() {
      gMenuClose();
      dgOpen({ t: 'Trim', x: 'Keep the end of this clip as a new video. The original stays.', list: true, btns: [
        ...lens.map(s => ({ t: 'Keep the last ' + lenName(s), f() { dgClose(); toast('Trimming…');
          cap('trim', { path: it.file, keep: s }).then(r => { toast(r.ok ? 'Trimmed video saved to Gallery' : (r.error || 'Could not trim')); loadVideos(); }); } })),
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
    } });
    return items;
  };
  setTimeout(loadVideos, 3000);
  capStatus();

  // 19) Phone link (KDE Connect): pair with a code check, send files/photos, phone as remote.
  const ph = (op, x) => U.svc('phone', Object.assign({ op }, x || {}));
  let PHONES = [];
  const asked = new Set();
  function loadPhones() {
    const a = ph('list').then(r => { if (r.ok) { PHONES = r.result.map(safeN); redraw(); } });
    const b = ph('requests').then(r => {
      ((r.ok && r.result) || []).map(safeN).forEach(d => {
        if (asked.has(d.id)) return;
        asked.add(d.id);
        dgOpen({ t: d.n + ' wants to link', x: 'Make sure the phone shows the same code: ' + (d.code || '—'), btns: [
          { t: 'Link', f() { dgClose(); ph('accept', { id: d.id }).then(x => { toast(x.ok ? d.n + ' is linked' : 'Linking failed'); loadPhones(); }); } },
          { t: 'Not now', dn: 1, f() { dgClose(); ph('reject', { id: d.id }); setTimeout(() => asked.delete(d.id), 60000); } }] });
      });
    });
    return Promise.all([a, b]);
  }
  // Each check starts a service that takes seconds on the PS4: only Console Mode and the
  // Settings window look for phones (not Files, Photos...), not more than one at a time.
  const phoneSys = U.sys() || {};
  const phoneHere = phoneSys.mode !== 'window' || phoneSys.window === 'settings';
  let phoneBusy = false;
  const pollPhones = () => {
    if (!phoneHere || phoneBusy || document.hidden) return;
    phoneBusy = true;
    loadPhones().finally(() => { phoneBusy = false; });
  };
  setInterval(pollPhones, 20000);
  pollPhones();
  function phonePage(d) {
    dgOpen({ t: d.n, x: (d.reachable ? 'Connected' : 'Not nearby') + (d.battery != null ? ' • battery ' + d.battery + '%' : ''), list: true, btns: [
      { t: 'Send files and photos', f() { dgClose(); toast('Choose files in the window that opens'); ph('send', { id: d.id }).then(r => { if (r.ok) toast('Sent ' + r.result.sent + ' file(s) to ' + d.n); else if (r.error !== 'cancelled') toast('Could not send to ' + d.n); }); } },
      { t: 'Ring my phone', f() { dgClose(); ph('ring', { id: d.id }).then(r => toast(r.ok ? 'Ringing ' + d.n : 'Could not reach ' + d.n)); } },
      { t: 'Unlink', dn: 1, f() { dgClose(); ph('unpair', { id: d.id }).then(() => { toast(d.n + ' unlinked'); loadPhones(); }); } },
      { t: 'Close', dn: 1, f() { dgClose(); } }] });
  }
  const _dev = cat('Devices').r;
  cat('Devices').r = () => {
    // Button mapping: which button confirms in UraxOS (games keep their own layouts, edited in Steam Input).
    const rows = _dev().map(r => r && r.t === 'Button mapping' ? ac('Button mapping: ' + (S.padswap ? 'Circle / B confirms' : 'Cross / A confirms'), () => dgOpen({
      t: 'Button mapping', x: 'Which button confirms in UraxOS. Game layouts are set per game in Steam Input.', list: true, btns: [
        { t: 'Cross / A confirms, Circle / B goes back', f() { dgClose(); S.padswap = false; redraw(); } },
        { t: 'Circle / B confirms, Cross / A goes back', f() { dgClose(); S.padswap = true; redraw(); } },
        { t: 'Controller layouts in Steam', f() { dgClose(); openSteamPage('steam://open/settings/controller'); } },
        { t: 'Close', dn: 1, f() { dgClose(); } }] })) : r);
    rows.push(hd('Phone'));
    PHONES.filter(d => d.paired).forEach(d => rows.push(ac(d.n + (d.reachable ? ' • connected' : ' • not nearby'), () => phonePage(d))));
    PHONES.filter(d => !d.paired && d.reachable).forEach(d => rows.push(ac('Link ' + d.n, () => ph('pair', { id: d.id }).then(r => toast(r.ok ? 'Accept on ' + d.n + ' and compare the code' : 'Could not reach ' + d.n)))));
    rows.push(ac('How to link a phone', () => dgOpen({ t: 'Link your phone', x: '1. Install KDE Connect on the phone (Play Store, F-Droid or App Store).\n2. Same Wi-Fi as this PC.\n3. Pick this PC in the app and press Pair, then accept here after comparing the code.', btns: [{ t: 'OK', f() { dgClose(); } }] })));
    return rows;
  };

  // 20) Settings > Apps: installed apps (remove), default browser, startup apps, Android apps.
  const ap = (op, x) => U.svc('apps', Object.assign({ op }, x || {}));
  let APPS = { list: [], browser: null, startup: [], android: null };
  let braveInstall = null;
  const braveAction = action => st('update', { action }).then(r => {
    if (r.ok) {
      const changed = JSON.stringify(r.result) !== JSON.stringify(braveInstall);
      braveInstall = r.result;
      if (changed) redraw();
    }
    else if (action !== 'brave-status') toast(r.error || 'Could not change Brave installation');
  });
  const refreshBrave = () => { if (UPD?.ps4) braveAction('brave-status'); };
  setTimeout(refreshBrave, 3000);
  setInterval(() => { if (setOpen || (WIN && pcSetW)) refreshBrave(); }, 6000);
  const loadApps = () => Promise.all([ap('list'), ap('default-browser'), ap('startup'), ap('android-status')]).then(([a, b, s, d]) => {
    APPS = { list: a.ok ? a.result : [], browser: b.ok ? b.result : null, startup: s.ok ? s.result : [], android: d.ok ? d.result : null };
    if (APPS.browser) { const cur = APPS.browser.all.find(x => x.desktop === APPS.browser.current); if (cur) put({ defBrowser: cur.n }); }
    redraw();
  });
  setTimeout(loadApps, 4000);
  watch('defBrowser', v => { const b = APPS.browser && APPS.browser.all.find(x => x.n === v); if (b) ap('set-browser', { desktop: b.desktop }).then(r => toast(r.ok ? v + ' is the default browser' : 'Could not change the default browser')); });
  SC.splice(SC.indexOf(cat('Storage and games')) + 1, 0, {
    n: 'Apps', d: 'Installed apps, default apps and startup',
    i: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    r: () => {
      const rows = [];
      if (braveInstall && !braveInstall.installed) {
        rows.push(braveInstall.running
          ? ac('Cancel Brave installation', () => braveAction('brave-cancel'))
          : ac('Install Brave', () => braveAction('brave-install')));
      }
      if (APPS.browser && APPS.browser.all.length) rows.push(se('Default browser', 'defBrowser', APPS.browser.all.map(b => b.n)));
      rows.push(hd('Start after sign-in'));
      APPS.startup.forEach(s => rows.push(tg(s.n, 'st_' + s.file, () => s.on, v => { s.on = v; ap('set-startup', { file: s.file, on: v }); })));
      if (!APPS.startup.length) rows.push(inf('Start after sign-in', 'Nothing extra'));
      rows.push(hd('Android apps'));
      rows.push(APPS.android && APPS.android.ready ? inf('Android', 'Ready') : ac('Set up Android apps', () => dgOpen({ t: 'Android apps', x: 'Downloads Android once (about 1 GB). Then Android apps open like any other app.', btns: [
        { t: 'Set up', f() { dgClose(); toast('Setting up Android… this takes a while'); ap('android-setup').then(r => { toast(r.ok ? 'Android apps are ready' : (r.error || 'Setup failed')); loadApps(); }); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] })));
      rows.push(inf('Windows apps', 'Open a .exe file and it runs with Bottles'));
      rows.push(hd('Installed apps'));
      APPS.list.forEach(a => rows.push(ac(a.n + ' • ' + a.size, () => dgOpen({ t: a.n, x: a.id, btns: [
        { t: 'Uninstall', dn: 1, f() { dgClose(); toast('Removing ' + a.n + '…'); ap('uninstall', { id: a.id }).then(r => { toast(r.ok ? a.n + ' removed' : (r.error || 'Could not remove ' + a.n)); loadApps(); }); } },
        { t: 'Close', f() { dgClose(); } }] }))));
      return rows;
    }
  });

  // 21) Backup and reset: signed game-save backups (USB too), weekly auto backup, factory
  //     reset (admin, asks twice), local problem report.
  const bk = (op, x) => U.svc('backup', Object.assign({ op }, x || {}));
  let BK = [];
  const loadBk = () => bk('list').then(r => { BK = r.ok ? r.result : []; redraw(); });
  setTimeout(loadBk, 5000);
  bk('auto-get').then(r => { if (r.ok) put({ bk: !!r.result }); });
  watch('bk', v => bk('auto-set', { on: v }).then(r => toast(r.ok ? (v ? 'Weekly save backup on' : 'Weekly save backup off') : 'Could not change auto backup')));
  const gb2 = b => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB';
  cat('Backup and reset').r = () => {
    const rows = [hd('Game saves'), tg('Automatic backup (weekly)', 'bk'),
      ac('Back up now', () => { toast('Backing up your game saves…'); bk('backup').then(r => { toast(r.ok ? 'Backed up ' + r.result.files + ' files' : (r.error || 'Backup failed')); loadBk(); }); }),
      ac('Restore from USB', () => { toast('Choose the backup in the window that opens'); bk('import').then(r => { if (r.ok) { toast('Backup added. Restore it from the list'); loadBk(); } else if (r.error !== 'cancelled') toast(r.error); }); })];
    BK.slice(0, 8).forEach(b => rows.push(ac(b.name + ' • ' + gb2(b.size), () => dgOpen({ t: 'Backup ' + b.name, x: 'Saves can only be restored on this PC, and only if the backup was not changed.', btns: [
      { t: 'Restore', f() { dgClose(); toast('Restoring…'); bk('restore', { name: b.name }).then(r => toast(r.ok ? 'Restored ' + r.result.files + ' files' : r.error)); } },
      { t: 'Copy to USB', f() { dgClose(); toast('Choose the USB drive in the window that opens'); bk('export', { name: b.name }).then(r => { if (r.ok) toast('Copied to the drive'); else if (r.error !== 'cancelled') toast(r.error); }); } },
      { t: 'Close', dn: 1, f() { dgClose(); } }] }))));
    rows.push(hd('Help'));
    rows.push(ac('Create a problem report', () => { toast('Collecting information…'); bk('report').then(r => toast(r.ok ? 'Saved in your home folder: ' + r.result.file.split('/').pop() : 'Could not create the report')); }));
    rows.push(hd('Reset'));
    rows.push(ac('Factory reset', () => dgOpen({ t: 'Factory reset?', x: 'Erases every profile, their files, save backups, games and apps on this PC. Other disks are not touched. This cannot be undone.', btns: [
      { t: 'Continue', dn: 1, f() { dgClose(); setTimeout(() => dgOpen({ t: 'Are you sure?', x: 'UraxOS restarts and starts again from the beginning.', btns: [
        { t: 'Erase everything', dn: 1, f() { dgClose(); bk('factory-reset').then(r => { if (!r.ok) toast(r.error); }); } },
        { t: 'Cancel', f() { dgClose(); } }] }), 250); } },
      { t: 'Cancel', f() { dgClose(); } }] })));
    return rows;
  };

  // 22) Security and parental controls.
  const acc = (op, x) => U.svc('accounts', Object.assign({ op }, x || {}));
  let ME = { admin: false, limits: {}, used_today: 0 }, PROFILES = [];
  const loadSec = () => Promise.all([acc('limits_get'), acc('list')]).then(([m, l]) => {
    if (m.ok) ME = m.result;
    PROFILES = l.ok ? l.result.filter(p => !p.guest) : [];
    redraw();
  });
  setTimeout(loadSec, 3000);
  // Firewall state comes from systemd; changing it is admin-only (polkit).
  U.svc('security', { op: 'firewall' }).then(r => { if (r.ok) put({ fw: r.result }); });
  watch('fw', v => U.svc('security', { op: 'firewall-set', on: v }).then(r => { if (!r.ok) { toast('Only the administrator profile can change the firewall'); put({ fw: !v }); } }));
  cat('Security').r = () => [tg('Firewall', 'fw'),
    inf('App permissions', 'PC Mode taskbar: right-click an app > Quick Settings'),
    inf('Camera and microphone', 'An icon shows whenever an app uses them'),
    inf('Profile PIN', 'Locks your profile on the profile picker')];
  const DAILY = ['No limit', '1 hour', '2 hours', '3 hours', '4 hours'], BED = ['Off', '21:00 - 07:00', '22:00 - 07:00', '23:00 - 07:00'], AGE = ['All ages', '7+', '12+', '16+', '18+'];
  function limitsFor(p) {
    acc('limits_get', { user: p.user }).then(r => {
      if (!r.ok) { toast(r.error); return; }
      const L = r.result.limits, mins = +L.daily_minutes || 0;
      const cur = { d: mins ? (mins / 60) + (mins === 60 ? ' hour' : ' hours') : 'No limit', b: L.bedtime_from ? L.bedtime_from + ' - ' + L.bedtime_to : 'Off', a: L.age || 'All ages' };
      const step = (list, v) => list[(list.indexOf(v) + 1) % list.length];
      const save = () => acc('limits_set', { user: p.user, daily_minutes: cur.d === 'No limit' ? 0 : parseInt(cur.d, 10) * 60,
        bedtime_from: cur.b === 'Off' ? '' : cur.b.slice(0, 5), bedtime_to: cur.b === 'Off' ? '' : cur.b.slice(-5), age: cur.a }).then(x => { if (!x.ok) toast(x.error); });
      const draw = () => dgOpen({ t: 'Parental controls: ' + p.name, x: 'Used today: ' + r.result.used_today + ' min', list: true, btns: [
        { t: 'Daily play time', r: cur.d, f() { cur.d = step(DAILY, cur.d); save(); draw(); } },
        { t: 'Bedtime', r: cur.b, f() { cur.b = step(BED, cur.b); save(); draw(); } },
        { t: 'Age rating', r: cur.a, f() { cur.a = step(AGE, cur.a); save(); draw(); } },
        { t: r.result.admin ? 'Make standard profile' : 'Make administrator', f() { acc('set_admin', { user: p.user, on: !r.result.admin }).then(x => { dgClose(); toast(x.ok ? 'Done' : x.error); loadSec(); }); } },
        { t: 'Close', dn: 1, f() { dgClose(); } }] });
      draw();
    });
  }
  cat('Parental controls').r = () => {
    if (!ME.admin) {
      const L = ME.limits || {};
      return [inf('Play time today', ME.used_today + ' min' + (L.daily_minutes ? ' of ' + L.daily_minutes : '')),
        inf('Bedtime', L.bedtime_from ? L.bedtime_from + ' - ' + L.bedtime_to : 'Off'), inf('Changes', 'Ask the administrator')];
    }
    const rows = [inf('Administrators', 'Are never limited')];
    PROFILES.filter(p => p.user !== me).forEach(p => rows.push(ac(p.name, () => limitsFor(p))));
    if (rows.length === 1) rows.push(inf('Profiles', 'Create another profile to set limits'));
    return rows;
  };

  // 23) Personalization: more theme colors (shared with PC Mode through the profile prefs),
  //     wallpaper from a picture or a video (animated, PC Mode desktop).
  Object.assign(THEMES, { Orange: '#FF9F4A', Pink: '#FF6FB5', Red: '#FF5A5F', Gold: '#F2C14E', Teal: '#2EC4B6' });
  const _pers = cat('Personalization').r;
  cat('Personalization').r = () => _pers().map(row => {
    if (row.t === 'Theme') return se('Theme', 'theme', Object.keys(THEMES));
    if (row.t === 'Change wallpaper') return ac('Wallpaper (picture or video)', () => {
      toast('Choose a picture or a video in the window that opens');
      U.svc('media', { op: 'pick-wallpaper' }).then(r => { if (r.ok) { pref('wallpaper', r.result); toast('Wallpaper changed'); } });
    });
    return row;
  });
  watch('theme', () => applyS());

  // 24) Media: control whatever is playing (any app), from the Quick Menu.
  const media = op => U.svc('media', { op });
  let NOW = null;
  setInterval(() => { if (!document.hidden) media('now').then(r => { NOW = r.ok ? r.result : null; }); }, 4000);
  const MICO = '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>';
  const mediaRow = { t: () => NOW ? 'Now playing: ' + NOW.title : 'Media', p: MICO, get s() {
    if (!NOW) return [{ n: 'Nothing is playing', f() { qpClose(); } }];
    return [{ n: NOW.status === 'Playing' ? 'Pause' : 'Play', f() { media('play-pause'); } },
      { n: 'Next', f() { media('next'); } }, { n: 'Previous', f() { media('previous'); } },
      { n: (NOW.artist ? NOW.artist + ' • ' : '') + NOW.player, f() {} }];
  } };
  QRALL.splice(Math.max(0, QRALL.findIndex(r => r.t === 'Sound')), 0, mediaRow);

  // 25) Developer: SSH, remote desktop, Linux containers (Distrobox), system log.
  const dev2 = (op, x) => U.svc('devtools', Object.assign({ op }, x || {}));
  let DEV = null;
  let remoteAccess = {};
  let remoteBusy = false;
  dev2('remote-status').then(reply => { if (reply.ok) { remoteAccess = reply.result || {}; redraw(); } });
  // AI Full Control: AI tools on the local network (Claude Code, Codex) connect straight to
  // this device (svc/devtools -> urax-ai.service). It stays on across restarts until turned off.
  let AI = null;
  const loadAi = () => dev2('ai-status').then(r => { if (r.ok) { AI = r.result; redraw(); } });
  loadAi();
  async function setAi(on) {
    const r = await dev2('ai-set', { on });
    if (r.ok) { AI = r.result; toast('AI Full Control ' + (on ? 'on' : 'off')); }
    else toast(r.error || 'Could not change AI Full Control');
    redraw();
    if (on) setTimeout(loadAi, 4000);
  }
  const aiCopy = (what, label) => dev2('ai-copy', { what }).then(r => toast(r.ok ? label + ' copied' : (r.error || 'Could not copy')));
  async function setRemoteAccess(feature, on) {
    if (remoteBusy) return;
    remoteBusy = true;
    try {
      const reply = await dev2('remote-set', { feature, on });
      if (reply.ok) remoteAccess = reply.result || {};
      else toast(reply.error || 'Could not change remote access');
    } finally {
      remoteBusy = false;
      redraw();
    }
  }
  const loadDev = () => dev2('status').then(r => { if (r.ok) { DEV = r.result; put({ sshOn: DEV.ssh, rdpOn: DEV.rdp }); redraw(); } });
  setTimeout(loadDev, 6000);
  watch('sshOn', v => dev2('ssh-set', { on: v }).then(r => { if (!r.ok) { toast(r.error); put({ sshOn: !v }); } else toast('SSH ' + (v ? 'on' : 'off')); }));
  watch('rdpOn', v => dev2('rdp-set', { on: v }).then(r => { if (!r.ok) { toast(r.error); put({ rdpOn: !v }); } else toast('Remote desktop ' + (v ? 'on' : 'off')); }));
  SC.splice(SC.indexOf(cat('About')), 0, {
    n: 'Developer', d: 'SSH, remote desktop, AI Full Control, Linux containers and logs',
    i: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
    r: () => {
      // AI status can change while Settings is closed (the owner stops an AI with Options / Esc).
      if (!loadAi.at || Date.now() - loadAi.at > 3000) { loadAi.at = Date.now(); loadAi(); }
      if (!DEV) return [inf('Developer', 'Reading…')];
      const rows = [inf('This PC', DEV.host + (DEV.ips.length ? ' • ' + DEV.ips[0] : '')),
        tg('SSH (remote terminal)', 'sshOn'), tg('Remote desktop (RDP)', 'rdpOn'),
        tg('FTP', null, () => !!remoteAccess.ftp?.on, on => setRemoteAccess('ftp', on))];
      if (remoteAccess.ftp?.on) {
        rows.push(inf('FTP address', 'ftp://' + remoteAccess.ftp.address + ':' + remoteAccess.ftp.port),
                  inf('FTP login', 'Anonymous · approve on the console · UraxOS Share'));
      }
      rows.push(tg('Log live', null, () => !!remoteAccess.logs?.on, on => setRemoteAccess('logs', on)));
      if (remoteAccess.logs?.on) rows.push(inf('Log live address', 'http://' + remoteAccess.logs.address + ':' + remoteAccess.logs.port));
      rows.push(hd('AI Full Control'));
      rows.push(tg('AI Full Control', null, () => !!AI?.on, on => {
        if (!on) return setAi(false);
        dgOpen({ t: 'Turn on AI Full Control?', x: 'AI tools on your local network (Claude Code, Codex) that have the token get full control of this device: commands as administrator, files, screen, mouse and keyboard. It stays on after restarts until you turn it off here.',
          btns: [{ t: 'Turn on', f() { dgClose(); busyRun('AI Full Control', setAi(true)); } }, { t: 'Cancel', dn: 1, f() { dgClose(); redraw(); } }] });
      }));
      if (AI?.on) {
        if (AI.stopped) rows.push(ac('AI stopped by you • Allow AI control again', () => dev2('ai-allow').then(r => {
          if (r.ok) { AI = r.result; toast('The AI can control this device again'); redraw(); } else toast(r.error || 'Could not allow it'); })));
        rows.push(inf('Status', AI.running ? 'Running • stays on after restarts' : 'Starting…'),
                  inf('Address', 'http://' + (AI.ip || '?') + ':' + AI.port + '/mcp'),
                  ac('Pair a computer (2 minutes)', () => dev2('ai-pair').then(r => {
                    if (!r.ok) { toast(r.error || 'Could not start pairing'); return; }
                    dgOpen({ t: 'Pair a computer', x: 'For the next 2 minutes, a computer on this network can fetch the token once from http://' + (r.result.ip || '?') + ':' + r.result.port + '/pair. Tell your AI tool (Claude Code or Codex) to pair with this address.',
                      btns: [{ t: 'Done', f() { dgClose(); } }] });
                  })),
                  ac('Copy command for Claude Code', () => aiCopy('claude', 'Claude Code command')),
                  ac('Copy settings for Codex (config.toml)', () => aiCopy('codex', 'Codex settings')),
                  ac('Copy token', () => aiCopy('token', 'Token')),
                  ac('New token', () => dgOpen({ t: 'Make a new token?', x: 'AI tools set up with the old token stop working until you set them up again.',
                    btns: [{ t: 'New token', f() { dgClose(); dev2('ai-new-token').then(r => { if (r.ok) { AI = r.result; toast('New token made'); redraw(); } else toast(r.error); }); } },
                           { t: 'Cancel', dn: 1, f() { dgClose(); } }] })));
      }
      rows.push(hd('Linux containers (Distrobox)'));
      DEV.boxes.forEach(b => rows.push(ac(b.n + ' • ' + b.status, () => dev2('box-enter', { name: b.n }))));
      rows.push(ac('New container', () => dgOpen({ t: 'New Linux container', x: 'Runs another Linux inside UraxOS, with its own apps.', list: true,
        btns: ['ubuntu', 'arch', 'debian', 'fedora'].map(d => ({ t: d[0].toUpperCase() + d.slice(1), f() { dgClose(); toast('Creating ' + d + '… this can take a few minutes'); dev2('box-create', { distro: d }).then(r => { toast(r.ok ? d + ' is ready' : 'Could not create it'); loadDev(); }); } }))
          .concat([{ t: 'Cancel', dn: 1, f() { dgClose(); } }]) })));
      rows.push(hd('Logs'));
      rows.push(ac('System log (this start)', () => dev2('logs').then(r => dgOpen({ t: 'System log', html: () => '<pre style="text-align:left;max-height:50vh;overflow:auto;font-size:.6em;line-height:1.4;white-space:pre-wrap">' + (r.result || '').replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])) + '</pre>', btns: [{ t: 'Close', f() { dgClose(); } }] }))));
      return rows;
    }
  });

  // 26) Batch 20: more displays, scale, HDR tuning, mouse, cameras, USB AutoPlay, PC name, clock.
  const hw = (op, x) => U.svc('hw', Object.assign({ op }, x || {}));
  Object.assign(S, { mlayout: 'Extend right', dscale: '100%', sdrb: 50, wcg: false, mspeed: 50, mleft: false, mnat: false, mscroll: 30, autoplay: true, ntp: true });
  const LAYOUT = { 'Extend right': 'extend-right', 'Extend left': 'extend-left', 'Duplicate': 'duplicate', 'First screen only': 'only-first', 'Second screen only': 'only-second' };
  const _disp = cat('Display').r;
  cat('Display').r = () => {
    const rows = _disp();
    if (!DISP) return rows;
    rows.push(se('Scale', 'dscale', ['100%', '125%', '150%', '175%', '200%']));
    if (DISP.hdr) rows.push(sl('SDR brightness in HDR', 'sdrb'), tg('Wide color gamut', 'wcg'));
    rows.push(hd('Multiple screens'), se('Screens', 'mlayout', Object.keys(LAYOUT)));
    // Adjust Screen: TVs that cut off the picture's edges. Corner marks show while it is chosen.
    rows.splice(2, 0, se('Adjust Screen (screen edges)', 'ovs', OVS));
    return rows;
  };
  const OVS = ['0%', '1%', '2%', '3%', '4%', '5%', '6%', '7%', '8%', '9%', '10%'];
  S.ovs = S.ovs || '0%';
  // The PS4's HDMI bridge ignores the output overscan property (owner test 2026-12-11: value set,
  // picture unchanged, 4 s blackout each time), so the edges are done in the UI itself: the
  // whole page is drawn smaller, centred, by the chosen percentage on every side. No HDMI re-sync,
  // seen at once. Games are not shrunk: for them the TV's own picture-size setting is the fix.
  // The Quick Menu over a game (qm.html) reads the same value from localStorage.
  const ovsApplyUi = v => {
    const p = Math.max(0, Math.min(10, parseInt(v, 10) || 0));
    const de = document.documentElement;
    de.style.transformOrigin = '50% 50%';
    de.style.transform = p ? 'scale(' + (1 - p / 50) + ')' : '';
    try { localStorage.setItem('uxOvs', String(p)); } catch (e) {}
  };
  ovsApplyUi(S.ovs);
  watch('ovs', ovsApplyUi);
  {
    const marks = document.createElement('div');
    marks.id = 'uxadj';
    marks.innerHTML = '<i></i><i></i><i></i><i></i><b>Move ‹ › until the white corners just fit on your screen</b>';
    document.body.appendChild(marks);
    const css = document.createElement('style');
    css.textContent = '#uxadj{position:fixed;inset:0;z-index:2147483646;pointer-events:none;display:none}html.uxadj #uxadj{display:block}' +
      '#uxadj i{position:absolute;width:9vh;height:9vh;border:0.8vh solid #fff;box-shadow:0 0 1.5vh rgba(0,0,0,.6)}' +
      '#uxadj i:nth-child(1){left:var(--ovs,0%);top:var(--ovs,0%);border-right:0;border-bottom:0}#uxadj i:nth-child(2){right:var(--ovs,0%);top:var(--ovs,0%);border-left:0;border-bottom:0}' +
      '#uxadj i:nth-child(3){left:var(--ovs,0%);bottom:var(--ovs,0%);border-right:0;border-top:0}#uxadj i:nth-child(4){right:var(--ovs,0%);bottom:var(--ovs,0%);border-left:0;border-top:0}' +
      '#uxadj b{position:absolute;left:50%;top:3vh;transform:translateX(-50%);background:rgba(0,0,0,.75);color:#fff;font:500 2.6vh system-ui;padding:1vh 2vh;border-radius:1vh}';
    document.head.appendChild(css);
    const adjOn = () => {
      const focused = setOpen && sf && (sRows()[sri] || {}).k === 'ovs';
      document.documentElement.classList.toggle('uxadj', !!(focused && !qpo));
      // The marks are drawn inside the scaled page, at its corners: the owner raises the value
      // until all four are fully on the TV.
      marks.style.setProperty('--ovs', '0%');
    };
    const draw = sDraw, close = setClose;
    sDraw = function () { const r = draw.apply(this, arguments); adjOn(); return r; };
    setClose = function () { const r = close.apply(this, arguments); adjOn(); return r; };
    setInterval(adjOn, 250);
  }
  watch('dscale', v => DISP && hw('scale', { output: DISP.name, scale: parseInt(v, 10) / 100 }));
  watch('sdrb', v => DISP && hw('hdr-tune', { output: DISP.name, sdr: 100 + v * 4 }));
  watch('wcg', v => DISP && hw('hdr-tune', { output: DISP.name, wcg: v }));
  watch('mlayout', v => hw('layout', { mode: LAYOUT[v] }).then(r => { toast(r.ok ? 'Screens: ' + v : (r.error || 'Could not change the screens')); loadDisp(); }));

  // Mouse (applied again at every sign-in from the profile's prefs), cameras, AutoPlay.
  hw('input-apply');
  hw('input-get').then(r => {
    const v = r.ok && r.result.values;
    if (v && v.speed != null) put({ mspeed: Math.round((v.speed + 1) * 50), mleft: !!v.leftHanded, mnat: !!v.natural, mscroll: Math.round((v.scroll || 1) * 20) });
  });
  watch('mspeed', v => hw('input-set', { key: 'speed', value: v / 50 - 1 }));
  watch('mleft', v => hw('input-set', { key: 'leftHanded', value: v }));
  watch('mnat', v => hw('input-set', { key: 'natural', value: v }));
  watch('mscroll', v => hw('input-set', { key: 'scroll', value: Math.max(0.1, v / 20) }));
  let CAMS = [];
  hw('cameras').then(r => { CAMS = r.ok ? r.result : []; });
  const _dev3 = cat('Devices').r;
  cat('Devices').r = () => {
    const rows = _dev3();
    rows.push(hd('Mouse'), sl('Pointer speed', 'mspeed'), tg('Left-handed buttons', 'mleft'), tg('Natural scrolling', 'mnat'), sl('Scroll speed', 'mscroll'));
    rows.push(hd('Cameras'));
    if (CAMS.length) CAMS.forEach(c => rows.push(ac(c, () => U.launch('flatpak run org.kde.kamoso'))));
    else rows.push(inf('Cameras', 'None connected'));
    rows.push(hd('USB drives'), tg('AutoPlay (ask what to do)', 'autoplay'));
    return rows;
  };
  KEEP.push('autoplay');
  const seenDrives = new Set();
  let firstDrives = true;
  setInterval(() => !document.hidden && hw('drives').then(r => {
    const list = ((r.ok && r.result) || []).map(d => Object.assign({}, d, { label: safe(d.label) }));
    list.forEach(d => {
      if (seenDrives.has(d.dev)) return;
      seenDrives.add(d.dev);
      if (firstDrives || !S.autoplay) return;
      nNotify({ app: 'System', ty: 'sys', t: d.label + ' connected', x: d.photos ? 'Photos found. Import them?' : 'Open it in Files?', sticky: 1,
        open: () => dgOpen({ t: d.label + ' (' + d.size + ')', x: 'What should happen with this drive?', list: true, btns: [
          ...(d.photos ? [{ t: 'Import photos and videos', f() { dgClose(); toast('Importing…'); hw('import-photos', { path: d.path }).then(x => toast(x.ok ? 'Imported ' + x.result.copied + ' files to Pictures' : 'Import failed')); } }] : []),
          { t: 'Open in Files', f() { dgClose(); U.launch('urax-shell --window files ' + shq(d.path)); } },
          { t: 'Safely remove', f() { dgClose(); hw('eject', { dev: d.dev }).then(x => toast(x.ok ? d.label + ' can be unplugged now' : x.error)); } },
          { t: 'Do nothing', dn: 1, f() { dgClose(); } }] }) });
    });
    [...seenDrives].forEach(dev => { if (!list.some(d => d.dev === dev)) seenDrives.delete(dev); });
    firstDrives = false;
  }), 8000);

  // About: rename the PC. Time and language: automatic time, or set the clock by hand.
  const _about = cat('About').r;
  cat('About').r = () => [ac('Device name: ' + ((DEV && DEV.host) || 'UraxOS'), () => dgOpen({ t: 'Rename this PC', x: 'Letters, numbers and dashes', input: { ph: 'New name' }, btns: [
    { t: 'Rename', f() { const v = $('#dgin').value.trim(); dgClose(); hw('rename', { name: v }).then(r => { toast(r.ok ? 'This PC is now ' + v : r.error); if (r.ok) loadDev(); }); } },
    { t: 'Cancel', dn: 1, f() { dgClose(); } }] }))].concat(_about().map(r =>
      r.t === 'System' ? inf('System', 'UraxOS ' + (UPD ? UPD.version : '…')) : r));  // not "0.5 (simulator)"
  const _time = cat('Time and language').r;
  cat('Time and language').r = () => {
    const rows = _time();
    rows.splice(1, 0, tg('Set time automatically', 'ntp'), ac('Set the time and date', () => {
      const now = new Date(), def = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0') + ' ' + now.toTimeString().slice(0, 5);
      dgOpen({ t: 'Set the time', x: 'Format: YYYY-MM-DD HH:MM (for example ' + def + ')', input: { ph: def }, btns: [
        { t: 'Set', f() { const v = $('#dgin').value.trim() || def; dgClose(); hw('set-time', { iso: v }).then(r => { toast(r.ok ? 'Time set' : (r.error || 'Use YYYY-MM-DD HH:MM')); if (r.ok) put({ ntp: false }); }); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
    }));
    return rows;
  };
  watch('ntp', v => hw('ntp', { on: v }).then(r => { if (!r.ok) { toast('Only the administrator profile can change this'); put({ ntp: !v }); } }));

  // 27) Batch 21: hotspot, DNS, metered, proxy, VPN files, data usage, airplane mode.
  const nx = (op, x) => U.svc('netx', Object.assign({ op }, x || {}));
  let NX = null, USE = {};
  const DNSN = { 'Automatic': 'auto', 'Cloudflare': 'cloudflare', 'Google': 'google', 'Quad9': 'quad9', 'Family safe (blocks adult sites)': 'family' };
  Object.assign(S, { hotspot: false, dnsm: 'Automatic', metered: false, airplane: false });
  const loadNx = () => Promise.all([nx('status'), nx('usage')]).then(([s, u]) => {
    if (s.ok) {
      NX = s.result;
      const d = Object.keys(DNSN).find(k => NX.dns && DNSN[k] !== 'auto' && NX.dns.includes(({ cloudflare: '1.1.1.1', google: '8.8.8.8', quad9: '9.9.9.9', family: '1.1.1.3' })[DNSN[k]]));
      put({ hotspot: NX.hotspot, metered: !!NX.metered, airplane: NX.airplane, dnsm: d || 'Automatic' });
    }
    if (u.ok) USE = u.result;
    redraw();
  });
  setTimeout(loadNx, 4000);
  setInterval(() => nx('usage'), 300000);  // keep counting in the background
  const fmtB = b => b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(0) + ' MB';
  const _net = cat('Network').r;
  cat('Network').r = () => {
    // The design's fixed sample rows (IP 192.168.1.24, "UraxOS-PC", a fake speed test and a
    // fake VPN switch) give way to the real connection; device name lives in About.
    const fake = ['Ethernet', 'IP address', 'Device name', 'VPN', 'Connection test'];
    const rows = _net().filter(r => !fake.includes(typeof r.t === 'function' ? '' : r.t));
    rows.push(inf('Connection', NX ? (NX.connection ? NX.connection + (NX.type === 'ethernet' ? ' (cable)' : '') : 'Not connected') : '…'),
      inf('IP address', NX ? (NX.ip || '—') : '…'));
    rows.push(hd('Internet sharing'), tg('Mobile hotspot', 'hotspot'));
    rows.push(hd('Advanced'), se('DNS', 'dnsm', Object.keys(DNSN)), tg('Metered connection', 'metered'), tg('Airplane mode', 'airplane'),
      ac('Proxy' + (NX && NX.proxy === 'manual' ? ': on' : ': off'), () => dgOpen({ t: 'Proxy', x: 'Type host:port, or leave empty to turn the proxy off', input: { ph: 'proxy.example.com:8080' }, btns: [
        { t: 'Save', f() { const v = $('#dgin').value.trim(); dgClose(); const [h, p] = v.split(':'); nx('proxy', v ? { mode: 'manual', host: h, port: p } : { mode: 'none' }).then(r => { toast(r.ok ? (v ? 'Proxy on' : 'Proxy off') + '. Apps outside KDE use it after you sign in again' : r.error); loadNx(); }); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] })));
    rows.push(hd('VPN'));
    (NX ? NX.vpns : []).forEach(v => rows.push(tg(v.n, 'vpn_' + v.n, () => v.on, on => { v.on = on; nx('vpn', { name: v.n, on }).then(r => toast(r.ok ? v.n + (on ? ' connected' : ' disconnected') : 'Could not reach ' + v.n)); })));
    rows.push(ac('Add a VPN (WireGuard or OpenVPN file)', () => { toast('Choose the VPN file in the window that opens'); nx('vpn-import').then(r => { if (r.ok) { toast('VPN added'); loadNx(); } else if (r.error !== 'cancelled') toast(r.error); }); }));
    rows.push(hd('Data usage'));
    Object.entries(USE).forEach(([i, u]) => rows.push(inf(i, '↓ ' + fmtB(u.rx) + '  ↑ ' + fmtB(u.tx))));
    return rows;
  };
  watch('hotspot', v => {
    if (!v) { nx('hotspot', { on: false }).then(() => toast('Hotspot off')); return; }
    dgOpen({ t: 'Mobile hotspot', x: 'Other devices connect to "UraxOS" with this password (8+ characters)', input: { ph: 'Password', pw: 1 }, btns: [
      { t: 'Turn on', f() { const pw = $('#dgin').value; dgClose(); nx('hotspot', { on: true, ssid: 'UraxOS', password: pw }).then(r => { toast(r.ok ? 'Hotspot "UraxOS" is on' : r.error); if (!r.ok) put({ hotspot: false }); }); } },
      { t: 'Cancel', dn: 1, f() { dgClose(); put({ hotspot: false }); } }] });
  });
  watch('dnsm', v => nx('dns', { mode: DNSN[v] }).then(r => toast(r.ok ? 'DNS: ' + v : (r.error || 'Could not change DNS'))));
  watch('metered', v => nx('metered', { on: v }).then(r => { if (!r.ok) { toast(r.error || 'Could not change this'); put({ metered: !v }); } }));
  watch('airplane', v => nx('airplane', { on: v }).then(r => {
    if (!r.ok) { toast(r.error || 'Could not change airplane mode'); put({ airplane: !v }); return; }
    wifi = !v; bt = !v; last.wifi = wifi; last.bt = bt; stat(); toast('Airplane mode ' + (v ? 'on' : 'off'));
  }));

  // 28) Batch 22: app mode light/dark, theme presets, fonts, RGB lighting.
  const lk = (op, x) => U.svc('look', Object.assign({ op }, x || {}));
  Object.assign(S, { appmode: 'Dark', preset: 'Custom', rgbsync: false });
  KEEP.push('appmode', 'rgbsync');
  // A preset sets several things at once, like a Windows theme.
  const PRESETS = { 'Urax Night': { theme: 'Urax Blue', appmode: 'Dark' }, 'Desert': { theme: 'Gold', appmode: 'Light' },
    'Forest': { theme: 'Green', appmode: 'Dark' }, 'Sakura': { theme: 'Pink', appmode: 'Light' }, 'Ember': { theme: 'Orange', appmode: 'Dark' } };
  let FONTS = [];
  const loadFonts = () => lk('fonts').then(r => { FONTS = r.ok ? r.result : []; redraw(); });
  setTimeout(loadFonts, 5000);
  const _pers2 = cat('Personalization').r;
  cat('Personalization').r = () => {
    const rows = _pers2();
    const at = Math.max(0, rows.findIndex(x => x.t === 'Theme'));
    rows.splice(at, 0, se('Theme preset', 'preset', ['Custom', ...Object.keys(PRESETS)]));
    rows.splice(at + 2, 0, se('App mode', 'appmode', ['Dark', 'Light']));
    rows.push(hd('Lighting'), tg('Match RGB lights to the theme color', 'rgbsync'));
    rows.push(hd('Fonts'));
    FONTS.forEach(f => rows.push(ac(f, () => dgOpen({ t: f, x: 'Remove this font?', btns: [
      { t: 'Remove', dn: 1, f() { dgClose(); lk('font-remove', { file: f }).then(loadFonts); } }, { t: 'Cancel', f() { dgClose(); } }] }))));
    rows.push(ac('Add fonts', () => { toast('Choose font files in the window that opens'); lk('font-add').then(r => { if (r.ok) { toast(r.result + ' font(s) added'); loadFonts(); } else if (r.error !== 'cancelled') toast('Could not add fonts'); }); }));
    return rows;
  };
  watch('preset', v => { const p = PRESETS[v]; if (p) { put({ theme: p.theme }); pref('theme', p.theme); applyS(); S.appmode = p.appmode; } });
  watch('appmode', v => lk('appmode', { mode: v.toLowerCase() }).then(() => toast('Apps: ' + v.toLowerCase() + ' mode')));
  const rgb = () => {
    if (!S.rgbsync) return;
    lk('rgb', { color: THEMES[S.theme] || '#4FB3F6' }).then(r => {
      if (r.ok || r.error !== 'need-openrgb') { if (!r.ok) toast(r.error); return; }
      put({ rgbsync: false });
      dgOpen({ t: 'RGB lighting', x: 'This uses OpenRGB (from the store). Install it now?', btns: [
        { t: 'Install', f() { dgClose(); toast('Installing OpenRGB…'); U.launch('flatpak install --system -y --noninteractive flathub org.openrgb.OpenRGB'); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
    });
  };
  watch('rgbsync', rgb);
  watch('theme', rgb);

  // 29) Batch 23: profile picture, fingerprint, delete profiles, default apps, typing, email.
  const meS = (op, x) => U.svc('me', Object.assign({ op }, x || {}));
  let DEFS = null, MYACC = null;
  Object.assign(S, { spell: true, autocorrect: false });
  const loadMe = () => Promise.all([meS('defaults'), meS('typing-get'), acc('list')]).then(([d, t, l]) => {
    DEFS = d.ok ? d.result : null;
    if (t.ok) put({ spell: t.result.spell, autocorrect: t.result.autocorrect });
    MYACC = l.ok ? l.result.find(a => a.user === me) : null;
    if (MYACC) showHomeProfile(MYACC.name, MYACC.photo, AVC[MYACC.color % AVC.length]);
    Object.entries(DEFS || {}).forEach(([k, v]) => { const o = v.options.find(x => x.desktop === v.current); if (o) put({ ['def_' + k]: o.n }); });
    redraw();
  });
  setTimeout(loadMe, 6000);
  watch('spell', v => meS('typing-set', { key: 'spell', on: v }));
  watch('autocorrect', v => meS('typing-set', { key: 'autocorrect', on: v }));
  const _accs = cat('Accounts and services').r;
  cat('Accounts and services').r = () => {
    // Real PIN change; drop the design's simulated "connected services" (no real link yet).
    const rows = _accs().filter(r => r.ty !== 'sv' && r.t !== 'Connected services' && r.t !== 'Add another service')
      .map(r => r.t !== 'PIN' ? r : ac('PIN', () => dgOpen({ t: 'PIN', x: 'Type a new 4-digit PIN, or leave it empty to remove the PIN', input: { ph: '4 digits' }, btns: [
        { t: 'Save', f() { const v = $('#dgin').value.trim(); if (v && !/^\d{4}$/.test(v)) { dgC.err = 'The PIN has 4 digits.'; dgDraw(); return; }
          dgClose(); acc('set_pin', { user: me, pin: v || null }).then(r => toast(r.ok ? (v ? 'PIN changed' : 'PIN removed') : r.error)); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] })));
    rows.splice(1, 0,
      ac('Profile picture' + (MYACC && MYACC.photo ? ': set' : ''), () => { toast('Choose a picture in the window that opens'); meS('photo-pick').then(r => { if (r.ok) { toast('Profile picture changed'); loadMe(); } else if (r.error !== 'cancelled') toast(r.error); }); }),
      ac('Fingerprint' + (MYACC && MYACC.fingerprint ? ': added' : ''), () => dgOpen({ t: 'Fingerprint', x: 'Sign in with your finger instead of the PIN (needs a fingerprint reader).', btns: [
        { t: 'Add a finger', f() { dgClose(); meS('fp-enroll'); toast('Follow the steps in the window that opens'); } }, { t: 'Close', dn: 1, f() { dgClose(); } }] })),
      ac('Email and calendar', () => U.launch('flatpak run org.mozilla.Thunderbird')));
    if (ME.admin) {
      rows.push(hd('Other profiles'));
      PROFILES.filter(p => p.user !== me).forEach(p => rows.push(ac(p.name, () => dgOpen({ t: p.name, x: 'Delete this profile and all of its files? This cannot be undone.', btns: [
        { t: 'Delete profile', dn: 1, f() { dgClose(); acc('delete', { user: p.user }).then(r => { toast(r.ok ? p.name + ' deleted' : r.error); loadSec(); }); } },
        { t: 'Cancel', f() { dgClose(); } }] }))));
    }
    return rows;
  };
  const _apps2 = cat('Apps').r;
  cat('Apps').r = () => {
    const rows = _apps2();
    if (DEFS) {
      const at = rows.findIndex(x => x.t === 'Default browser');
      if (at >= 0) rows.splice(at, 1);
      const defs = [hd('Default apps')];
      Object.entries(DEFS).forEach(([k, v]) => { if (v.options.length) defs.push(se(k, 'def_' + k, v.options.map(o => o.n))); });
      rows.unshift(...defs);
    }
    return rows;
  };
  ['Web browser', 'Email', 'Music', 'Video', 'Photos', 'PDF', 'Text'].forEach(k => watch('def_' + k, v => {
    const o = DEFS && DEFS[k] && DEFS[k].options.find(x => x.n === v);
    if (o) meS('default-set', { kind: k, desktop: o.desktop }).then(r => toast(r.ok ? k + ': ' + v : 'Could not change the default app'));
  }));
  const _time2 = cat('Time and language').r;
  cat('Time and language').r = () => _time2().concat([hd('Typing'), tg('Spell check in apps', 'spell'), tg('Autocorrect', 'autocorrect')]);

  // 30) Batch 24: accessibility like Windows (saved per profile, re-applied at sign-in).
  const ay = (op, x) => U.svc('a11y', Object.assign({ op }, x || {}));
  const FILT = { 'Off': 'off', 'Red-green (protanopia)': 'protanopia', 'Green-red (deuteranopia)': 'deuteranopia', 'Blue-yellow (tritanopia)': 'tritanopia' };
  const PTR = { 'Normal': 24, 'Large': 36, 'Larger': 48, 'Largest': 72 };
  Object.assign(S, { mag: false, cfilt: 'Off', ptr: 'Normal', sticky: false, slowkeys: false, aflash: false, amono: false });
  ay('apply').then(r => {
    const a = (r.ok && r.result) || {};
    put({ mag: !!a.magnifier, cfilt: Object.keys(FILT).find(k => FILT[k] === a.filter) || 'Off', ptr: Object.keys(PTR).find(k => PTR[k] === a.pointer) || 'Normal',
      sticky: !!a.sticky, slowkeys: !!a.slowkeys, aflash: !!a.flash, amono: !!a.mono, sr: !!a.reader });
  });
  const _acc11 = cat('Accessibility').r;
  cat('Accessibility').r = () => _acc11().concat([
    hd('Vision'), tg('Magnifier (Win + plus / minus to zoom)', 'mag'), se('Color filters', 'cfilt', Object.keys(FILT)), se('Mouse pointer size', 'ptr', Object.keys(PTR)),
    hd('Hearing'), tg('Mono audio', 'amono'), tg('Flash the screen for alerts', 'aflash'),
    ac('Live captions', () => ay('captions').then(r => {
      if (r.ok) return;
      dgOpen({ t: 'Live captions', x: 'Captions for any sound, made on this PC (offline). Install Live Captions now?', btns: [
        { t: 'Install', f() { dgClose(); toast('Installing Live Captions…'); U.launch('flatpak install --system -y --noninteractive flathub net.sapples.LiveCaptions'); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
    })),
    hd('Keyboard'), tg('Sticky keys', 'sticky'), tg('Slow keys', 'slowkeys')]);
  watch('mag', v => ay('set', { key: 'magnifier', value: v }));
  watch('cfilt', v => ay('set', { key: 'filter', value: FILT[v] }));
  watch('ptr', v => ay('set', { key: 'pointer', value: PTR[v] }).then(() => toast('Pointer size: ' + v.toLowerCase())));
  watch('sticky', v => ay('set', { key: 'sticky', value: v }));
  watch('slowkeys', v => ay('set', { key: 'slowkeys', value: v }));
  watch('aflash', v => ay('set', { key: 'flash', value: v }));
  watch('amono', v => ay('set', { key: 'mono', value: v }).then(() => toast('Mono audio ' + (v ? 'on' : 'off'))));
  watch('sr', v => ay('set', { key: 'reader', value: v }).then(() => toast('Screen reader ' + (v ? 'on' : 'off'))));

  // 31) Batch 25: virus scan, Device Manager, OCR, Claude.
  const tl = (op, x) => U.svc('tools', Object.assign({ op }, x || {}));
  let SCAN = null;
  tl('scan-status').then(r => { SCAN = r.ok ? r.result : null; });
  const scanNow = where => { toast('Scanning for viruses… this can take a while'); tl('scan', { where }).then(r => {
    SCAN = r.ok ? r.result : SCAN;
    if (!r.ok) { toast(r.error || 'Scan failed'); return; }
    const n = r.result.infected.length;
    nNotify({ app: 'System', ty: 'sys', t: n ? n + ' threat(s) found' : 'No threats found', x: n ? r.result.infected.slice(0, 3).join(', ') : 'Your ' + where + ' folder is clean', sticky: n ? 1 : 0 });
    redraw();
  }); };
  const _sec2 = cat('Security').r;
  cat('Security').r = () => _sec2().concat([hd('Virus scan'),
    inf('Last scan', SCAN ? new Date(SCAN.when * 1000).toLocaleString() + ' • ' + (SCAN.infected.length ? SCAN.infected.length + ' threat(s)' : 'clean') : 'Never'),
    ac('Scan Downloads', () => scanNow('downloads')), ac('Full scan (home folder)', () => scanNow('home'))]);
  const _about2 = cat('About').r;
  cat('About').r = () => _about2().concat([ac('Device Manager (hardware list)', () => tl('hardware').then(r => {
    if (!r.ok) return;
    const html = Object.entries(r.result).map(([g, list]) => '<div style="text-align:left;margin:10px 0 4px;font-weight:700">' + window.uraxCommon.esc(g) + '</div>' +
      list.map(x => '<div style="text-align:left;color:#9FB3C8;font-size:.8em">• ' + window.uraxCommon.esc(x) + '</div>').join('')).join('');
    dgOpen({ t: 'Device Manager', html: () => '<div style="max-height:55vh;overflow:auto">' + html + '</div>', btns: [{ t: 'Close', f() { dgClose(); } }] });
  }))]);

  wifiConnect = n => connect(n, '');
  wifiJoin = function (n) {
    if (!n.lock || n.saved) { connect(n, ''); return; }
    dgOpen({ t: 'Connect to ' + n.s, x: 'Enter the network password', input: { ph: 'Password', pw: 1 }, btns: [
      { t: 'Connect', f() { const v = $('#dgin').value; if (v.length < 8) { dgC.err = 'Wi-Fi passwords have at least 8 characters.'; dgDraw(); return; } dgClose(); connect(n, v); } },
      { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
  };
})();

// In a PC Mode window (Settings > Power > Rest now) there is no console rest screen to show:
// rest straight away (a PC sleeps; the PS4 turns the screen off until a key or the mouse moves).
if (window.urax && window.urax.mode() === 'window' && typeof restEnter === 'function') {
  window.restEnter = () => window.urax.svc('settings', { op: 'rest-now' });
}

// Console Mode feedback: interface sounds (Settings > Sound), controller vibration
// (Settings > Devices > Vibration), and keeping rest mode away while the controller is used
// (Plasma does not count controller input as activity).
(function () {
  if (!window.urax || window.urax.mode() !== 'console' || typeof S === 'undefined') return;
  const U = window.urax;
  let ctx = null;
  const tone = (f, len, vol) => {
    if (!S.uis || document.hidden) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.start(t); o.stop(t + len + 0.02);
    } catch (e) { /* no audio device */ }
  };
  const buzz = ms => {
    if (!S.rumble) return;
    const p = (navigator.getGamepads ? navigator.getGamepads() : [])[0];
    const a = p && p.vibrationActuator;
    if (a && a.playEffect) a.playEffect('dual-rumble', { duration: ms, startDelay: 0, strongMagnitude: 0.15, weakMagnitude: 0.45 }).catch(() => {});
  };
  let awake = 0;
  const active = () => {
    const now = Date.now();
    if (now - awake > 90000) { awake = now; U.svc('settings', { op: 'stay-awake', seconds: 120 }); }
  };
  const wrap = (name, fn) => {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function () { try { fn(); } catch (e) { /* feedback must never break navigation */ } return orig.apply(this, arguments); };
  };
  wrap('move', () => { tone(880, 0.05, 0.05); active(); });
  wrap('qNav', () => { tone(880, 0.05, 0.05); active(); });
  wrap('ok', () => { tone(1320, 0.09, 0.07); buzz(35); active(); });
  wrap('back', () => { tone(620, 0.08, 0.06); active(); });
  // Rest now (Quick Menu, Power, Settings): after the rest screen shows, the PS4 turns the
  // screen off (a PC sleeps); a button press turns it back on.
  let restT = null;
  const _restEnter = window.restEnter, _restWake = window.restWake;
  if (typeof _restEnter === 'function') window.restEnter = function () {
    _restEnter.apply(this, arguments);
    clearTimeout(restT);
    restT = setTimeout(() => { if (typeof restOn !== 'undefined' && restOn) U.svc('settings', { op: 'rest-now' }); }, 3000);
  };
  if (typeof _restWake === 'function') window.restWake = function () {
    clearTimeout(restT);
    U.svc('settings', { op: 'rest-wake' });
    return _restWake.apply(this, arguments);
  };
})();

// KB & M Build: the controller as a keyboard and mouse for a game (svc/padmap + urax-padmap),
// in the Quick Menu (the app in front) and in Game settings. One controller button can press
// several keys at once. Also: Accessibility in the Quick Menu (the controller's touchpad as a
// mouse, controller as mouse in PC Mode, text size, contrast, motion), and the keyboard and
// mouse in Console Mode (wheel scrolls, right-click / mouse Back / Backspace go back).
(function () {
  const U = window.urax;
  if (!U || U.mode() !== 'console' || typeof QRALL === 'undefined') return;
  const pm = (op, x) => U.svc('padmap', Object.assign({ op }, x || {}));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const gidOf = it => String(it && (it.sid || it.key || it.n) || 'default');

  // Console Mode on screen: the controller belongs to the page, not to a game's mapping.
  const hold = () => pm('hold', { on: !document.hidden }).catch(() => {});
  document.addEventListener('visibilitychange', hold);
  setTimeout(hold, 4000);

  // ---- names and the keyboard ------------------------------------------------------------
  const INPUTS = [['cross', '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>', 'Cross'], ['circle', '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7.5"/></svg>', 'Circle'],
    ['square', '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="1.5"/></svg>', 'Square'], ['triangle', '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.5l8 14H4z"/></svg>', 'Triangle'],
    ['l1', 'L1', 'L1'], ['r1', 'R1', 'R1'], ['l2', 'L2', 'L2'], ['r2', 'R2', 'R2'], ['l3', 'L3', 'Left stick press'], ['r3', 'R3', 'Right stick press'],
    ['up', '↑', 'D-pad up'], ['down', '↓', 'D-pad down'], ['left', '←', 'D-pad left'], ['right', '→', 'D-pad right'],
    ['options', '≡', 'Options'], ['share', '⇪', 'Share'],
    ['ls_up', 'L↑', 'Left stick up'], ['ls_down', 'L↓', 'Left stick down'], ['ls_left', 'L←', 'Left stick left'], ['ls_right', 'L→', 'Left stick right'],
    ['rs_up', 'R↑', 'Right stick up'], ['rs_down', 'R↓', 'Right stick down'], ['rs_left', 'R←', 'Right stick left'], ['rs_right', 'R→', 'Right stick right']];
  const STICK = { keys: 'Keys (below)', mouse: 'Mouse pointer', scroll: 'Scroll wheel', off: 'Off' };
  const SPEEDS = [0.5, 0.75, 1, 1.5, 2, 3];
  const LBL = { KEY_ESC: 'Esc', KEY_MINUS: '-', KEY_EQUAL: '=', KEY_BACKSPACE: 'Backspace', KEY_TAB: 'Tab', KEY_LEFTBRACE: '[', KEY_RIGHTBRACE: ']',
    KEY_ENTER: 'Enter', KEY_LEFTCTRL: 'Ctrl', KEY_RIGHTCTRL: 'Right Ctrl', KEY_SEMICOLON: ';', KEY_APOSTROPHE: "'", KEY_GRAVE: '`',
    KEY_LEFTSHIFT: 'Shift', KEY_RIGHTSHIFT: 'Right Shift', KEY_BACKSLASH: '\\', KEY_COMMA: ',', KEY_DOT: '.', KEY_SLASH: '/',
    KEY_LEFTALT: 'Alt', KEY_RIGHTALT: 'Right Alt', KEY_SPACE: 'Space', KEY_CAPSLOCK: 'Caps Lock', KEY_NUMLOCK: 'Num Lock',
    KEY_SCROLLLOCK: 'Scroll Lock', KEY_SYSRQ: 'Print Screen', KEY_PAUSE: 'Pause', KEY_INSERT: 'Insert', KEY_DELETE: 'Delete',
    KEY_HOME: 'Home', KEY_END: 'End', KEY_PAGEUP: 'Page Up', KEY_PAGEDOWN: 'Page Down', KEY_UP: '↑', KEY_DOWN: '↓', KEY_LEFT: '←', KEY_RIGHT: '→',
    KEY_LEFTMETA: 'Win', KEY_RIGHTMETA: 'Right Win', KEY_COMPOSE: 'Menu', KEY_KPSLASH: 'Num /', KEY_KPASTERISK: 'Num *',
    KEY_KPMINUS: 'Num -', KEY_KPPLUS: 'Num +', KEY_KPENTER: 'Num Enter', KEY_KPDOT: 'Num .',
    KEY_MUTE: 'Mute', KEY_VOLUMEDOWN: 'Vol -', KEY_VOLUMEUP: 'Vol +', KEY_PREVIOUSSONG: '⏮', KEY_PLAYPAUSE: '⏯', KEY_NEXTSONG: '⏭',
    KEY_STOPCD: '⏹', KEY_CALC: 'Calc', KEY_MAIL: 'Mail', KEY_HOMEPAGE: 'Web',
    BTN_LEFT: 'Left click', BTN_RIGHT: 'Right click', BTN_MIDDLE: 'Wheel click', BTN_SIDE: 'Mouse Back', BTN_EXTRA: 'Mouse Forward',
    WHEEL_UP: 'Wheel up', WHEEL_DOWN: 'Wheel down', WHEEL_LEFT: 'Wheel left', WHEEL_RIGHT: 'Wheel right',
    MOUSE_UP: 'Pointer up', MOUSE_DOWN: 'Pointer down', MOUSE_LEFT: 'Pointer left', MOUSE_RIGHT: 'Pointer right' };
  for (let i = 0; i < 10; i++) LBL['KEY_' + i] = String(i);
  for (let i = 0; i < 10; i++) LBL['KEY_KP' + i] = 'Num ' + i;
  for (let i = 1; i <= 24; i++) LBL['KEY_F' + i] = 'F' + i;
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(c => { LBL['KEY_' + c] = c; });
  const label = n => LBL[n] || n.replace(/^KEY_/, '');
  const SHORT = { KEY_BACKSPACE: '⌫', KEY_CAPSLOCK: 'Caps', KEY_RIGHTCTRL: 'Ctrl', KEY_RIGHTSHIFT: 'Shift', KEY_RIGHTALT: 'Alt',
    KEY_RIGHTMETA: 'Win', KEY_SYSRQ: 'Prt\nSc', KEY_SCROLLLOCK: 'Scr\nLk', KEY_NUMLOCK: 'Num\nLk', KEY_INSERT: 'Ins', KEY_DELETE: 'Del',
    KEY_PAGEUP: 'Pg\nUp', KEY_PAGEDOWN: 'Pg\nDn', KEY_VOLUMEDOWN: 'Vol−', KEY_VOLUMEUP: 'Vol+', KEY_KPSLASH: '/', KEY_KPASTERISK: '*', KEY_KPMINUS: '-', KEY_KPPLUS: '+',
    KEY_KPENTER: 'Enter', KEY_KPDOT: '.' };
  for (let i = 0; i < 10; i++) SHORT['KEY_KP' + i] = String(i);
  const cap = n => SHORT[n] != null ? SHORT[n] : label(n);

  // A full-size (100%) keyboard: [name, x, y, w, h] in key units; the extra keys sit above it.
  const KB = [];
  const row = (y, x, keys) => keys.forEach(k => { if (typeof k === 'number') { x += k; return; } const [n, w = 1] = [].concat(k); KB.push([n, x, y, w, 1]); x += w; });
  const extra = ['KEY_PREVIOUSSONG', 'KEY_PLAYPAUSE', 'KEY_NEXTSONG', 'KEY_STOPCD', 'KEY_MUTE', 'KEY_VOLUMEDOWN', 'KEY_VOLUMEUP', 'KEY_CALC', 'KEY_MAIL', 'KEY_HOMEPAGE'];
  row(0, 0, extra.concat([0.5], Array.from({ length: 12 }, (_, i) => 'KEY_F' + (13 + i))));
  row(1.5, 0, ['KEY_ESC', 1, 'KEY_F1', 'KEY_F2', 'KEY_F3', 'KEY_F4', 0.5, 'KEY_F5', 'KEY_F6', 'KEY_F7', 'KEY_F8', 0.5, 'KEY_F9', 'KEY_F10', 'KEY_F11', 'KEY_F12', 0.25, 'KEY_SYSRQ', 'KEY_SCROLLLOCK', 'KEY_PAUSE']);
  row(2.75, 0, ['KEY_GRAVE', 'KEY_1', 'KEY_2', 'KEY_3', 'KEY_4', 'KEY_5', 'KEY_6', 'KEY_7', 'KEY_8', 'KEY_9', 'KEY_0', 'KEY_MINUS', 'KEY_EQUAL', ['KEY_BACKSPACE', 2], 0.25, 'KEY_INSERT', 'KEY_HOME', 'KEY_PAGEUP', 0.25, 'KEY_NUMLOCK', 'KEY_KPSLASH', 'KEY_KPASTERISK', 'KEY_KPMINUS']);
  row(3.75, 0, [['KEY_TAB', 1.5], 'KEY_Q', 'KEY_W', 'KEY_E', 'KEY_R', 'KEY_T', 'KEY_Y', 'KEY_U', 'KEY_I', 'KEY_O', 'KEY_P', 'KEY_LEFTBRACE', 'KEY_RIGHTBRACE', ['KEY_BACKSLASH', 1.5], 0.25, 'KEY_DELETE', 'KEY_END', 'KEY_PAGEDOWN', 0.25, 'KEY_KP7', 'KEY_KP8', 'KEY_KP9']);
  row(4.75, 0, [['KEY_CAPSLOCK', 1.75], 'KEY_A', 'KEY_S', 'KEY_D', 'KEY_F', 'KEY_G', 'KEY_H', 'KEY_J', 'KEY_K', 'KEY_L', 'KEY_SEMICOLON', 'KEY_APOSTROPHE', ['KEY_ENTER', 2.25], 3.5, 'KEY_KP4', 'KEY_KP5', 'KEY_KP6']);
  row(5.75, 0, [['KEY_LEFTSHIFT', 2.25], 'KEY_Z', 'KEY_X', 'KEY_C', 'KEY_V', 'KEY_B', 'KEY_N', 'KEY_M', 'KEY_COMMA', 'KEY_DOT', 'KEY_SLASH', ['KEY_RIGHTSHIFT', 2.75], 1.25, 'KEY_UP', 1.25, 'KEY_KP1', 'KEY_KP2', 'KEY_KP3']);
  row(6.75, 0, [['KEY_LEFTCTRL', 1.25], ['KEY_LEFTMETA', 1.25], ['KEY_LEFTALT', 1.25], ['KEY_SPACE', 6.25], ['KEY_RIGHTALT', 1.25], ['KEY_RIGHTMETA', 1.25], ['KEY_COMPOSE', 1.25], ['KEY_RIGHTCTRL', 1.25], 0.25, 'KEY_LEFT', 'KEY_DOWN', 'KEY_RIGHT', 0.25, ['KEY_KP0', 2], 'KEY_KPDOT']);
  KB.push(['KEY_KPPLUS', 21.75, 3.75, 1, 2], ['KEY_KPENTER', 21.75, 5.75, 1, 2]);
  // The mouse picture (svg-free PNG from the design pass) with its buttons as hot spots (% of the picture).
  const MOUSE = [['BTN_LEFT', 7, 3, 37, 41, 'left'], ['BTN_RIGHT', 56.5, 3, 37, 41, 'right'],
    ['WHEEL_UP', 44, 12.6, 12.6, 5.7, 'wheel', 'inset(12% 0 81.7% 0)'], ['BTN_MIDDLE', 44, 18.3, 12.6, 5.7, 'wheel', 'inset(18.3% 0 76% 0)'],
    ['WHEEL_DOWN', 44, 24, 12.6, 5.7, 'wheel', 'inset(24% 0 70.4% 0)'], ['BTN_EXTRA', 0, 34, 11, 12, 'side_front'], ['BTN_SIDE', 0, 47.5, 11, 10.5, 'side_back']];
  const MOUSE_MORE = ['WHEEL_LEFT', 'WHEEL_RIGHT', 'MOUSE_UP', 'MOUSE_DOWN', 'MOUSE_LEFT', 'MOUSE_RIGHT'];

  const css = el('style');
  css.textContent = '#kbm{position:absolute;inset:0;z-index:60;background:rgba(5,8,16,.86);backdrop-filter:blur(10px);display:none;color:#E8F1FB;font-family:Cairo,sans-serif}' +
    '#kbm.on{display:block}#kbm .kh{position:absolute;left:120px;top:70px;right:120px;display:flex;align-items:baseline;gap:24px}#kbm .kh b{font-size:44px;font-weight:700}#kbm .kh span{opacity:.6;font-size:24px}' +
    '#kbm .kl{position:absolute;left:120px;right:120px;top:160px;bottom:110px;overflow:hidden}' +
    '#kbm .kr{display:grid;grid-template-columns:84px 340px 1fr;align-items:center;column-gap:24px;height:66px;padding:0 24px;margin:0 0 10px;border-radius:14px;background:rgba(232,241,251,.06);font-size:25px;cursor:pointer}' +
    '#kbm .kr.fc{background:rgba(79,179,246,.22);box-shadow:inset 0 0 0 3px var(--blue,#4FB3F6)}' +
    '#kbm .kr .pg{width:84px;height:46px;box-sizing:border-box;border-radius:12px;display:grid;place-items:center;background:#1b2338;font-weight:700;font-size:23px}' +
    '#kbm .kr .pn{opacity:.9}#kbm .kr .kv{display:flex;gap:10px;align-items:center;flex-wrap:nowrap;overflow:hidden}' +
    '#kbm .kc{padding:4px 14px;border-radius:9px;background:#0e1424;box-shadow:inset 0 -3px 0 rgba(79,179,246,.35);font-size:21px;white-space:nowrap}' +
    '#kbm .kr .none{opacity:.4}#kbm .kr .sep{height:1px}#kbm .kf{position:absolute;left:120px;bottom:44px;opacity:.65;font-size:21px}' +
    '#kbp{position:absolute;inset:56px 64px;z-index:61;border-radius:28px;background:#0b0f1c;box-shadow:0 0 0 2px rgba(79,179,246,.35),0 30px 90px #000;display:none;--u:56px}#kbp.on{display:block}' +
    '#kbp .pt{position:absolute;left:56px;top:34px;display:flex;align-items:center;gap:16px;font-size:30px;font-weight:700}' +
    '#kbp .pt .pg{flex:none;width:auto;min-width:64px;height:48px;padding:0 14px;box-sizing:border-box;border-radius:12px;display:grid;place-items:center;background:#1b2338;font-size:24px}' +
    '#kbp .pc{position:absolute;left:56px;top:104px;display:flex;gap:10px;align-items:center;font-size:22px;height:44px}#kbp .pc .kc{font-size:20px}' +
    '#kbp .kb{position:absolute;left:56px;top:262px}' +
    '#kbp .k{position:absolute;box-sizing:border-box;border-radius:10px;background:#1a2236;box-shadow:inset 0 -4px 0 rgba(0,0,0,.45);display:grid;place-items:center;' +
    'font-weight:600;font-size:21px;line-height:1;color:#E8F1FB;cursor:pointer;transition:transform .08s,background .12s;white-space:nowrap}' +
    '#kbp .k span{display:block;text-align:center}#kbp .k.ex{background:#141b2c;color:#cfe0f3}' +
    '#kbp .k.sel{background:#2b5f8c;box-shadow:inset 0 -4px 0 rgba(0,0,0,.35),0 0 14px rgba(79,179,246,.6)}' +
    '#kbp .fc{outline:4px solid var(--blue,#4FB3F6);outline-offset:2px;transform:scale(1.06);z-index:2}' +
    '#kbp .ms{position:absolute;right:76px;top:150px;width:272px;height:512px}#kbp .ms img{width:100%;height:100%;pointer-events:none}' +
    '#kbp .ml{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .12s;-webkit-mask-size:100% 100%;mask-size:100% 100%;background:#4FB3F6;mix-blend-mode:screen}' +
    '#kbp .ml.sel{opacity:.55}#kbp .ml.fcm{opacity:.85;background:#6cc6ff}' +
    '#kbp .hs{position:absolute;cursor:pointer;border-radius:10px}#kbp .hs.fc{outline:none;transform:none}' +
    '#kbp .mm{position:absolute;right:56px;top:690px;width:312px;display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
    '#kbp .mb{height:46px;border-radius:10px;background:#1a2236;display:grid;place-items:center;font-size:17px;font-weight:600;cursor:pointer}#kbp .mb.sel{background:#2b5f8c}' +
    '#kbp .ft{position:absolute;left:56px;bottom:40px;display:flex;gap:14px;align-items:center}' +
    '#kbp .fb{height:54px;min-width:140px;padding:0 24px;border-radius:12px;background:#1a2236;display:grid;place-items:center;font-size:22px;font-weight:600;cursor:pointer}' +
    '#kbp .fb.pri{background:#2b5f8c}#kbp .hint{opacity:.55;font-size:19px;margin-left:16px}';
  document.head.appendChild(css);
  const box = el('div'); box.id = 'kbm';
  const pick = el('div'); pick.id = 'kbp';
  stage.append(box, pick);

  // ---- the mapping list ------------------------------------------------------------------
  const K = { on: false, map: null, id: '', name: '', live: false, i: 0, rows: [], top: 0, p: null };
  function rows() {
    const m = K.map, r = [{ k: 'on', n: 'KB & M Build', v: () => m.on ? 'On' : 'Off' },
      { k: 'lstick', n: 'Left stick', v: () => STICK[m.lstick] }, { k: 'rstick', n: 'Right stick', v: () => STICK[m.rstick] },
      { k: 'speed', n: 'Pointer speed', v: () => m.speed + 'x' }];
    INPUTS.forEach(([id, g, n]) => {
      if (id.startsWith('ls_') && m.lstick !== 'keys') return;
      if (id.startsWith('rs_') && m.rstick !== 'keys') return;
      r.push({ input: id, g, n });
    });
    return r;
  }
  function save() {
    clearTimeout(save.t);
    save.t = setTimeout(() => pm(K.live ? 'live' : 'set', { id: K.id, map: K.map }).then(r => { if (!r.ok) toast(r.error || 'Could not save the layout'); }), 250);
  }
  function draw() {
    K.rows = rows();
    K.i = Math.max(0, Math.min(K.i, K.rows.length - 1));
    const per = 10;
    if (K.i < K.top) K.top = K.i;
    if (K.i >= K.top + per) K.top = K.i - per + 1;
    box.innerHTML = '<div class="kh"><b>KB &amp; M Build</b><span>' + safeTxt(K.name) + '</span></div><div class="kl"></div>' +
      '<div class="kf">Up/Down: choose  •  Left/Right: change  •  A / Enter: pick keys  •  B / Esc: done</div>';
    const list = box.querySelector('.kl');
    K.rows.slice(K.top, K.top + per).forEach((r, j) => {
      const k = K.top + j, d = el('div', 'kr' + (k === K.i ? ' fc' : ''));
      if (r.input) {
        const keys = (K.map.buttons[r.input] || []);
        d.innerHTML = '<span class="pg">' + r.g + '</span><span class="pn">' + r.n + '</span><span class="kv">' +
          (keys.length ? keys.map(x => '<span class="kc">' + safeTxt(label(x)) + '</span>').join('<span>+</span>') : '<span class="none">Not used</span>') + '</span>';
      } else d.innerHTML = '<span></span><span class="pn">' + r.n + '</span><span class="kv">‹ ' + r.v() + ' ›</span>';
      d.onclick = () => { K.i = k; okRow(); };
      list.appendChild(d);
    });
  }
  const safeTxt = s => (uraxCommon && uraxCommon.esc ? uraxCommon.esc(s) : String(s));
  function cycle(dx) {
    const r = K.rows[K.i], m = K.map;
    if (!r || r.input) return;
    if (r.k === 'on') m.on = !m.on;
    else if (r.k === 'speed') { const i = SPEEDS.indexOf(m.speed); m.speed = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 2 : i) + (dx < 0 ? -1 : 1)))]; }
    else { const o = Object.keys(STICK), i = o.indexOf(m[r.k]); m[r.k] = o[(i + (dx < 0 ? -1 : 1) + o.length) % o.length]; }
    save(); draw();
  }
  function okRow() { const r = K.rows[K.i]; if (!r) return; if (r.input) openPick(r); else cycle(1); }
  function open(id, name, live) {
    pm('get', { id }).then(r => {
      if (!r.ok) { toast(r.error || 'KB & M Build is not available'); return; }
      Object.assign(K, { on: true, map: r.result, id, name, live, i: 0, top: 0 });
      draw(); box.classList.add('on');
      pm('status').then(s => { if (s.ok && s.result && s.result.error) toast(s.result.error); });
    });
  }
  function close() { if (K.p) { closePick(); return; } K.on = false; box.classList.remove('on'); save(); }

  // ---- the key picker (keyboard left, mouse right, extra keys above the keyboard) ---------
  const U_PX = 56;
  function openPick(r) {
    K.p = { input: r.input, keys: (K.map.buttons[r.input] || []).slice(), f: 0 };
    const first = K.p.keys[0] || 'KEY_ESC';
    pick.innerHTML = '<div class="pt"><span class="pg">' + r.g + '</span>' + r.n + '</div><div class="pc"></div><div class="kb"></div><div class="ms"><img src="kbm-mouse.png" alt=""></div><div class="mm"></div>' +
      '<div class="ft"><span class="fb pri" data-a="done">Done</span><span class="fb" data-a="clear">Clear</span><span class="hint">A: add or remove  •  up to 4 keys pressed together  •  B: done</span></div>';
    const kb = pick.querySelector('.kb');
    KB.forEach(([n, x, y, w, h]) => {
      // One type scale: single letters and digits large, words sized to fit their key.
      const t = cap(n), lines = t.split('\n'), len = Math.max(...lines.map(l => [...l].length)), top = y === 0;
      const kw = w * U_PX - 7, fs = len <= 2 && lines.length === 1 ? 21 : Math.max(12, Math.min(lines.length > 1 ? 13 : 16, Math.floor((kw - 14) / (len * 0.58))));
      const k = el('div', 'k' + (top ? ' ex' : ''), '<span>' + lines.map(safeTxt).join('<br>') + '</span>');
      k.style.fontSize = fs + 'px';
      k.dataset.n = n;
      k.style.cssText += ';left:' + x * U_PX + 'px;top:' + (top ? 0 : (y - 0.25) * U_PX) + 'px;width:' + (w * U_PX - 7) + 'px;height:' + ((top ? 0.85 : h) * U_PX - 7) + 'px';
      kb.appendChild(k);
    });
    const ms = pick.querySelector('.ms');
    MOUSE.forEach(([n, x, y, w, h, m, clip]) => {
      const l = el('div', 'ml'); l.dataset.for = n;
      const url = 'url(kbm-mask-' + m + '.png)';
      l.style.cssText = '-webkit-mask-image:' + url + ';mask-image:' + url + (clip ? ';clip-path:' + clip : '');
      ms.appendChild(l);
    });
    MOUSE.forEach(([n, x, y, w, h]) => { const s = el('div', 'hs'); s.dataset.n = n; s.title = label(n); s.style.cssText = 'left:' + x + '%;top:' + y + '%;width:' + w + '%;height:' + h + '%'; ms.appendChild(s); });
    const mm = pick.querySelector('.mm');
    MOUSE_MORE.forEach(n => { const b = el('span', 'mb', label(n)); b.dataset.n = n; mm.appendChild(b); });
    pick.querySelectorAll('[data-n],[data-a]').forEach(e => { e.onclick = () => { K.p.f = items().indexOf(e); pDraw(); pOk(); }; });
    K.p.f = Math.max(0, items().findIndex(e => e.dataset.n === first));
    pick.classList.add('on');
    pDraw();
  }
  const items = () => [...pick.querySelectorAll('[data-n],[data-a]')];
  function pDraw() {
    const it = items(), keys = K.p.keys;
    it.forEach((e, j) => { e.classList.toggle('fc', j === K.p.f); if (e.dataset.n) e.classList.toggle('sel', keys.includes(e.dataset.n)); });
    const fcN = it[K.p.f] && it[K.p.f].dataset.n;
    pick.querySelectorAll('.ml').forEach(l => { l.classList.toggle('sel', keys.includes(l.dataset.for)); l.classList.toggle('fcm', l.dataset.for === fcN); });
    pick.querySelector('.pc').innerHTML = keys.length ? 'Presses: ' + keys.map(x => '<span class="kc">' + safeTxt(label(x)) + '</span>').join('<span>+</span>') : '<span style="opacity:.5">Presses nothing</span>';
  }
  function pNav(dx, dy) {
    // Move to the nearest key in that direction (works across keyboard, mouse and buttons).
    const it = items(), cur = it[K.p.f].getBoundingClientRect(), cx = cur.left + cur.width / 2, cy = cur.top + cur.height / 2;
    // Keys in the same row (or column) come first, so Right from Space goes to Alt, not to N.
    let best = -1, bd = Infinity;
    it.forEach((e, j) => {
      if (j === K.p.f) return;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
      const along = dx ? x * dx : y * dy;
      if (along <= 2) return;
      const lap = dx ? Math.min(r.bottom, cur.bottom) - Math.max(r.top, cur.top) : Math.min(r.right, cur.right) - Math.max(r.left, cur.left);
      const d = (lap > 4 ? 0 : 100000) + along + (dx ? Math.abs(y) : Math.abs(x)) * 2.5;
      if (d < bd) { bd = d; best = j; }
    });
    if (best >= 0) { K.p.f = best; pDraw(); }
  }
  function pOk() {
    const e = items()[K.p.f];
    if (!e) return;
    if (e.dataset.a === 'done') { closePick(); return; }
    if (e.dataset.a === 'clear') { K.p.keys = []; pDraw(); return; }
    const n = e.dataset.n, keys = K.p.keys, i = keys.indexOf(n);
    if (i >= 0) keys.splice(i, 1);
    else if (keys.length >= 4) { toast('Up to 4 keys on one button'); return; }
    else keys.push(n);
    pDraw();
  }
  function closePick() {
    K.map.buttons[K.p.input] = K.p.keys;
    K.p = null;
    pick.classList.remove('on');
    save(); draw();
  }

  // ---- controller, keyboard and mouse while the editor is open ----------------------------
  const nav = (dx, dy) => { if (K.p) pNav(dx, dy); else if (dy) { K.i = Math.max(0, Math.min(K.rows.length - 1, K.i + dy)); draw(); } else cycle(dx); };
  const _qNav = qNav, _ok = ok, _back = back;
  qNav = function (dx, dy) { if (K.on) { nav(dx, dy); return; } return _qNav.apply(this, arguments); };
  ok = function () { if (K.on) { K.p ? pOk() : okRow(); return; } return _ok.apply(this, arguments); };
  back = function () { if (K.on) { close(); return; } return _back.apply(this, arguments); };
  // Console Mode's own keys already reach qNav / ok / back (and move for Left / Right).
  const _move = move;
  move = function (d) { if (K.on) { nav(d, 0); return; } return _move.apply(this, arguments); };
  addEventListener('keydown', e => {
    if (!K.on || /^(Arrow|Enter$|Escape$| $)/.test(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === 'Backspace' && !e.repeat) back();
  }, true);

  // ---- Quick Menu: KB & M Build for the app in front, and Accessibility -------------------
  const appNow = () => (typeof apps !== 'undefined' && apps[idx]) || null;
  const kbmRow = { t: 'KB & M Build', p: '<rect x="2.5" y="6" width="13" height="9" rx="1.5"/><path d="M5 9h1M8 9h1M11 9h1M5 12h7"/><rect x="17" y="8" width="4.5" height="8" rx="2.2"/><path d="M19.25 8v3"/>',
    act: 1, hide: () => !appOpen, f() { qpClose(); const a = appNow(); open(gidOf(a), a ? a.n : 'App', true); } };
  let TP = { found: false, enabled: true, speed: 0, tap: true }, DESK = false;
  const tpLoad = () => pm('touchpad-get').then(r => { if (r.ok) TP = r.result; }).catch(() => {});
  const deskLoad = () => pm('status').then(r => { if (r.ok) DESK = !!r.result.desktop; }).catch(() => {});
  setTimeout(() => { tpLoad(); deskLoad(); }, 7000);
  const onoff = v => v ? 'On' : 'Off';
  const SPD = [[-0.6, 'Slow'], [0, 'Normal'], [0.6, 'Fast']];
  const spdName = v => (SPD.reduce((a, b) => Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a))[1];
  const tpSet = x => pm('touchpad-set', x).then(r => {
    if (!r.ok) { toast(r.error || 'Could not change the touchpad'); return; }
    TP = r.result;
    if (!TP.found) toast('No controller touchpad found. Connect a PlayStation controller.');
    if (typeof qsDraw === 'function' && qpo) qsDraw();
  });
  const setS = (k, v) => { S[k] = v; if (typeof applyS === 'function') applyS(); if (typeof saveState === 'function') try { saveState(); } catch (_) {} if (qpo) qsDraw(); };
  const FONTS = ['Small', 'Medium', 'Large'];
  const accessRow = { t: 'Accessibility', p: '<circle cx="12" cy="5" r="2"/><path d="M5 9h14M12 9v6M8 21l4-6 4 6"/>', s: [
    { get n() { return 'Touchpad as mouse: ' + onoff(TP.enabled); }, f() { tpSet({ enabled: !TP.enabled }); } },
    { get n() { return 'Touchpad speed: ' + spdName(TP.speed); }, f() { const i = SPD.findIndex(x => x[1] === spdName(TP.speed)); tpSet({ speed: SPD[(i + 1) % SPD.length][0] }); } },
    { get n() { return 'Tap to click: ' + onoff(TP.tap); }, f() { tpSet({ tap: !TP.tap }); } },
    { get n() { return 'Controller as mouse (PC Mode): ' + onoff(DESK); }, f() {
      pm('desktop', { on: !DESK }).then(r => { if (r.ok) { DESK = r.result.desktop; toast(DESK ? 'Right stick moves the pointer, R2 clicks, left stick scrolls' : 'Controller as mouse is off'); if (qpo) qsDraw(); } }); } },
    { get n() { return 'Text size: ' + (S.font || 'Medium'); }, f() { setS('font', FONTS[(FONTS.indexOf(S.font || 'Medium') + 1) % FONTS.length]); } },
    { get n() { return 'High contrast: ' + onoff(S.contrast); }, f() { setS('contrast', !S.contrast); } },
    { get n() { return 'Reduce motion: ' + onoff(S.motion); }, f() { setS('motion', !S.motion); } }] };
  const at = Math.max(0, QRALL.findIndex(r => r.t === 'Power'));
  QRALL.splice(at, 0, accessRow);
  const appAt = QRALL.findIndex(r => r.ap);
  QRALL.splice(appAt >= 0 ? appAt + 1 : 1, 0, kbmRow);

  // ---- Game settings ("Set Up"): KB & M Build per game ------------------------------------
  if (typeof LCFG !== 'undefined' && typeof libSetCycle === 'function') {
    LCFG.push(['kbm', 'KB & M Build', ['Off', 'On', 'Edit layout…']]);
    const ON = {};
    const _draw = libSetDraw;
    libSetDraw = function () {
      const it = libDet;
      if (it && it.cfg) {
        const id = gidOf(it);
        if (!(id in ON)) { ON[id] = 'Off'; pm('get', { id }).then(r => { if (r.ok) { ON[id] = r.result.on ? 'On' : 'Off'; if (libDet === it) libSetDraw(); } }); }
        it.cfg.kbm = ON[id];
      }
      return _draw.apply(this, arguments);
    };
    const _cycle = libSetCycle;
    libSetCycle = function (dx) {
      const it = libDet, row = LCFG[libSi];
      if (!it || !row || row[0] !== 'kbm') return _cycle.apply(this, arguments);
      const id = gidOf(it), before = ON[id] || 'Off';
      const next = row[2][(row[2].indexOf(before) + (dx < 0 ? -1 : 1) + row[2].length) % row[2].length];
      if (next === 'Edit layout…') { open(id, it.n, false); return; }
      ON[id] = next;
      pm('get', { id }).then(r => { if (r.ok) pm('set', { id, map: Object.assign(r.result, { on: next === 'On' }) }); });
      libSetDraw();
    };
  }

  // ---- keyboard and mouse in Console Mode --------------------------------------------------
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable); };
  const busy = () => (typeof kbOn !== 'undefined' && kbOn) || (typeof restOn !== 'undefined' && restOn);
  let wheelAt = 0;
  addEventListener('wheel', e => {
    if (busy() || typing() || e.ctrlKey) return;
    const now = performance.now();
    if (now - wheelAt < 140) return;
    wheelAt = now;
    const d = Math.sign(e.deltaY || e.deltaX);
    if (!d) return;
    const lists = K.on || qpo || dgOn || (typeof libOpen !== 'undefined' && libOpen) || (typeof galOpen !== 'undefined' && galOpen) || (typeof setOpen !== 'undefined' && setOpen);
    if (lists) qNav(0, d); else if (typeof move === 'function') move(d);
  }, { passive: true });
  addEventListener('contextmenu', e => { if (typing()) return; e.preventDefault(); if (!busy()) back(); });
  addEventListener('mouseup', e => { if (e.button === 3) { e.preventDefault(); back(); } });
  addEventListener('keydown', e => {
    if (K.on || e.key !== 'Backspace' || typing() || busy() || e.repeat) return;
    e.preventDefault(); back();
  });
})();

// Console Mode and PC Mode as separate sessions (urax-plasma-session): switching closes one
// mode's apps and starts the other mode in the same sign-in, so a game in Console Mode never
// shares the CPU and memory with the PC Mode desktop.
(function () {
  const U = window.urax;
  if (!U || U.mode() !== 'console' || !window.uraxSessionKind) return;
  const names = () => new Promise(res => U.windows(list => res((Array.isArray(list) ? list : [])
    .map(w => String(w.title || w.app || '').replace(/[<>&"]/g, '').slice(0, 40)).filter(Boolean))));
  const go = to => {
    toast(to === 'pc' ? 'Switching to PC Mode…' : 'Switching to Console Mode…');
    U.svc('session', { op: 'switch-mode', to }).then(r => { if (!r.ok) toast(r.error || 'Could not switch'); });
  };
  const ask = (to, stay) => names().then(open => {
    const target = to === 'pc' ? 'PC Mode' : 'Console Mode', here = to === 'pc' ? 'Console Mode' : 'PC Mode';
    // Nothing open: nothing to lose, so no question (the owner had chosen the switch already).
    if (!open.length) { go(to); return; }
    const list = open.length ? ' Open now: ' + open.slice(0, 5).join(', ') + (open.length > 5 ? ' and ' + (open.length - 5) + ' more' : '') + '.' : '';
    dgOpen({ t: 'Switch to ' + target + '?', x: here + ' closes so ' + target + ' gets the whole system.' + list + (open.length ? ' Save your work first.' : ''), btns: [
      { t: 'Switch', f() { dgClose(); go(to); } },
      { t: 'Stay in ' + here, dn: 1, f() { dgClose(); stay(); } }] });
  });
  window.uraxSessionKind.then(kind => {
    if (kind === 'console') {
      // The PC Mode tile, the Quick Menu and Power > PC Mode all come through pcOpen.
      pcOpen = function () { qpClose(); ask('pc', () => {}); };
    } else if (kind === 'pc') {
      // In PC Mode this page only starts when asked for (the console tile, the PS button):
      // offer the switch, or go straight back to the desktop.
      const offer = () => { if (!document.hidden) ask('console', () => U.pcMode()); };
      document.addEventListener('visibilitychange', offer);
      setTimeout(offer, 2500);
    }
  });
})();

// Quick Menu over a game (Console Mode): holding PS while a game or app is in front shows only
// the Quick Menu, over a snapshot of the game taken just before (main.cpp captureScreen; a
// see-through console window is not possible on the PS4). Closing the menu brings the game back;
// an item that opens a console screen (Settings, Library, a dialog...) ends the overlay and shows
// the console as usual.
(function () {
  const U = window.urax;
  if (!U || U.mode() !== 'console' || typeof qpOpen !== 'function') return;
  const css = document.createElement('style');
  css.textContent =
    // The console window is see-through (main.cpp): over a game the game itself shows, live.
    'html{background:#000}html.qov,html.qov body{background:transparent!important}' +
    'html.qov #stage{background:var(--qov-bg,none) center/cover no-repeat!important}' +
    'html.qov #stage>*:not(#qp):not(#dg):not(#kb):not(#toast):not(#nwrap):not(#cm):not(#uxrec){opacity:0!important;pointer-events:none!important}' +
    'html.qov #stage::after{content:"";position:absolute;inset:0;background:rgba(0,0,0,.25);pointer-events:none;z-index:1}';
  document.head.appendChild(css);
  const root = document.documentElement;
  let gameWin = null;
  const consoleBusy = () => !!(qpo || (typeof setOpen !== 'undefined' && setOpen) || (typeof libOpen !== 'undefined' && libOpen) ||
    (typeof galOpen !== 'undefined' && galOpen) || (typeof dgOn !== 'undefined' && dgOn) || (typeof kbOn !== 'undefined' && kbOn));
  // An item whose screen comes after a slow service reply (Friends, a dialog) opened after the
  // game was already back in front, hidden behind it (Codex audit #8): bring the console back.
  const _dgOpen = dgOpen;
  dgOpen = function () {
    const r = _dgOpen.apply(this, arguments);
    if (document.hidden && performance.now() - (window.uxResumedAt || -1e9) < 5000) U.consoleMode();
    return r;
  };
  window.qpOverlay = function (snapshot, homeIfNone) {
    window.uxOverlay = true;  // set at once: the console's window tidy-up must not minimize the game
    U.windows(list => {
      list = (Array.isArray(list) ? list : []).filter(w => !/^uraxos/i.test(w.app || ''));
      const g = list.find(w => w.active) || list.find(w => w.full && !w.min) || list.find(w => !w.min);
      // Nothing running: a short press shows Home, a held one the plain Quick Menu over Home.
      if (!g) { window.uxOverlay = false; if (!homeIfNone) qpOpen(); return; }
      gameWin = g.app;
      root.style.setProperty('--qov-bg', snapshot ? 'url("' + String(snapshot).replace(/["\\]/g, '') + '")' : 'none');
      root.classList.add('qov');
      qpOpen();
    });
  };
  const close = qpClose;
  qpClose = function () {
    close.apply(this, arguments);
    if (!root.classList.contains('qov')) return;
    setTimeout(() => {
      root.classList.remove('qov');
      window.uxOverlay = false;
      if (!consoleBusy() && gameWin) { window.uxRaise(gameWin); window.uxResumedAt = performance.now(); }  // back to the game
      gameWin = null;
    }, 80);
  };
})();

// 24) The running game in the Quick Menu (return / close it from Home too), the OPTIONS button on
// a Home tile like the PS4 (Close application, Saved data, Information, Delete), and several
// saves per PS4 game (owner decisions 2026-12-10).
(function () {
  const U = window.urax;
  if (!U || U.host !== 'uraxos' || U.mode() !== 'console' || typeof QRALL === 'undefined') return;
  // svc/installer answers inside the service wrapper ({ok, result: {ok, ...}}): unwrap it.
  const inst = (op, x) => U.svc('installer', Object.assign({ op }, x || {})).then(r => (r && r.ok && r.result && typeof r.result === 'object' && 'ok' in r.result) ? r.result : r);
  const ses = (op, x) => U.svc('session', Object.assign({ op }, x || {}));
  const tidOf = s => (String(s || '').match(/\b([A-Z]{4}\d{5})\b/) || [])[1];
  const libFor = tid => (typeof LIB !== 'undefined' ? LIB : []).find(x => x.exec && x.exec.includes('--launch-ps4 ' + tid));
  const gb = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
  const when = t => t ? new Date(t * 1000).toLocaleDateString() : '';

  // What is running: the first app window that is not UraxOS itself (a full-screen one first).
  let RUN = null;
  function refresh(cb) {
    U.windows(list => {
      list = (Array.isArray(list) ? list : []).filter(w => w.app && !/^uraxos/i.test(w.app));
      const g = list.find(w => w.full || /shadps4/i.test(w.app + ' ' + w.title)) || list[0];
      if (!g) RUN = null;
      else {
        const tid = tidOf(g.title);
        const it = tid ? libFor(tid) : null;
        RUN = { app: g.app, tid, name: (it && it.n) || (tid ? 'PS4 game' : (g.title || g.app)) };
      }
      if (cb) cb();
    });
  }
  function closeRunning(run, done) {
    // Ask the window to close first (a clean exit); a PS4 game that ignores it is ended after 4 s.
    ses('close-app', { app: run.app });
    toast('Closing ' + run.name + '…');
    if (!run.tid) { setTimeout(() => { refresh(done); }, 1500); return; }
    setTimeout(() => inst('ps4-running').then(r => {
      const still = r.ok && (r.result || []).includes(run.tid);
      (still ? inst('ps4-close', { tid: run.tid }) : Promise.resolve()).then(() => { toast(run.name + ' closed'); refresh(done); });
    }), 4000);
  }
  function askClose(run, done) {
    dgOpen({ t: 'Close ' + run.name + '?', x: 'Progress you have not saved in the game is lost.', btns: [
      { t: 'Close', f() { dgClose(); closeRunning(run, done); } },
      { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
  }

  // Quick Menu: the running game at the top, on Home too (the PS4 shows it there).
  // Short in the Quick Menu row: "Minecraft: PlayStation®4 Edition" -> "Minecraft".
  const shortName = n => {
    const s = String(n || '').replace(/\s*[:\-–]?\s*PlayStation\s*®?\s*4\s*Edition\b/i, '').replace(/\s*(PS4|PlayStation\s*®?\s*4)\s*$/i, '').trim() || String(n || '');
    return s.length > 22 ? s.slice(0, 21) + '…' : s;
  };
  const runRow = {
    t: () => (RUN ? shortName(RUN.name) : 'Game'),
    p: '<path d="M6.5 8h11a4.5 4.5 0 0 1 0 9h-11a4.5 4.5 0 0 1 0-9zM8.5 10.5v4M6.5 12.5h4"/><circle cx="15.5" cy="11.5" r=".6"/><circle cx="17.5" cy="13.5" r=".6"/>',
    hide: () => !RUN,
    get s() { return [
      { n: 'Return to game', f() {
        const over = document.documentElement.classList.contains('qov'), app = RUN && RUN.app;
        qpClose();
        if (!over && app) window.uxRaise(app);
      } },
      { n: 'Close game', f() { const run = RUN; qpClose(); if (run) askClose(run); } },
      ...(RUN && RUN.tid ? [{ n: 'Saved data', f() { const run = RUN; qpClose(); if (run && run.tid) savesUI(run.tid, run.name); } }] : [])]; },
  };
  // A PS4 game behind Home or the Quick Menu is held (svc/installer ps4-pause): shadPS4 reads the
  // controller without window focus and keeps its sound going, so on the PS4's model the game
  // waits while the console is in front. Held only when the console itself is the active window,
  // let go before the game comes back (uxRaise) and whenever the game is active again.
  // Software-drawn page animations keep new raster tiles in memory without end (measured on the
  // PS4: the full-screen background zoom and the power ring grew the page ~1 MB/s, 1.5 GB after
  // 25 min). On small-memory devices the background stays still; behind an app nothing moves.
  const calm = document.createElement('style');
  calm.textContent = '.uxcalm .bg,.uxcalm #pw{animation:none!important}.uxcalm .bg{transform:scale(1.05)}'
    + '.uxquiet *,.uxquiet *::before,.uxquiet *::after{animation-play-state:paused!important}';
  document.head.appendChild(calm);
  if (((window.__URAX_SYS || {}).memGB || 16) <= 8) document.documentElement.classList.add('uxcalm');
  let held = false;
  const setHeld = on => { if (on === held) return; held = on; inst('ps4-pause', { on }); };
  function syncHeld() {
    U.windows(list => {
      list = Array.isArray(list) ? list : [];
      const act = list.find(w => w.active);
      const game = list.some(w => w.app && !/^uraxos/i.test(w.app) && tidOf(w.title));
      // Nothing of the console is seen while another app is in front: stop its animations.
      document.documentElement.classList.toggle('uxquiet', !!act && !/^uraxos/i.test(act.app || ''));
      if (!game) { held = false; return; }
      if (act) setHeld(/^uraxos/i.test(act.app || ''));
    });
  }
  const _raise = window.uxRaise;
  window.uxRaise = app => { setHeld(false); _raise(app); };
  inst('ps4-pause', { on: false });  // a shell that restarted never leaves a game held
  // (U.onWindows keeps one listener, protectConsole: poll instead.)
  document.addEventListener('visibilitychange', syncHeld);
  setInterval(syncHeld, 1000);
  QRALL.splice(0, 0, runRow);
  const _qpOpen = qpOpen;
  qpOpen = function () {
    const self = this, args = arguments;
    refresh(() => _qpOpen.apply(self, args));
  };

  // Several saves per PS4 game.
  function savesUI(tid, name) {
    inst('saves', { tid }).then(r => {
      if (!r.ok) { toast(r.error || 'Could not read the saves'); return; }
      const { saves, running } = r.result;
      dgOpen({ t: 'Saved data • ' + name, list: true,
        x: running ? 'The game is running. Close it to switch saves; the one in use is marked.'
          : 'Each save is its own start. A new save starts the game like the first time; the others stay as they are.',
        btns: [
          ...saves.map(s => ({ t: s.name + (s.active ? ' • In use' : ''), r: gb(s.size), f() { dgClose(); saveItem(tid, name, s, running); } })),
          { t: 'New save', f() {
            dgClose();
            if (running) { toast('Close the game first'); return; }
            dgOpen({ t: 'New save', x: 'The game starts fresh with it, as the first time.', input: { ph: 'Save name' }, btns: [
              { t: 'Make and use it', f() { const v = $('#dgin').value.trim(); dgClose(); inst('save-new', { tid, name: v, use: true }).then(x => { toast(x.ok ? 'New save in use. Start the game to begin' : (x.error || 'Could not make it')); savesUI(tid, name); }); } },
              { t: 'Make it only', f() { const v = $('#dgin').value.trim(); dgClose(); inst('save-new', { tid, name: v }).then(x => { if (!x.ok) toast(x.error); savesUI(tid, name); }); } },
              { t: 'Cancel', dn: 1, f() { dgClose(); savesUI(tid, name); } }] });
          } },
          { t: 'Close', dn: 1, f() { dgClose(); } }] });
    });
  }
  function saveItem(tid, name, s, running) {
    let sure = false;
    const back = () => savesUI(tid, name);
    dgOpen({ t: s.name, x: (s.active ? 'In use. ' : '') + 'Made ' + when(s.made) + ' • ' + gb(s.size), list: true, btns: () => [
      ...(!s.active ? [{ t: 'Use this save', f() {
        if (running) { toast('Close the game first'); return; }
        dgClose(); inst('save-use', { tid, id: s.id }).then(x => { toast(x.ok ? s.name + ' is in use' : (x.error || 'Could not switch')); back(); });
      } }] : []),
      { t: 'Rename', f() {
        dgClose();
        dgOpen({ t: 'Rename save', input: { ph: s.name }, btns: [
          { t: 'Rename', f() { const v = $('#dgin').value.trim(); dgClose(); inst('save-rename', { tid, id: s.id, name: v }).then(x => { if (!x.ok) toast(x.error || 'Could not rename'); back(); }); } },
          { t: 'Cancel', dn: 1, f() { dgClose(); back(); } }] });
      } },
      ...(!s.active ? [{ t: sure ? 'Press again to delete' : 'Delete this save', dn: 1, f() {
        if (!sure) { sure = true; dgDraw(); return; }
        dgClose(); inst('save-delete', { tid, id: s.id }).then(x => { toast(x.ok ? 'Save deleted' : (x.error || 'Could not delete')); back(); });
      } }] : []),
      { t: 'Back', dn: 1, f() { dgClose(); back(); } }] });
  }

  // OPTIONS on a Home tile (PS4: the side menu of the highlighted application): a dialog with
  // side: true slides in as a panel on the right instead of the centred box.
  document.head.insertAdjacentHTML('beforeend', '<style>#dg.side{justify-items:end;align-items:stretch;padding:0;background:linear-gradient(90deg,rgba(3,6,12,.15),rgba(3,6,12,.7))}'
    + '#dg.side .dgb{width:560px;height:100%;box-sizing:border-box;border:0;border-left:3px solid var(--blue);padding:90px 40px 40px;justify-content:flex-start;animation:uxSide .28s cubic-bezier(.2,.9,.25,1)}'
    + '@keyframes uxSide{from{transform:translateX(60px);opacity:0}to{transform:none;opacity:1}}</style>');
  const _dgOpen = dgOpen;
  dgOpen = function (o) {
    const r = _dgOpen.apply(this, arguments);
    $('#dg').classList.toggle('side', !!(o && o.side));
    return r;
  };
  function tileOptions() {
    const a = apps[idx];
    if (!a) return;
    const tid = tidOf((a.exec || '').match(/--launch-ps4 [A-Z]{4}\d{5}/)?.[0]);
    refresh(() => {
      const running = RUN && (tid ? RUN.tid === tid : RUN.name === a.n) ? RUN : null;
      let sure = false;
      dgOpen({ t: a.n, side: true, list: true, btns: () => [
        ...(running ? [{ t: 'Close application', f() { dgClose(); askClose(running); } }] : []),
        ...(tid ? [{ t: 'Saved data', f() { dgClose(); savesUI(tid, a.n); } }] : []),
        { t: 'Information', f() {
          dgClose();
          if (!tid) { dgOpen({ t: a.n, x: (a.s || '') + (running ? ' • Running' : ''), btns: [{ t: 'Close', f() { dgClose(); } }] }); return; }
          inst('ps4-info', { tid }).then(r => {
            const i = r.ok ? r.result : {};
            dgOpen({ t: a.n, list: true, x: 'PS4 game', btns: [
              { t: 'Title ID', r: tid, f() {} },
              { t: 'Version', r: i.version || '—', f() {} },
              { t: 'Size', r: i.size ? gb(i.size) : '—', f() {} },
              { t: 'Add-ons', r: String((i.addons || []).length), f() {} },
              { t: 'Close', dn: 1, f() { dgClose(); } }] });
          });
        } },
        ...(tid ? [{ t: sure ? 'Press again to delete' : 'Delete', dn: 1, f() {
          if (running) { toast('Close the game first'); return; }
          if (!sure) { sure = true; dgDraw(); return; }
          dgClose(); toast('Deleting ' + a.n + '…');
          inst('ps4-delete', { tid }).then(r => toast(r.ok ? a.n + ' deleted. Its saved data stays' : (r.error || 'Could not delete')));
        } }] : []),
        { t: 'Close', dn: 1, f() { dgClose(); } }] });
    });
  }
  // Asked by the memory guard (main.cpp) once the page passed its limit: reload only when nobody
  // would see it. An app in front hides the console; Home left untouched for 10 minutes (no
  // dialog, menu or keyboard open) is a short blink nobody watches. Far past the limit (twice),
  // 3 minutes of quiet Home is enough.
  window.uxCanReload = mb => {
    if (document.documentElement.classList.contains('uxquiet')) return true;
    const idleMs = performance.now() - (window.__uxInputAt || 0);
    return homeIdle() && idleMs > (mb > 640 ? 180000 : 600000);
  };
  const homeIdle = () => !document.hidden && $('#boot').classList.contains('gone') && !qpo && !dgOn && !kbOn
    && !libOpen && !galOpen && !setOpen && !appOpen && !restOn && !nMode && !(typeof pcOn !== 'undefined' && pcOn)
    && !document.querySelector('#cm.on');
  let optWas = false;
  (function optPoll() {
    const p = getPad();
    const on = !!(p && p.buttons[9] && p.buttons[9].pressed);
    if (on && !optWas && homeIdle()) tileOptions();
    optWas = on;
    requestAnimationFrame(optPoll);
  })();
  window.uxTileOptions = tileOptions;
})();

// 25) Quick Menu › Sound like a console (owner request 2026-12-11): Volume is a slider (press
// Cross, move left/right, Cross or Circle to finish), Mute is a switch like AI Full Control, and
// Audio Output / Audio Input open a drop-down list of the devices. Also: the focus highlight
// moves at once (no fade), so fast moves never leave nothing highlighted, and Settings moves
// the highlight without redrawing the whole page.
(function () {
  const U = window.urax;
  if (!U || U.mode() !== 'console' || typeof QRALL === 'undefined') return;
  const svc = (op, x) => U.svc('settings', Object.assign({ op }, x || {}));
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const css = document.createElement('style');
  css.textContent =
    // Highlight: instant background/colour; the Quick Menu slides in quicker, all rows together.
    '.sr,.sli,.ltb,.gtb,#gmenu .mi,#lset .lsr,#kb .kk,#dg .bt{transition:none!important}' +
    '.qr{transition:opacity .16s,transform .2s cubic-bezier(.2,.9,.25,1)!important;transition-delay:0s!important}' +
    '.tile{transition-duration:.16s!important}' +
    '#qs .qr.uxa{height:auto;min-height:104px;flex-wrap:wrap;padding:14px 20px}' +
    '.uxa .uxl{flex:1}.uxa .uxv{font-size:34px;opacity:.85;max-width:430px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.uxbar{flex:1 0 100%;height:12px;border-radius:6px;background:rgba(232,241,251,.18);overflow:hidden}' +
    '.uxbar i{display:block;height:100%;background:var(--ink,#fff)}' +
    '.qr.uxadjust{outline:4px solid #fff;outline-offset:-4px}.qr.uxadjust .uxbar{height:18px}' +
    '.uxsw{width:84px;height:46px;border-radius:23px;background:rgba(232,241,251,.22);position:relative;flex:none}' +
    '.uxsw::after{content:"";position:absolute;left:5px;top:5px;width:36px;height:36px;border-radius:50%;background:#E8F1FB}' +
    '.uxsw.on{background:var(--blue)}.uxsw.on::after{left:43px}' +
    '#qs .qr.fc .uxsw{background:rgba(11,18,32,.25)}#qs .qr.fc .uxsw.on{background:#0B1220}#qs .qr.fc .uxsw.on::after{background:var(--blue)}' +
    '#qs .qr.fc .uxbar{background:rgba(11,18,32,.25)}#qs .qr.fc .uxbar i{background:#0B1220}' +
    '.uxdd{flex:1 0 100%;margin-top:8px;border-radius:16px;background:rgba(11,18,32,.35);padding:6px}' +
    '.uxdd div{font-size:32px;padding:10px 14px;border-radius:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.uxdd div.cur::before{content:"✓ "}.uxdd div.on{background:#E8F1FB;color:#0B1220}';
  document.head.appendChild(css);

  // ---- Sound state from the system --------------------------------------------------------
  let A = { outputs: [], inputs: [], muted: false };
  const load = () => svc('audio-get').then(r => {
    if (!r.ok) return;
    A = r.result;
    if (mode !== 'vol') window.uxSyncVolume(A.outputs.find(output => output.default)?.vol);
    if (qpo && isSound()) qsDraw();
  }).catch(() => {});
  let mode = null;  // null | 'vol' | { kind: 'out' | 'in', i }
  const isSound = () => typeof QR !== 'undefined' && QR[pr] === soundRow;
  const curName = list => (list.find(x => x.default) || {}).n || 'None';
  const ddHtml = kind => {
    if (!mode || mode.kind !== kind) return '';
    const list = kind === 'out' ? A.outputs : A.inputs;
    return '<div class="uxdd">' + (list.length ? list.map((x, k) => '<div class="' + (k === mode.i ? 'on ' : '') + (x.default ? 'cur' : '') + '">' + esc(x.n) + '</div>').join('') : '<div>No devices found</div>') + '</div>';
  };
  const pick = (kind, k) => {
    const list = kind === 'out' ? A.outputs : A.inputs, x = list[k];
    mode = null;
    if (!x) { qsDraw(); return; }
    list.forEach(d => { d.default = d === x; });
    qsDraw();
    svc('audio-default', kind === 'out' ? { id: x.id, kind: 'output' } : { id: x.id }).then(r => {
      toast(r.ok ? (kind === 'out' ? 'Audio output: ' : 'Audio input: ') + x.n : (r.error || 'Could not change the device'));
      load();
    });
  };
  const items = [
    { cls: 'uxa', html: () => '<span class="uxl">Volume</span><span class="uxv">' + (A.muted ? 'Muted' : vol + '%') + '</span><span class="uxbar"><i style="width:' + vol + '%"></i></span>',
      f() { mode = mode === 'vol' ? null : 'vol'; qsDraw(); } },
    { cls: 'uxa', html: () => '<span class="uxl">Mute</span><span class="uxsw' + (A.muted ? ' on' : '') + '"></span>',
      f() { const on = !A.muted; A.muted = on; qsDraw(); svc('audio-mute', { on }).then(r => { if (!r.ok) { A.muted = !on; qsDraw(); toast(r.error || 'Could not change mute'); } }); } },
    { cls: 'uxa', html: () => '<span class="uxl">Audio Output</span><span class="uxv">' + esc(curName(A.outputs)) + ' ▾</span>' + ddHtml('out'),
      f() { if (mode && mode.kind === 'out') { pick('out', mode.i); return; } mode = { kind: 'out', i: Math.max(0, A.outputs.findIndex(x => x.default)) }; qsDraw(); load(); } },
    { cls: 'uxa', html: () => '<span class="uxl">Audio Input</span><span class="uxv">' + esc(curName(A.inputs)) + ' ▾</span>' + ddHtml('in'),
      f() { if (mode && mode.kind === 'in') { pick('in', mode.i); return; } mode = { kind: 'in', i: Math.max(0, A.inputs.findIndex(x => x.default)) }; qsDraw(); load(); } }];
  // Over a game the PS button no longer goes Home, so the Quick Menu has a Home row.
  const rootEl = document.documentElement;
  QRALL.splice(0, 0, { t: 'Home', act: 1, p: '<path d="M4 11l8-7 8 7M6 10v9h12v-9"/>',
    hide: () => !rootEl.classList.contains('qov'),
    f() {
      rootEl.classList.remove('qov');
      window.uxOverlay = false;
      window.uxOverlayAt = 0;
      qpClose();
      U.windows(list => (Array.isArray(list) ? list : []).filter(w => w.canMin && !w.min && !/^uraxos/i.test(w.app || '')).forEach(w => U.winMinimize(w.id)));
    } });
  const soundRow = QRALL.find(r => r.t === 'Sound');
  if (!soundRow) return;
  soundRow.s = items;

  // The open slider / list takes the controller until Cross or Circle.
  const _draw = qsDraw;
  qsDraw = function (an) {
    _draw(an);
    if (!isSound()) return;
    const rows = document.querySelectorAll('#qs .qr');
    if (mode === 'vol' && rows[ps]) rows[ps].classList.add('uxadjust');
    if (mode && mode.kind && rows[ps]) rows[ps].classList.add('uxadjust');
  };
  const _nav = qNav, _ok = qOk, _back = qBack, _close = qpClose, _open = qpOpen;
  qNav = function (dx, dy) {
    if (qpo && pf && isSound() && mode) {
      if (mode === 'vol') {
        const d = dx || -dy;
        if (d) { if (A.muted) { A.muted = false; svc('audio-mute', { on: false }); } vol = Math.max(0, Math.min(100, vol + (d > 0 ? 5 : -5))); qsDraw(); }
        return;
      }
      const n = (mode.kind === 'out' ? A.outputs : A.inputs).length;
      if (dy && n) { mode.i = (mode.i + dy + n) % n; qsDraw(); }
      return;
    }
    return _nav(dx, dy);
  };
  qOk = function () {
    if (qpo && pf && isSound() && mode === 'vol') { mode = null; qsDraw(); return; }
    return _ok();
  };
  qBack = function () {
    if (qpo && pf && isSound() && mode) { mode = null; qsDraw(); return; }
    return _back();
  };
  qpClose = function () { mode = null; return _close.apply(this, arguments); };
  qpOpen = function () { mode = null; load(); return _open.apply(this, arguments); };
  load();

  // ---- Settings: move the highlight without rebuilding the page ----------------------------
  if (typeof sNav === 'function') {
    const _sNav = sNav;
    sNav = function (dx, dy) {
      if (!dx && dy && sf && !(typeof sdo !== 'undefined' && sdo)) {
        const rows = sRows();
        const idx = rows.map((r, k) => r.ty === 'hd' ? -1 : k).filter(k => k >= 0);
        const els = [...document.querySelectorAll('#sc .sr')];
        if ((rows[sri] || {}).k !== 'ovs' && els.length === idx.length && rows.some(sFocusable)) {
          let n = sri;
          do { n = (n + dy + rows.length) % rows.length; } while (!sFocusable(rows[n]));
          sri = n;
          els.forEach((e, j) => e.classList.toggle('fc', idx[j] === n));
          const el = els[idx.indexOf(n)];
          if (el) el.scrollIntoView({ block: 'nearest' });
          return;
        }
      }
      return _sNav(dx, dy);
    };
  }
})();
