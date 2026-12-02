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
    // The window fills the whole stage; KWin draws the real title bar and frame.
    '#pcwins .pw{left:0!important;top:0!important;width:1920px!important;height:1080px!important;border-radius:0!important;box-shadow:none!important;border:0!important}' +
    '#pcwins .pw .pwt,#pcwins .pw .prz{display:none!important}' +
    '#pcwins .pw .pwc{top:0!important;height:100%!important}';
  document.head.appendChild(css);

  const OPEN = {
    settings: () => pcSettings((U.sys() || {}).page || undefined),
    files: () => pcExplorer((U.sys() || {}).page || undefined),
    taskmgr: () => pcTaskMgr(),
    store: () => pcStore(),
  };
  const open = OPEN[NAME] || OPEN.settings;

  // Closing the design window (Escape, a Close button) closes the real window too.
  const _pcCloseWin = pcCloseWin;
  // (window.close(), never urax.quit(): that powers the device off.)
  pcCloseWin = function (w) { _pcCloseWin.apply(this, arguments); if (!pcWins.length) window.close(); };

  pcOpen();
  const xf = document.getElementById('pcxf');
  if (xf) xf.className = '';
  // host.js finishes its settings wiring on DocumentReady too; open after it has run.
  setTimeout(() => { open(); const w = pcWins[pcWins.length - 1]; if (w && typeof pcMax === 'function' && !w.max) pcMax(w); }, 0);
})();
