// UraxOS app windows (urax-shell --window <name>): one of the design's own PC Mode windows as a
// real, separate window that KWin manages (title bar, taskbar entry, Alt+Tab, snapping).
// The page is the same design page with the same real wiring as Console Mode (host.js), so
// e.g. Settings changes the real system. Only the requested window is shown, filling the view.
(function () {
  if (!window.urax || window.urax.mode() !== 'window') return;
  const U = window.urax, NAME = (U.sys() || {}).window || 'settings';

  const css = document.createElement('style');
  css.textContent =
    'html,body{background:#0f1729!important}' +
    '#boot,#pcxf,#kb,#fw,#rest,#nwrap{display:none!important}' +
    '#stage>*:not(#pc):not(#toast):not(#dg):not(.ux-transition){display:none!important}' +
    '#pc>*:not(#pcwins):not(#pcctx){display:none!important}' +
    '#pc.on{animation:none}#pcctx{max-width:calc(100vw - 8px);min-width:min(280px,calc(100vw - 8px));max-height:calc(100vh - 8px);overflow:auto}' +
    '#dg{padding-top:min(8vh,64px)}#dg .dgb{max-width:calc(100vw - 24px);max-height:calc(92vh - 12px);overflow-y:auto}' +
    // Real size like any app (not the 1920x1080 console stage scaled into the window).
    '#fit,#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important}' +
    '#stage{transform:none!important}' +
    // The window fills the view; KWin draws the real title bar and frame.
    '#pcwins .pw{left:0!important;top:0!important;width:100vw!important;height:100vh!important;border-radius:0!important;box-shadow:none!important;border:0!important}' +
    '#pcwins .pw .pwt,#pcwins .pw .prz{display:none!important}' +
    '#pcwins .pw .pwc{top:0!important;height:100%!important}';
  document.head.appendChild(css);

  const openMenu = pcCtx;
  pcCtx = (event, options) => {
    openMenu(event, options);
    const menu = $('#pcctx');
    const margin = 4;
    const left = Math.min(event.clientX, innerWidth - menu.offsetWidth - margin);
    const below = event.clientY + menu.offsetHeight <= innerHeight - margin;
    const top = below ? event.clientY : event.clientY - menu.offsetHeight;
    menu.style.left = Math.max(margin, left) + 'px';
    menu.style.top = Math.max(margin, top) + 'px';
  };

  const OPEN = {
    settings: () => pcSettings((U.sys() || {}).page || undefined),
    files: () => pcExplorer((U.sys() || {}).page || (U.sys() || {}).file || undefined),
    taskmgr: () => pcTaskMgr(),
    store: () => pcStore(),
    calc: () => pcCalc(),
    notes: () => pcNotes((U.sys() || {}).file || null),
    photos: () => pcPhotos((U.sys() || {}).file || null),
  };
  const open = OPEN[NAME] || OPEN.settings;
  // A second "urax-shell --window files <dir>" (or settings --page X) reaches this window.
  window.uxOpen = function (o) {
    const sys = U.sys() || {};
    sys.page = (o && o.page) || ''; sys.file = (o && o.file) || '';
    if (NAME === 'files' || NAME === 'settings') { pcWins.slice().forEach(w => _pcCloseWin(w)); open(); fill(); }
  };

  // Closing the design window (Escape, a Close button) closes the real window too.
  const _pcCloseWin = pcCloseWin;
  // (window.close(), never urax.quit(): that powers the device off.)
  pcCloseWin = function (w) { _pcCloseWin.apply(this, arguments); if (!pcWins.length) window.close(); };

  // Keep the design's stage scale at 1 (its mouse mapping divides by it), also after resizes.
  const native = () => { sc = 1; rot = false; stage.style.transform = 'none'; };
  addEventListener('resize', native);
  native();

  // A native app is already in desktop mode. Begin with its content and skip the
  // simulator's timed desktop transition, wallpaper and taskbar setup.
  pcOn = appOpen = true;
  stage.classList.add('inapp', 'pcon');
  pcEl.classList.add('on');
  // host.js finishes its settings wiring on DocumentReady too; open after it has run.
  // Calculator and Photos keep their own size; the others fill the window.
  function fill() { const w = pcWins[pcWins.length - 1]; if (w && NAME !== 'calc' && typeof pcMax === 'function' && !w.max) pcMax(w); }
  setTimeout(() => { open(); fill(); }, 0);
})();

// Settings redraws itself every few seconds (Bluetooth, phones, audio...) by rebuilding the
// window's HTML, which threw the scroll back to the top. Keep every scrolled area in place.
(function () {
  if (typeof pcSetRender !== 'function') return;
  const draw = pcSetRender;
  const scrolled = root => [root, ...root.querySelectorAll('*')]
    .map((el, i) => (el.scrollTop > 0 ? { i, cls: typeof el.className === 'string' ? el.className : '', top: el.scrollTop } : null))
    .filter(Boolean);
  pcSetRender = function () {
    const root = typeof pcSetW !== 'undefined' && pcSetW && pcSetW.body;
    const saved = root ? scrolled(root) : [];
    const result = draw.apply(this, arguments);
    if (root && saved.length) {
      const all = [root, ...root.querySelectorAll('*')];
      for (const s of saved) {
        let el = all[s.i];
        if (!el || (typeof el.className === 'string' ? el.className : '') !== s.cls) {
          el = s.cls.trim() ? root.querySelector('.' + s.cls.trim().split(/\s+/).map(c => CSS.escape(c)).join('.')) : null;
        }
        if (el) el.scrollTop = s.top;
      }
    }
    return result;
  };
})();

(function () {
  // Files and Settings hide instead of closing, so the next open is instant. A hidden one still
  // holds a whole Chromium (about 300-500 MB on the PS4): after 5 minutes out of sight, end it.
  // Opening it again starts a fresh one (a few seconds).
  const U = window.urax;
  if (!U || U.mode() !== 'window') return;
  const NAME = (U.sys() || {}).window;
  if (NAME === 'files' || NAME === 'settings') {
    let gone = null;
    document.addEventListener('visibilitychange', () => {
      clearTimeout(gone);
      if (document.visibilityState === 'hidden') gone = setTimeout(() => U.svc('procs', { op: 'release-window' }), 5 * 60 * 1000);
    });
  }
})();
