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
    '#stage>*:not(#pc):not(#toast):not(#dg){display:none!important}' +
    '#pc>*:not(#pcwins){display:none!important}' +
    // Real size like any app (not the 1920x1080 console stage scaled into the window).
    '#fit,#stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important}' +
    '#stage{transform:none!important}' +
    // The window fills the view; KWin draws the real title bar and frame.
    '#pcwins .pw{left:0!important;top:0!important;width:100vw!important;height:100vh!important;border-radius:0!important;box-shadow:none!important;border:0!important}' +
    '#pcwins .pw .pwt,#pcwins .pw .prz{display:none!important}' +
    '#pcwins .pw .pwc{top:0!important;height:100%!important}';
  document.head.appendChild(css);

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

  pcOpen();
  const xf = document.getElementById('pcxf');
  if (xf) xf.className = '';
  // host.js finishes its settings wiring on DocumentReady too; open after it has run.
  // Calculator and Photos keep their own size; the others fill the window.
  function fill() { const w = pcWins[pcWins.length - 1]; if (w && NAME !== 'calc' && typeof pcMax === 'function' && !w.max) pcMax(w); }
  setTimeout(() => { open(); fill(); }, 0);
})();
