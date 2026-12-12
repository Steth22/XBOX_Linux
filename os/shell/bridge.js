// UraxOS bridge: exposes window.urax to the UI, backed by the Qt "sys" object over QWebChannel.
// The shell's requestAnimationFrame users are controller-polling loops (navigator.getGamepads
// needs no frame). Real frame requests make the software compositor produce a frame each time,
// and on the PS4 every frame kept memory: ~0.2 MB/s with five loops at 60 Hz (bug #51). One
// shared 16 ms timer runs the queued callbacks instead; visual motion stays in CSS.
(function () {
  const q = [];
  let timer = 0, seq = 0;
  function flush() {
    timer = 0;
    const now = performance.now();
    for (const [, f] of q.splice(0)) {
      try { f(now); } catch (e) { setTimeout(() => { throw e; }); }
    }
  }
  window.requestAnimationFrame = f => {
    q.push([++seq, f]);
    if (!timer) timer = setTimeout(flush, 16);
    return seq;
  };
  window.cancelAnimationFrame = id => {
    const i = q.findIndex(x => x[0] === id);
    if (i >= 0) q.splice(i, 1);
  };
  // Last time anyone touched a control (the memory guard waits for a quiet page).
  window.__uxInputAt = 0;
  for (const ev of ['keydown', 'pointerdown', 'wheel']) addEventListener(ev, () => { window.__uxInputAt = performance.now(); }, true);
  // Every loop read the controller on its own (~430 reads/s); one read per 8 ms is shared.
  if (navigator.getGamepads) {
    const read = navigator.getGamepads.bind(navigator);
    let at = -1, pads = null;
    navigator.getGamepads = () => {
      const now = performance.now();
      if (now - at > 8) {
        pads = read(); at = now;
        for (const p of pads || []) if (p && (p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > 0.5))) window.__uxInputAt = now;
      }
      return pads;
    };
  }
})();
(function () {
  const q = [];
  let api = null;
  // svc: one call shape for every UraxOS service. svc('accounts', {op:'list'}).then(r => ...)
  const pending = new Map();
  let seq = 0;
  function svc(name, req) {
    return new Promise(res => {
      const id = ++seq;
      const t0 = performance.now(), op = (req && req.op) || '';
      pending.set(id, r => { const ms = performance.now() - t0; if (ms > 4000 && !(name === 'notify' && op === 'subscribe')) slow('svc ' + name + ' ' + op, ms); res(r); });
      call('svc', [id, name, JSON.stringify(req || {})]);
    });
  }
  let pendingVolume = null;
  let writingVolume = false;
  async function setVolume(value, callback) {
    pendingVolume = { value, callback };
    if (writingVolume) return;
    writingVolume = true;
    try {
      while (pendingVolume) {
        const { value, callback } = pendingVolume;
        pendingVolume = null;
        const response = await svc('settings', { op: 'audio-volume', id: 'default', pct: value });
        if (!pendingVolume) callback?.(response);
      }
    } finally {
      writingVolume = false;
    }
  }

  // Non-blocking system calls (Wi-Fi, screenshot, volume): answered by reply(id, text).
  const waiting = new Map();
  let rseq = 0;
  function ask(op, a, b, cb) {
    const id = ++rseq;
    waiting.set(id, cb || (() => {}));
    call('call', [id, op, a || '', b || '']);
  }
  let launchFail = null;
  const J = cb => r => { if (!cb) return; try { cb(typeof r === 'string' && r ? JSON.parse(r) : r); } catch (e) { cb(r); } };
  // Stall gauge: a click that "does nothing" is usually the page waiting. Slow round trips and
  // frozen stretches go to the journal as "[urax-slow] ..." (read with Log live).
  const where = () => ((window.__URAX_SYS || {}).surface || '') + ((window.__URAX_SYS || {}).window ? ':' + window.__URAX_SYS.window : '');
  const slow = (what, ms) => console.warn('[urax-slow] ' + where() + ' ' + what + ' ' + Math.round(ms) + 'ms');
  function call(m, args, cb) {
    const t0 = performance.now();
    const done = r => { const ms = performance.now() - t0; if (ms > 700 && m !== 'svc' && m !== 'call') slow(m, ms); if (cb) cb(r); };
    if (api) api[m](...args, done); else q.push([m, args, done]);
  }
  // Where clicks land (one line a second at most): tells "the page is stuck" apart from
  // "another surface took the click".
  let lastClick = 0;
  addEventListener('pointerdown', e => {
    const now = performance.now();
    if (now - lastClick < 1000) return;
    lastClick = now;
    const t = e.target || {};
    console.warn('[urax-slow] ' + where() + ' click ' + (t.tagName || '') + '.' + String(t.className || '').split(' ')[0] + ' @' + Math.round(e.clientX) + ',' + Math.round(e.clientY));
  }, true);
  (function () {
    let last = performance.now();
    setInterval(() => {
      const now = performance.now(), late = now - last - 500;
      last = now;
      if (late > 700 && !document.hidden) slow('page froze', late);
    }, 500);
  })();
  window.urax = {
    host: 'uraxos',
    sys: () => window.__URAX_SYS,
    quit: () => call('quit', []),
    reboot: () => call('reboot', []),
    pcMode: () => call('pcMode', []),
    // What apps print goes to ~/.local/state/uraxos/apps.log (trimmed at sign-in), so a game or
    // Steam that fails to start leaves a reason behind. The exit status is still the app's.
    launch: c => call('launch', [c + ' >>"$HOME/.local/state/uraxos/apps.log" 2>&1']),
    setVolume,
    volume: cb => ask('vol', '', '', t => cb && cb(parseInt(t, 10))),
    setWifi: b => call('setWifi', [!!b]),
    setBt: b => call('setBt', [!!b]),
    net: (cb, rescan) => ask('net', rescan ? 'rescan' : '', '', J(cb)),
    wifiConnect: (s, p, cb) => ask('wifi', s, p || '', cb),
    onLaunchFailed: cb => { launchFail = cb; },
    apps: cb => call('apps', [], J(cb)),
    screenshot: (cb, fmt) => ask('shot', fmt || 'png', '', cb),
    pictures: cb => call('pictures', [], J(cb)),
    onAltF4: cb => { window.__uraxAltF4 = cb; },
    mode: () => (window.__URAX_SYS || {}).mode,
    surface: () => (window.__URAX_SYS || {}).surface,
    spawn: c => call('spawn', [c]),
    consoleMode: () => call('consoleMode', []),
    hide: () => call('hideSelf', []),
    windows: cb => call('windows', [], J(cb)),
    winToggle: id => call('winToggle', [id]),
    winActivate: id => call('winActivate', [id]),
    winMinimize: id => call('winMinimize', [id]),
    winMaximize: id => call('winMaximize', [id]),
    winFullscreen: id => call('winFullscreen', [id]),
    winClose: id => call('winClose', [id]),
    controllerStatus: cb => call('controllerStatus', [], cb),
    setController: enabled => call('setController', [!!enabled]),
    onController: cb => { window.__uraxController = cb; },
    showDesktop: on => call('showDesktop', [!!on]),
    setInput: rects => call('setInput', [JSON.stringify(rects)]),
    setExclusive: px => call('setExclusive', [Math.round(px)]),
    setLock: on => call('setLock', [!!on]),
    onWindows: cb => { window.__uraxWin = cb; },
    svc
  };
  function init() {
    if (!window.qt || !window.QWebChannel) return;
    new QWebChannel(qt.webChannelTransport, ch => {
      api = ch.objects.sys;
      api.altF4.connect(() => window.__uraxAltF4 && window.__uraxAltF4());
      if (api.windowsChanged) api.windowsChanged.connect(() => window.__uraxWin && window.__uraxWin());
      if (api.controllerChanged) api.controllerChanged.connect(status => window.__uraxController?.(status));
      if (api.reply) api.reply.connect((id, text) => {
        const cb = waiting.get(id);
        if (!cb) return;
        waiting.delete(id);
        cb(text);
      });
      if (api.launchFailed) api.launchFailed.connect(what => launchFail && launchFail(what));
      api.svcReply.connect((id, json) => {
        const res = pending.get(id);
        if (!res) return;
        pending.delete(id);
        let r;
        try { r = JSON.parse(json); } catch (e) { r = { ok: false, error: 'bad reply' }; }
        res(r);
      });
      q.splice(0).forEach(x => call(...x));
    });
  }
  if (window.qt && window.QWebChannel) init(); else document.addEventListener('DOMContentLoaded', init);
})();
