// UraxOS greeter glue: the boot animation and the "Who is using the device?" screen run before
// anyone is logged in (urax-shell --greeter under greetd). Profiles, PINs and new users go to
// urax-accountsd; choosing a profile starts that user's real session through greetd.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;
  let accounts = [];

  function loadProfiles() {
    return U.svc('accounts', { op: 'list' }).then(r => {
      if (!r.ok) { toast('Profiles unavailable'); return; }
      accounts = r.result.filter(a => !a.guest);
      users.splice(0, users.length, ...accounts.map(a => ({ n: a.name, c: AVC[a.color % AVC.length], pin: a.has_pin ? '****' : '', user: a.user })));
    });
  }

  // A guest left over from a previous visit keeps nothing (plan 2.2).
  U.svc('accounts', { op: 'guest_end' });
  const ready = loadProfiles();

  // Power on by itself, then the design shows the boot animation and the profile picker.
  const _showUsers = showUsers;
  showUsers = function () { ready.then(() => _showUsers()); };
  const pw = document.getElementById('pw');
  if (pw) setTimeout(() => pw.click(), 300);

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
  login = async function (u) {
    let name = u.user;
    if (u.guest) {
      const r = await U.svc('accounts', { op: 'guest_start' });
      if (!r.ok) { toast('Guest is unavailable'); return; }
      name = r.result.user;
    }
    _login(u);
    const r = await U.svc('session', { op: 'login', user: name });
    if (!r.ok) { toast('Could not sign in: ' + (r.error || 'unknown error')); setTimeout(switchUser, 1500); }
  };
})();
