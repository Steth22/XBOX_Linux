// UraxOS greeter glue: the boot animation and the "Who is using the device?" screen run before
// anyone is logged in (urax-shell --greeter under greetd). Profiles, PINs and new users go to
// urax-accountsd; choosing a profile starts that user's real session through greetd.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;
  const boot = $('#boot');
  const bootArt = boot.querySelector('.s-boot');
  let launchFade;
  function showLaunch(label) {
    clearTimeout(launchFade);
    bootArt.classList.remove('ux-launch-fade');
    $('#bs').textContent = label;
    setS('boot');
  }
  function leaveLaunch() {
    bootArt.classList.add('ux-launch-fade');
    launchFade = setTimeout(() => bootArt.classList.remove('ux-launch-fade'), 380);
  }
  function powerTransition(label, action) {
    showLaunch(label);
    requestAnimationFrame(() => requestAnimationFrame(action));
  }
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
    '@keyframes uxbounce{0%{transform:translateX(0)}12%{transform:translateX(-22px)}26%{transform:translateX(17px)}40%{transform:translateX(-12px)}54%{transform:translateX(8px)}68%{transform:translateX(-4px)}82%{transform:translateX(2px)}100%{transform:translateX(0)}}' +
    '.uxbounce{display:inline-block;animation:uxbounce .9s cubic-bezier(.22,.61,.36,1);color:#ff8a8a}' +
    '#boot .s-boot{position:absolute;inset:0;justify-content:center;background:#000}.s-boot .lg path{fill-opacity:1;stroke-opacity:0;animation:none}' +
    '#boot .s-boot.ux-launch-fade{z-index:2;display:flex;pointer-events:none;animation:uxlaunchfade .38s ease-out forwards}' +
    '@keyframes uxlaunchfade{to{opacity:0}}@media(prefers-reduced-motion:reduce){#boot .s-boot.ux-launch-fade{opacity:0;animation:none}}' +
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
  // While the on-screen keyboard is open the pad belongs to it (formPad): the design's boot loop
  // also moved the profile list under it, which redrew the screen and emptied the password box.
  const kbUp = () => typeof kbOn !== 'undefined' && kbOn;
  uMove = d => kbUp() ? null : dgOn ? dgNav(d, 0) : listMove(d);
  uOk = () => kbUp() ? null : dgOn ? dgOk() : WINLOOK ? null : listOk();  // the Windows look has its own Sign in
  // Any connected controller drives the UI, wired or Bluetooth, in whatever slot the system
  // put it (the design read slot 0 only, so a pad in slot 1 did nothing).
  const _getPadAny = getPad;
  getPad = function () {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected && p.buttons.length >= 10) : [];
    return pads[0] || _getPadAny();
  };
  const padName = id => /054c|sony|wireless controller|dualsense|dualshock/i.test(id) ? 'PlayStation controller'
    : /045e|xbox|x-box/i.test(id) ? 'Xbox controller' : /057e|nintendo|pro controller/i.test(id) ? 'Nintendo controller' : 'Controller';
  addEventListener('gamepadconnected', e => toast(padName(e.gamepad.id) + ' connected'));
  addEventListener('gamepaddisconnected', e => toast(padName(e.gamepad.id) + ' disconnected'));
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

  // The controller on the New user and PIN screens (the design only took Back there):
  // the D-pad moves between the fields and buttons, A opens the on-screen keyboard on a text
  // field or presses a button / PIN key, and the keyboard itself is driven by the pad too.
  document.head.insertAdjacentHTML('beforeend', '<style>#kb{z-index:45!important}.uxpf{outline:4px solid var(--blue,#4FB3F6)!important;outline-offset:4px;border-radius:12px}' +
    '#nc i.uxpf{outline-offset:3px;border-radius:50%}</style>');
  let fpad = {}, focusEl = null, focusScreen = '';
  const targets = st => st === 'new'
    ? [$('#nn'), ...document.querySelectorAll('#nc i'), $('#np'), $('#ncr'), $('#nbk')]
    : st === 'pin' ? [...document.querySelectorAll('#pk button'), ...document.querySelectorAll('.s-pin .br .bt')] : [];
  const setFocus = el => { if (focusEl) focusEl.classList.remove('uxpf'); focusEl = el; if (el) el.classList.add('uxpf'); };
  // Nearest element in the pressed direction (works for the PIN keypad grid and the form).
  function step(dx, dy) {
    const list = targets(focusScreen).filter(e => e && e.offsetParent);
    if (!focusEl || !list.includes(focusEl)) { setFocus(list[0]); return; }
    const a = focusEl.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bd = 1e9;
    list.forEach(e => {
      if (e === focusEl) return;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay;
      const along = dx ? x * dx : y * dy, across = dx ? Math.abs(y) : Math.abs(x);
      if (along <= 4) return;
      const d = along + across * 2.5;
      if (d < bd) { bd = d; best = e; }
    });
    if (best) setFocus(best);
  }
  // A numbers-only keypad for PIN fields (the full keyboard has letters the PIN cannot use).
  document.head.insertAdjacentHTML('beforeend', '<style>' +
    '#uxnum{position:absolute;z-index:46;display:none;grid-template-columns:repeat(3,92px);gap:10px;padding:16px;border-radius:18px;background:rgba(14,22,40,.96);border:1px solid #2A3A55;box-shadow:0 20px 60px rgba(0,0,0,.6)}' +
    '#boot>#uxnum.on{display:grid}#uxnum b{height:72px;border-radius:12px;background:rgba(232,241,251,.08);display:grid;place-items:center;font:700 32px Cairo,sans-serif;color:#E8F1FB}' +
    '#uxnum b.f{background:#4FB3F6;color:#0B1220}#uxnum .ok{background:rgba(79,179,246,.3)}' +
    '#boot>#uxqm{position:absolute;right:0;top:0;bottom:0;width:520px;z-index:44;display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:10px;padding:0 48px;box-sizing:border-box;' +
      'background:linear-gradient(90deg,rgba(5,8,15,0),rgba(5,8,15,.92) 22%);transform:translateX(100%);transition:transform .25s cubic-bezier(.2,.9,.25,1)}' +
    '#boot>#uxqm.on{transform:none}#uxqm b{display:flex;align-items:center;gap:20px;height:76px;padding:0 26px;border-radius:14px;font:600 30px Cairo,sans-serif;color:#E8F1FB;background:rgba(232,241,251,.06);cursor:pointer}' +
    '#uxqm b.f{background:#4FB3F6;color:#0B1220}#uxqm svg{width:34px;height:34px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}' +
    '</style>');
  const num = document.createElement('div');
  num.id = 'uxnum';
  const NUMKEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'];
  num.innerHTML = NUMKEYS.map(k => '<b' + (k === '✓' ? ' class="ok"' : '') + '>' + k + '</b>').join('');
  $('#boot').appendChild(num);
  let numIn = null, numAt = 0, numDone = null;
  const numDraw = () => num.querySelectorAll('b').forEach((b, i) => b.classList.toggle('f', i === numAt));
  function numOpen(inp, done) {
    numIn = inp; numDone = done; numAt = 0;
    const r = inp.getBoundingClientRect(), br = $('#boot').getBoundingClientRect(), s = br.width / $('#boot').offsetWidth || 1;
    num.style.left = ((r.left - br.left) / s + (r.width / s) / 2 - 158) + 'px';
    num.style.top = ((r.bottom - br.top) / s + 14) + 'px';
    num.classList.add('on'); numDraw();
  }
  const numClose = () => { num.classList.remove('on'); numIn = null; };
  function numPress() {
    const k = NUMKEYS[numAt], inp = numIn;
    if (!inp) return;
    if (k === '✓') { const d = numDone; numClose(); d && d(); return; }
    if (k === '⌫') inp.value = inp.value.slice(0, -1);
    else if (inp.value.length < (inp.maxLength > 0 ? inp.maxLength : 4)) inp.value += k;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    // The PIN field of the Windows-style screen checks itself at 4 digits.
    if (inp.id === 'wpin' && inp.value.length === 4) { numClose(); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); }
  }
  num.addEventListener('mousedown', e => { const b = e.target.closest('b'); if (!b) return; e.preventDefault(); numAt = [...num.children].indexOf(b); numPress(); numDraw(); });

  // PS button on the profile screen: power and Switch to PC (no title, like the console menu).
  const qm = document.createElement('div');
  qm.id = 'uxqm';
  $('#boot').appendChild(qm);
  let qmAt = 0, qmItems = [];
  const ICO = { pc: '<path d="M3 5h18v11H3zM8 20h8M12 16v4"/>', restart: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>', off: '<path d="M12 3v8M6.4 6.6a8 8 0 1 0 11.2 0"/>', console: '<path d="M6 9h4M8 7v4M15 9.5h.01M17 11.5h.01"/><path d="M7 5h10a5 5 0 0 1 5 5v2a4 4 0 0 1-7 2.6L14 14h-4l-1 .6A4 4 0 0 1 2 12v-2a5 5 0 0 1 5-5z"/>' };
  function qmOpen() {
    qmItems = [
      WINLOOK ? { t: 'Switch to Console', i: 'console', f() { setLook(false); } } : { t: 'Switch to PC', i: 'pc', f() { setLook(true); } },
      { t: 'Shut down', i: 'off', f() { powerTransition('Shutting down…', () => U.quit()); } },
      { t: profilePasswordRequired ? 'Reboot' : 'Restart', i: 'restart', danger: profilePasswordRequired, f() { powerTransition('Restarting…', () => U.reboot()); } }];
    qmAt = 0;
    qm.innerHTML = qmItems.map((x, i) => '<b data-i="' + i + '" class="' + (x.danger ? 'ux-reboot' : '') +
      '"><svg viewBox="0 0 24 24">' + ICO[x.i] + '</svg>' + x.t + '</b>').join('');
    qm.querySelectorAll('b').forEach(b => b.onclick = e => { e.stopPropagation(); const x = qmItems[+b.dataset.i]; qmClose(); x.f(); });
    qm.classList.add('on'); qmDraw();
  }
  const qmDraw = () => qm.querySelectorAll('b').forEach((b, i) => b.classList.toggle('f', i === qmAt));
  const qmClose = () => qm.classList.remove('on');
  const qmIsOn = () => qm.classList.contains('on');
  addEventListener('keydown', e => {  // keyboard: Home opens it too; arrows, Enter, Escape inside
    if (e.key === 'Home' && $('#boot').dataset.s === 'users' && !dgOn) { qmIsOn() ? qmClose() : qmOpen(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!qmIsOn()) return;
    if (e.key === 'ArrowUp') qmAt = (qmAt + qmItems.length - 1) % qmItems.length;
    else if (e.key === 'ArrowDown') qmAt = (qmAt + 1) % qmItems.length;
    else if (e.key === 'Enter' || e.key === ' ') { const x = qmItems[qmAt]; qmClose(); x.f(); }
    else if (e.key === 'Escape') qmClose();
    else return;
    qmDraw(); e.preventDefault(); e.stopImmediatePropagation();
  }, true);

  function press() {
    if (!focusEl) return;
    if (focusEl.tagName === 'INPUT') {
      const inp = focusEl;
      if (inp.id === 'np') { numOpen(inp, () => step(0, 1)); return; }  // PIN: digits only
      kbOpen(inp, () => { kbHide(); if (inp.id === 'nn') ncDraw(); step(0, 1); });
    } else focusEl.click();
  }
  (function formPad() {
    const st = $('#boot').dataset.s, up = !dgOn && !$('#boot').classList.contains('gone');
    const p = up && getPad();
    if (st !== focusScreen) { focusScreen = st; setFocus(null); numClose(); qmClose(); }
    if (p) {
      const b = i => p.buttons[i] && p.buttons[i].pressed, ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      const n = { l: b(14) || ax < -.6, r: b(15) || ax > .6, u: b(12) || ay < -.6, d: b(13) || ay > .6, a: b(0) || b(11), bk: b(1),
        r2: b(7) || (p.buttons[7] && p.buttons[7].value > .5), ps: b(16),
        sq: b(2), tri: b(3), l1: b(4), r1: b(5), l2: b(6) || (p.buttons[6] && p.buttons[6].value > .5), opt: b(9), l3: b(10) };
      const edge = k => n[k] && !fpad[k];
      if (st === 'users' && edge('ps')) { qmIsOn() ? qmClose() : qmOpen(); }
      if (qmIsOn()) {
        if (edge('u')) { qmAt = (qmAt + qmItems.length - 1) % qmItems.length; qmDraw(); }
        if (edge('d')) { qmAt = (qmAt + 1) % qmItems.length; qmDraw(); }
        if (edge('a')) { const x = qmItems[qmAt]; qmClose(); x.f(); }
        if (edge('bk')) qmClose();
      } else if (num.classList.contains('on')) {
        if (edge('l')) numAt = (numAt + 11) % 12; if (edge('r')) numAt = (numAt + 1) % 12;
        if (edge('u')) numAt = (numAt + 9) % 12; if (edge('d')) numAt = (numAt + 3) % 12;
        if (edge('a')) numPress();
        if (edge('r2')) { numAt = 11; numPress(); }
        if (edge('bk')) numClose();
        numDraw();
      } else if (kbOn) {
        if (edge('l')) kbMove(-1, 0); if (edge('r')) kbMove(1, 0);
        if (edge('u')) kbMove(0, -1); if (edge('d')) kbMove(0, 1);
        if (edge('a')) kbPress();
        if (edge('r2') && kbEnter) kbEnter();  // R2 = done, like the PS keyboard
        // The rest of the PS keyboard's buttons (the console's pad loop is off while the sign-in screen is up).
        if (edge('sq')) kbBack(); if (edge('tri')) kbSpace(); if (edge('l1')) kbCur(-1); if (edge('r1')) kbCur(1);
        if (edge('l2')) kbShiftT(); if (edge('opt')) kbMenuT(); if (edge('l3')) kbSymT(); if (edge('bk')) kbClose();
      } else if (st === 'new' || st === 'pin') {
        if (edge('l')) step(-1, 0); if (edge('r')) step(1, 0);
        if (edge('u')) step(0, -1); if (edge('d')) step(0, 1);
        if (edge('a')) press();
        if (edge('r2') && st === 'new') $('#ncr').click();  // R2 creates the profile
      } else if (st === 'users' && WINLOOK) {
        const cnt = items().length;
        if (edge('u') || edge('l')) { wsel = (wsel - 1 + cnt) % cnt; winDraw(); }
        if (edge('d') || edge('r')) { wsel = (wsel + 1) % cnt; winDraw(); }
        if (edge('a')) { const pin = document.getElementById('wpin'), pw = document.getElementById('wpw');
          if (pw) kbOpen(pw, () => { kbHide(); pw._submit(); });
          else if (pin) numOpen(pin, () => pin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))); else { const g = document.getElementById('wgo'); if (g) g.click(); } }
      }
      fpad = n;
    }
    requestAnimationFrame(formPad);
  })();

  function loadProfiles() {
    return U.svc('accounts', { op: 'list' }).then(r => {
      if (!r.ok) { toast('Profiles unavailable'); return; }
      accounts = r.result.filter(a => !a.guest);
      users.splice(0, users.length, ...accounts.map(a => ({ n: a.name, c: AVC[a.color % AVC.length], pin: a.has_pin ? '****' : '', user: a.user, password: a.password, photo: a.photo, fingerprint: a.fingerprint, admin: a.admin })));
    });
  }

  // A guest left over from a previous visit keeps nothing (plan 2.2).
  const guestCleanup = U.svc('accounts', { op: 'guest_end' }).catch(() => {});
  const wallpaper = new Image();
  wallpaper.src = 'file:///usr/share/uraxos/wallpapers/urax-default.png';
  let profilePasswordRequired = false;
  const ready = Promise.all([loadProfiles(), U.svc('accounts', { op: 'setup_info' }).then(r => {
    profilePasswordRequired = !!(r.ok && r.result && r.result.password_required);
  }, () => {})]);

  // Power on by itself, then the design shows the boot animation and the profile picker.
  // A fresh install (no profiles yet) goes through first-time setup instead.
  const _showUsers = showUsers;
  let setupDone = false;
  let autologAsked = false;
  showUsers = function () {
    // Back (B) while the on-screen keyboard is open closes the keyboard, not the screen.
    if (typeof kbOn !== 'undefined' && kbOn) { kbClose(); return; }
    ready.then(() => {
      if (!accounts.length && !setupDone) { setupDone = true; firstRun(); return; }
      _showUsers();
      // Auto sign-in (Settings > Accounts): once per boot, only for a profile without a PIN
      // or password; the profile list stays on screen if it does not happen.
      if (!autologAsked) {
        autologAsked = true;
        U.svc('accounts', { op: 'autolog_take' }).then(r => {
          const name = r && r.ok && r.result && r.result.user;
          const u = name && users.find(x => x.user === name);
          if (u && !u.pin && !u.password) login(u);
        }).catch(() => {});
      }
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
      { t: 'Create administrator profile', f() { dgClose(); setTimeout(openNew, 220); } },
      { t: 'Set up network', f() { dgClose(); setTimeout(netStep, 250); } }] });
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
  // Keep the launch art up until the profile service has answered.
  showLaunch('Launching…');
  ready.then(() => {
    leaveLaunch();
    showUsers();
  }, () => { leaveLaunch(); _showUsers(); });

  // Profile pictures on the picker and the PIN screen.
  const photoUrl = p => "center/cover no-repeat url('file://" + p.split('/').map(encodeURIComponent).join('/') + "')";
  // Console look (PS4/PS5 style): each profile is a tall card, a square picture inside and the
  // name under it; a long name scrolls by itself, fades out at the end and starts again.
  document.head.insertAdjacentHTML('beforeend', '<style>' +
    '#ul{gap:34px!important;align-items:center!important;min-height:420px!important}' +
    '#ul .ui{width:230px!important;height:330px;box-sizing:border-box;padding:22px 20px 18px;border-radius:18px;gap:18px!important;justify-content:flex-start;' +
      'background:linear-gradient(180deg,rgba(232,241,251,.10),rgba(232,241,251,.03));border:1px solid rgba(232,241,251,.12);backdrop-filter:blur(18px)}' +
    '#ul .ui.on{transform:scale(1.12)!important;background:linear-gradient(180deg,rgba(79,179,246,.28),rgba(79,179,246,.08));border-color:rgba(79,179,246,.8);box-shadow:0 18px 60px rgba(0,0,0,.45),0 0 40px rgba(79,179,246,.35)}' +
    '#ul .ui .ua{width:188px!important;height:188px!important;border-radius:14px!important;box-shadow:none!important;font-size:92px}' +
    '#ul .ui .un{display:block!important;width:100%;max-width:none!important;white-space:nowrap!important;overflow:hidden;font-size:28px;text-align:center;' +
      '-webkit-line-clamp:unset!important}' +
    '#ul .ui .un.mq{-webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);text-align:left}' +
    '#ul .ui .un .uxmqs{display:inline-block}#ul .ui .un.mq>.uxmqs{display:inline-block;padding:0 14px;animation:uxmq var(--mqt,6s) linear infinite}' +
    '@keyframes uxmq{0%,14%{transform:translateX(0);opacity:1}72%,80%{transform:translateX(var(--mqd));opacity:1}90%{transform:translateX(var(--mqd));opacity:0}91%{transform:translateX(0);opacity:0}100%{transform:translateX(0);opacity:1}}' +
    '</style>');
  const _uDraw = uDraw;
  uDraw = function () {
    _uDraw();
    document.querySelectorAll('#ul .ui').forEach((card, i) => {
      if (users[i] && users[i].admin) {
        const label = document.createElement('small');
        label.textContent = 'Administrator';
        card.appendChild(label);
      }
    });
    document.querySelectorAll('#ul .ui .ua').forEach((el, i) => {
      const u = users[i];
      if (u && u.photo) { el.style.background = photoUrl(u.photo); el.textContent = ''; }
    });
    // Long names: scroll the overflow, then fade and start again.
    document.querySelectorAll('#ul .ui .un').forEach(n => {
      if (n.dataset.mq) return;
      n.dataset.mq = '1';
      n.style.textOverflow = 'clip';
      n.innerHTML = '<span class="uxmqs">' + n.innerHTML + '</span>';
      const fit = () => {
        const sp = n.firstChild, over = sp.scrollWidth - n.clientWidth;
        if (!n.clientWidth) { setTimeout(fit, 120); return; }  // not laid out yet (boot animation)
        if (over > 2) { n.classList.add('mq'); n.style.setProperty('--mqd', -(over + 28) + 'px'); n.style.setProperty('--mqt', Math.max(5, 3 + over / 40) + 's'); }
      };
      requestAnimationFrame(fit);
    });
    if (WINLOOK) winDraw();
  };

  // PC look (the mode used last was PC Mode): a Windows-style sign-in screen. The chosen
  // profile's picture and name in the middle with Sign in / the PIN box, every profile in the
  // corner bottom-left, network and power bottom-right.
  let WINLOOK = false, wsel = 0;
  U.svc('accounts', { op: 'last_mode' }).then(r => setLook(!!(r.ok && r.result && r.result.mode === 'pc')));
  let winStyled = false;
  function setLook(on) {
    WINLOOK = on;
    $('#boot').classList.toggle('uxwin', on);
    if (!on) { if ($('#boot').dataset.s === 'users') uDraw(); return; }
    if (winStyled) { winDraw(); return; }
    winStyled = true;
    document.head.insertAdjacentHTML('beforeend', '<style>' +
      '#boot.uxwin[data-s=users] .s-users,#boot.uxwin[data-s=pin] .s-pin{display:none!important}' +
      '#wlog{position:absolute;inset:0;display:none;color:#fff;font-family:Cairo,sans-serif;' +
        'background:url("file:///usr/share/uraxos/wallpapers/urax-lock.png") center/cover,url("file:///usr/share/uraxos/wallpapers/urax-default.png") center/cover #05080f}' +
      '#wlog::before{content:"";position:absolute;inset:0;backdrop-filter:blur(28px) brightness(.7)}' +
      '#boot.uxwin[data-s=users] #wlog,#boot.uxwin[data-s=pin] #wlog{display:block}' +
      '#wlog .wc{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:22px}' +
      '#wlog .wa{width:200px;height:200px;border-radius:50%;display:grid;place-items:center;font-size:92px;font-weight:800;color:#0B1220;background-size:cover!important}' +
      '#wlog .wn{font-size:44px;font-weight:600}' +
      '#wlog .wp{display:flex;gap:8px}#wlog .wp input{width:300px;height:52px;box-sizing:border-box;border-radius:6px;border:1px solid rgba(255,255,255,.35);border-bottom:2px solid #4FB3F6;background:rgba(0,0,0,.35);color:#fff;font:600 22px Cairo,sans-serif;padding:0 16px;outline:none;letter-spacing:6px}' +
      '#wlog .wb{height:52px;min-width:150px;border-radius:6px;border:0;background:rgba(255,255,255,.18);color:#fff;font:600 20px Cairo,sans-serif;cursor:pointer}#wlog .wb:hover,#wlog .wb:focus{background:rgba(255,255,255,.3);outline:0}' +
      '#wlog .wm{min-height:30px;font-size:20px}#wlog .wp .wgo{min-width:52px;width:52px;padding:0;display:grid;place-items:center}#wlog .wgo svg{width:26px;height:26px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '#wlog .wxl{position:absolute;left:28px;bottom:28px;display:flex;flex-direction:column;gap:6px}' +
      '#wlog .wxi{display:flex;align-items:center;gap:14px;padding:8px 16px 8px 8px;border-radius:6px;cursor:pointer;font-size:20px;min-width:260px}' +
      '#wlog .wxi:hover{background:rgba(255,255,255,.12)}#wlog .wxi.on{background:rgba(255,255,255,.22)}' +
      '#wlog .wxi i{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:800;color:#0B1220;background-size:cover!important}' +
      '#wlog .wr{position:absolute;right:28px;bottom:28px;display:flex;gap:10px}#wlog .wr button{width:54px;height:54px;border-radius:6px;border:0;background:none;color:#fff;cursor:pointer;display:grid;place-items:center}' +
      '#wlog .wr button:hover{background:rgba(255,255,255,.14)}#wlog .wr svg{width:28px;height:28px;fill:none;stroke:#fff;stroke-width:1.8;stroke-linecap:round}' +
      '#wlog .wc{transition:top .2s ease,transform .2s ease}#wlog.kbup .wc{top:25%;transform:translate(-50%,-50%) scale(.78)}#wlog.kbup .wxl{display:none}' +
      '#wlog .wclock{position:absolute;left:50%;top:9%;transform:translateX(-50%);text-align:center;opacity:.0}' +
      '</style>');
    const w = document.createElement('div');
    w.id = 'wlog';
    $('#boot').appendChild(w);
    // The on-screen keyboard covers the lower half: lift the picture, name and password box above it.
    const kbEl = document.getElementById('kb');
    if (kbEl) new MutationObserver(() => w.classList.toggle('kbup', kbEl.classList.contains('on'))).observe(kbEl, { attributes: true, attributeFilter: ['class'] });
    winDraw();
  }
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  let winMsg = '';
  const PWR = '<svg viewBox="0 0 24 24"><path d="M12 3v8M6.4 6.6a8 8 0 1 0 11.2 0"/></svg>';
  const NET = '<svg viewBox="0 0 24 24"><path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><circle cx="12" cy="19.2" r=".9"/></svg>';
  function avStyle(u) { return u && u.photo ? 'background:' + photoUrl(u.photo) : 'background:' + (u ? avBg(u.c) : 'linear-gradient(135deg,#4A6A8F,#1E2E45)'); }
  function winDraw() {
    const w = document.getElementById('wlog');
    if (!w) return;
    const list = items();
    wsel = Math.min(wsel, list.length - 1);
    us = wsel;  // Enter and the pad act on the same profile
    const it = list[wsel] || list[0];
    const oldPw = document.getElementById('wpw'), keepPw = oldPw && oldPw.dataset.u === (it.u && it.u.user) ? oldPw.value : '';
    const name = it.k === 'u' ? it.u.n : it.k === 'g' ? 'Guest' : 'New user';
    const pinUser = it.k === 'u' && it.u.pin;
    // An account with a Linux password (made by an installer): the password box sits under the
    // name like Windows 11, instead of a console-style dialog over the screen.
    const pwUser = it.k === 'u' && !pinUser && it.u.password;
    w.innerHTML = '<div class="wc"><div class="wa" style="' + avStyle(it.k === 'u' ? it.u : null) + '">' + (it.k === 'u' && !it.u.photo ? esc2(ini(it.u)) : it.k === 'n' ? '+' : '') + '</div>'
      + '<div class="wn">' + esc2(name) + '</div>'
      + (it.k === 'u' && it.u.admin ? '<div>Administrator</div>' : '')
      + (pinUser ? '<div class="wp"><input id="wpin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN" autocomplete="off"></div>'
        : pwUser ? '<div class="wp"><input id="wpw" data-u="' + esc2(it.u.user) + '" type="password" placeholder="Password" autocomplete="off"><button class="wb wgo" id="wpwgo" title="Sign in">' + ARROW + '</button></div>'
        : '<button class="wb" id="wgo">' + (it.k === 'n' ? 'Create' : 'Sign in') + '</button>')
      + '<div class="wm" id="wmsg">' + esc2(winMsg) + '</div></div>'
      + '<div class="wxl">' + list.map((x, i) => '<div class="wxi' + (i === wsel ? ' on' : '') + '" data-i="' + i + '"><i style="' + avStyle(x.k === 'u' ? x.u : null) + '">'
        + (x.k === 'u' && !x.u.photo ? esc2(ini(x.u)) : x.k === 'n' ? '+' : x.k === 'g' ? 'G' : '') + '</i>' + esc2(x.k === 'u' ? x.u.n : x.k === 'g' ? 'Guest' : 'New user') + '</div>').join('') + '</div>'
      + '<div class="wr"><button id="wnet" title="Network">' + NET + '</button><button id="wpwr" title="Power">' + PWR + '</button></div>';
    w.querySelectorAll('.wxi').forEach(el => el.onclick = () => { wsel = +el.dataset.i; winDraw(); });
    const go = () => {
      us = wsel;
      if (it.k === 'u' && it.u.pin) return;
      listOk();
    };
    const b = document.getElementById('wgo');
    if (b) { b.onclick = go; setTimeout(() => b.focus(), 30); }
    winMsg = '';
    const pw = document.getElementById('wpw');
    if (pw) {
      pw.value = keepPw;
      if (typeof kbOn !== 'undefined' && kbOn && kbIn === oldPw) kbIn = pw;  // the keyboard types into the new box
      const submit = () => { if (!pw.value) return; if (typeof kbOn !== 'undefined' && kbOn) kbHide(); const v = pw.value; pw.value = ''; login(it.u, v); };
      setTimeout(() => pw.focus(), 30);
      pw.onkeydown = e => {
        e.stopPropagation();
        if (e.key === 'Escape') pw.value = '';
        if (e.key === 'Enter') { e.preventDefault(); submit(); }
      };
      pw._submit = submit;
      document.getElementById('wpwgo').onclick = submit;
    }
    const pin = document.getElementById('wpin');
    if (pin) {
      setTimeout(() => pin.focus(), 30);
      let pending = false;
      const verify = async () => {
        if (pending || !/^\d{4}$/.test(pin.value) || !pin.isConnected) return;
        pending = pin.readOnly = true;
        const result = await checkPin(it.u.user, pin.value);
        if (!pin.isConnected || !WINLOOK || $('#boot').dataset.s !== 'users') return;
        if (result.ok) { login(it.u); return; }
        pending = pin.readOnly = false;
        const message = document.getElementById('wmsg');
        message.textContent = result.message;
        message.classList.remove('uxbounce'); void message.offsetWidth; message.classList.add('uxbounce');
        pin.value = '';
      };
      pin.oninput = () => { pin.value = pin.value.replace(/\D/g, ''); verify(); };
      pin.onkeydown = e => {
        e.stopPropagation();
        if (e.key === 'Escape' && !pending) pin.value = '';
        if (e.key === 'Enter') { e.preventDefault(); verify(); }
      };
    }
    document.getElementById('wpwr').onclick = e => {
      e.stopPropagation();
      dgOpen({ t: 'Power', list: true, btns: [
        { t: 'Switch to Console', f() { dgClose(); setLook(false); } },
        { t: 'Shut down', f() { dgClose(); powerTransition('Shutting down…', () => U.quit()); } },
        { t: profilePasswordRequired ? 'Reboot' : 'Restart', danger: profilePasswordRequired, f() { dgClose(); powerTransition('Restarting…', () => U.reboot()); } },
        { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
    };
    document.getElementById('wnet').onclick = e => { e.stopPropagation(); netStep(); };
  }
  const esc2 = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Keyboard in the Windows look: up/down pick a profile, Enter signs in.
  addEventListener('keydown', e => {
    if (!WINLOOK || dgOn || $('#boot').dataset.s !== 'users' || (e.target.closest && e.target.closest('input'))) return;
    const n = items().length;
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { wsel = (wsel - 1 + n) % n; winDraw(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { wsel = (wsel + 1) % n; winDraw(); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  // Fingerprint: on the PIN screen, a finger on the reader signs in too.
  const _uOk = uOk;
  uOk = function () {
    pinRequest = null;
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
  let pinRequest = null;
  async function checkPin(user, pin) {
    try {
      const reply = await U.svc('accounts', { op: 'verify_pin', user, pin });
      if (reply.ok && reply.result) {
        const result = reply.result;
        return { ok: result.ok, message: result.locked_for > 0 ? 'Too many tries. Wait ' + result.locked_for + ' s' : 'Wrong PIN' };
      }
    } catch (_) {
      // A service error and a rejected PIN are separate outcomes.
    }
    return { ok: false, message: 'Could not check the PIN. Try again.' };
  }
  pDigit = async function (d) {
    if (pbuf.length >= 4 || pinRequest || !/^\d$/.test(d)) return;
    pbuf += d;
    pDraw();
    if (pbuf.length < 4) return;
    const request = { profile: pfor, pin: pbuf };
    pinRequest = request;
    const result = await checkPin(request.profile.user, request.pin);
    if (pinRequest !== request) return;
    pinRequest = null;
    if ($('#boot').dataset.s !== 'pin' || pfor !== request.profile) return;
    if (pbuf !== request.pin) return;
    if (result.ok) { login(request.profile); return; }
    const pm = $('#pm');
    pm.textContent = result.message;
    pm.classList.remove('uxbounce'); void pm.offsetWidth; pm.classList.add('uxbounce');
    $('#pd').classList.remove('shk'); void $('#pd').offsetWidth; $('#pd').classList.add('shk');
    pbuf = ''; setTimeout(pDraw, 350);
  };

  // New user: same checks as the design, then a real Linux profile.
  let creatingProfile = false;
  createUser = function () {
    if (creatingProfile) return;
    const n = $('#nn').value.trim(), pn = $('#np').value.trim();
    if (!n) { $('#nm').textContent = 'Type a user name'; return; }
    if (pn && !/^\d{4}$/.test(pn)) { $('#nm').textContent = 'PIN must be 4 digits'; return; }
    const fields = { op: 'create', name: n, color: ncol, pin: pn || null };
    const submit = async (password) => {
      creatingProfile = true;
      $('#nm').textContent = 'Creating…';
      try {
        const r = await U.svc('accounts', { ...fields, password });
        if (!r.ok) throw new Error(r.error || 'Could not create the profile');
        await loadProfiles();
        us = Math.max(0, users.findIndex(u => u.user === r.result.user));
        if (WINLOOK) wsel = us;
        document.activeElement && document.activeElement.blur();
        _showUsers();
      } catch (error) {
        $('#nm').textContent = error.message || 'Could not create the profile';
      } finally {
        creatingProfile = false;
      }
    };
    if (!profilePasswordRequired) { submit(); return; }
    dgOpen({ t: 'Set a Linux password', x: 'Use at least 8 characters. You will need this password to sign in and install updates.',
      input: { ph: 'Linux password', pw: 1 }, btns: [
        { t: 'Create profile', f() {
          const password = $('#dgin').value;
          if (password.length < 8) { dgC.err = 'Use at least 8 characters.'; dgDraw(); return; }
          dgClose(); submit(password);
        } }, { t: 'Back', dn: 1, f: dgClose }
      ] });
  };
  // Replace the simulator's button handler, which captured its original createUser.
  $('#ncr').onclick = createUser;
  $('#nn')._enter = $('#np')._enter = createUser;

  // greetd replaces this greeter with the signed-in user's session.
  let signingIn = false;
  login = async function (u, password) {
    if (signingIn) return;
    if (typeof kbOn !== 'undefined' && kbOn) kbHide();  // a failed sign-in must come back to the picker
    // Accounts made by an installer have a Linux password: ask for it first.
    if (u.password && password == null) {
      dgOpen({ t: u.n, x: 'Enter the password for this account', input: { ph: 'Password', pw: 1 }, btns: [
        { t: 'Sign in', f() { const v = $('#dgin').value; dgClose(); login(u, v); } },
        { t: 'Back', dn: 1, f() { dgClose(); } }] });
      return;
    }
    signingIn = true;
    showLaunch('Launching…');
    try {
      let name = u.user;
      if (u.guest) {
        await guestCleanup;
        const guest = await U.svc('accounts', { op: 'guest_start' });
        if (!guest.ok) throw new Error(guest.error || 'Guest is unavailable');
        name = guest.result.user;
      }
      const result = await U.svc('session', { op: 'login', user: name, password: password || '' });
      if (!result.ok) throw new Error(result.error || 'Try signing in again.');
      // greetd closes this surface when the real session takes over.
    } catch (error) {
      signingIn = false;
      leaveLaunch();
      if (WINLOOK && password != null) {  // Windows look: the message under the password box
        winMsg = /auth|password|credential|login failed/i.test(error.message || '') ? 'The password is incorrect. Try again.' : (error.message || 'Try signing in again.');
        showUsers();
        return;
      }
      showUsers();
      dgOpen({ t: 'Could not sign in', x: esc2(error.message || 'Try signing in again.'), btns: [{ t: 'Back', f: dgClose }] });
    }
  };
})();
