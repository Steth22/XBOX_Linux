// UraxOS greeter glue: the boot animation and the "Who is using the device?" screen run before
// anyone is logged in (urax-shell --greeter under greetd). Profiles, PINs and new users go to
// urax-accountsd; choosing a profile starts that user's real session through greetd.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;
  let accounts = [];
  // Real profiles only: no simulator state from localStorage, no sample "User1", and no
  // sample game art behind the welcome screen.
  saveOff = true;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage unavailable */ }
  users.splice(0, users.length);
  apps.splice(0, apps.length, ...apps.filter(a => ['gallery', 'lib', 'pc'].includes(a.i)));
  idx = Math.min(idx, apps.length - 1);
  // The greeter's dialogs (first-run setup, Wi-Fi password) open while the boot layer
  // (#boot, z-index 30) still covers the stage, so lift the dialog above it.
  document.head.insertAdjacentHTML('beforeend', '<style>#dg{z-index:40}' +
    // The profile screens on UraxOS's wallpaper (dimmed), like PC Mode, instead of plain black.
    '#boot[data-s=users],#boot[data-s=new],#boot[data-s=pin],#boot[data-s=hi]{background:linear-gradient(rgba(0,0,0,.6),rgba(0,0,0,.6)),url("file:///usr/share/uraxos/wallpapers/urax-profiles.png") center/cover,url("file:///usr/share/uraxos/wallpapers/urax-default.png") center/cover #000}' +
    // Long names on two lines instead of "Sara Abdulra…".
    '.ui .un{white-space:normal;max-width:220px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.15}' +
    '</style>');
  // Controller button hints (the design showed keyboard keys only).
  const uh = document.querySelector('.s-users .uh');
  if (uh && typeof hint === 'function') uh.innerHTML = hint([['dph', 'Move'], ['x', 'Select']]);
  // While #boot is up the design sends keys and the pad to the profile list (bootKey, uMove,
  // uOk), so an open dialog never got input. Route them to the dialog instead.
  addEventListener('keydown', e => {
    if (!dgOn || $('#boot').classList.contains('gone') || e.repeat) return;
    const k = e.key, nav = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (nav) dgNav(nav[0], nav[1]);
    else if (k === 'Enter' || (k === ' ' && document.activeElement.tagName !== 'INPUT')) dgOk();
    else if (k === 'Escape') dgBack();
    else return;  // typing into the dialog's text box
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  const listMove = uMove, listOk = uOk;
  uMove = d => dgOn ? dgNav(d, 0) : listMove(d);
  uOk = () => dgOn ? dgOk() : listOk();
  let pad = {};
  (function dgPad() {  // up/down/back on the pad are not handled by the boot screen
    const p = dgOn && getPad();
    if (p) {
      const b = i => p.buttons[i] && p.buttons[i].pressed, ay = p.axes[1] || 0;
      const n = { u: b(12) || ay < -.6, d: b(13) || ay > .6, b: b(1) };
      if (n.u && !pad.u) dgNav(0, -1);
      if (n.d && !pad.d) dgNav(0, 1);
      if (n.b && !pad.b) dgBack();
      pad = n;
    }
    requestAnimationFrame(dgPad);
  })();

  function loadProfiles() {
    return U.svc('accounts', { op: 'list' }).then(r => {
      if (!r.ok) { toast('Profiles unavailable'); return; }
      accounts = r.result.filter(a => !a.guest);
      users.splice(0, users.length, ...accounts.map(a => ({ n: a.name, c: AVC[a.color % AVC.length], pin: a.has_pin ? '****' : '', user: a.user, password: a.password, photo: a.photo, fingerprint: a.fingerprint })));
    });
  }

  // A guest left over from a previous visit keeps nothing (plan 2.2).
  U.svc('accounts', { op: 'guest_end' });
  const ready = loadProfiles();

  // Power on by itself, then the design shows the boot animation and the profile picker.
  // A fresh install (no profiles yet) goes through first-time setup instead.
  const _showUsers = showUsers;
  let setupDone = false;
  showUsers = function () {
    ready.then(() => {
      if (!accounts.length && !setupDone) { setupDone = true; firstRun(); return; }
      _showUsers();
    });
  };

  // Backing out of a dialog on the profile screen (e.g. leaving first-time setup) must show the
  // profile list again (Guest, New user), not an empty screen.
  const _dgBack = dgBack;
  dgBack = function () {
    _dgBack();
    if ($('#boot').classList.contains('gone')) return;
    setTimeout(() => { if (!dgOn && $('#boot').dataset.s === 'users') _showUsers(); }, 300);
  };

  // ---- first-time setup: welcome, internet, first profile (the administrator) ----
  function firstRun() {
    setS('users');
    dgOpen({ t: 'Welcome to UraxOS', x: "Let's get you set up. It takes a minute.", btns: [
      { t: 'Start', f() { dgClose(); setTimeout(netStep, 250); } }] });
  }
  function netStep(rescan) {
    U.net(o => {
      const online = o && (o.wired === 'connected' || o.current);
      if (online) { profileStep(o.current ? 'Connected to Wi-Fi' : 'Connected by cable'); return; }
      const SAFE = { '<': '‹', '>': '›', '"': '”', "'": '’', '`': 'ˋ', '&': '＆' };
      const nets = ((o && o.nets) || []).slice(0, 8).map(n => Object.assign({}, n, { raw: n.s, s: String(n.s).replace(/[<>"'`&]/g, c => SAFE[c]) }));
      dgOpen({ t: 'Connect to the internet', x: nets.length ? 'Pick your Wi-Fi network.' : 'No Wi-Fi networks found. You can connect later in Settings.', list: true, btns: nets.map(n => ({
        t: n.s, r: n.lock ? 'Secured' : 'Open',
        f() { dgClose(); setTimeout(() => wifiAsk(n), 220); } })).concat([
        { t: 'Scan again', f() { dgClose(); setTimeout(() => netStep(true), 220); } },
        { t: 'Skip for now', dn: 1, f() { dgClose(); setTimeout(() => profileStep(''), 220); } }]) });
    }, rescan);
  }
  function wifiAsk(n) {
    const go = pw => { toast('Connecting to ' + n.s + '…'); U.wifiConnect(n.raw || n.s, pw, r => {
      if (r === 'ok') profileStep('Connected to ' + n.s);
      else { toast(r && r !== 'fail' ? r : 'Could not connect to ' + n.s); netStep(); } }); };
    if (!n.lock) { go(''); return; }
    dgOpen({ t: n.s, x: 'Enter the network password', input: { ph: 'Password', pw: 1 }, btns: [
      { t: 'Connect', f() { const v = $('#dgin').value; if (v.length < 8) { dgC.err = 'Wi-Fi passwords have at least 8 characters.'; dgDraw(); return; } dgClose(); go(v); } },
      { t: 'Back', dn: 1, f() { dgClose(); setTimeout(netStep, 220); } }] });
  }
  function profileStep(net) {
    dgOpen({ t: 'Create your profile', x: (net ? net + '. ' : '') + 'The first profile is the administrator: it can install updates and manage other profiles.', btns: [
      { t: 'Continue', f() { dgClose(); setTimeout(openNew, 220); } }] });
  }
  const pw = document.getElementById('pw');
  if (pw) setTimeout(() => pw.click(), 300);

  // Profile pictures on the picker and the PIN screen.
  const photoUrl = p => "center/cover no-repeat url('file://" + p.split('/').map(encodeURIComponent).join('/') + "')";
  const _uDraw = uDraw;
  uDraw = function () {
    _uDraw();
    document.querySelectorAll('#ul .ui .ua').forEach((el, i) => {
      const u = users[i];
      if (u && u.photo) { el.style.background = photoUrl(u.photo); el.textContent = ''; }
    });
  };
  // Fingerprint: on the PIN screen, a finger on the reader signs in too.
  const _uOk = uOk;
  uOk = function () {
    _uOk();
    const it = items()[us];
    if (!it || it.k !== 'u') return;
    const u = it.u;
    if (u.photo) { const pav = document.getElementById('pav'); if (pav) { pav.style.background = photoUrl(u.photo); pav.textContent = ''; } }
    if (u.pin && u.fingerprint) {
      $('#pm').textContent = 'Enter your PIN or touch the fingerprint reader';
      U.svc('me', { op: 'fp-verify', user: u.user }).then(r => { if (r.ok && $('#boot').dataset.s === 'pin') login(u); });
    }
  };

  // PIN: checked by the service (argon2id + lockout), never in the page.
  pDigit = function (d) {
    if (pbuf.length >= 4) return;
    pbuf += d;
    pDraw();
    if (pbuf.length < 4) return;
    U.svc('accounts', { op: 'verify_pin', user: pfor.user, pin: pbuf }).then(r => {
      const res = r.ok ? r.result : { ok: false, locked_for: 0 };
      if (res.ok) { login(pfor); return; }
      $('#pm').textContent = res.locked_for > 0 ? 'Too many tries. Wait ' + res.locked_for + ' s' : 'Wrong PIN';
      $('#pd').classList.remove('shk'); void $('#pd').offsetWidth; $('#pd').classList.add('shk');
      pbuf = ''; setTimeout(pDraw, 350);
    });
  };

  // New user: same checks as the design, then a real Linux profile.
  createUser = function () {
    const n = $('#nn').value.trim(), pn = $('#np').value.trim();
    if (!n) { $('#nm').textContent = 'Type a user name'; return; }
    if (pn && !/^\d{4}$/.test(pn)) { $('#nm').textContent = 'PIN must be 4 digits'; return; }
    $('#nm').textContent = 'Creating…';
    U.svc('accounts', { op: 'create', name: n, color: ncol, pin: pn || null }).then(r => {
      if (!r.ok) { $('#nm').textContent = r.error || 'Could not create the profile'; return; }
      loadProfiles().then(() => {
        us = Math.max(0, users.findIndex(u => u.user === r.result.user));
        document.activeElement && document.activeElement.blur();
        _showUsers();
      });
    });
  };

  // Login: keep the design's welcome, then hand over to the user's session.
  const _login = login;
  login = async function (u, password) {
    // Accounts made by an installer have a Linux password: ask for it first.
    if (u.password && password == null) {
      dgOpen({ t: u.n, x: 'Enter the password for this account', input: { ph: 'Password', pw: 1 }, btns: [
        { t: 'Sign in', f() { const v = $('#dgin').value; dgClose(); login(u, v); } },
        { t: 'Back', dn: 1, f() { dgClose(); } }] });
      return;
    }
    let name = u.user;
    if (u.guest) {
      const r = await U.svc('accounts', { op: 'guest_start' });
      if (!r.ok) { toast('Guest is unavailable'); return; }
      name = r.result.user;
    }
    _login(u);
    const r = await U.svc('session', { op: 'login', user: name, password: password || '' });
    if (!r.ok) { toast('Could not sign in: ' + (r.error || 'unknown error')); setTimeout(switchUser, 1500); }
  };
})();
