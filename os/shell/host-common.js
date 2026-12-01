// UraxOS shared host pieces, loaded before host.js / host-pc.js (not in the greeter).
// Real notifications and the camera/microphone indicator work the same in Console Mode
// and on the PC Mode taskbar surface; each surface shows them only while it is on screen.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;
  const nsvc = (op, x) => U.svc('notify', Object.assign({ op }, x || {}));

  // Notifications from every app (urax-notifyd). A hidden surface only records history.
  function notifications() {
    let after = -1;
    (function loop() {
      nsvc('wait', { after: Math.max(after, 0) }).then(r => {
        const list = (r.ok && r.result) || [];
        const backlog = after < 0;
        list.forEach(it => {
          after = Math.max(after, it.id);
          const n = { app: it.app, ty: it.ty, t: it.t, x: it.x, src: it.src, sticky: it.urgent ? 1 : 0, at: it.at,
            open: () => nsvc('action', { id: it.id, key: 'default' }) };
          if (backlog || document.hidden) { n.seen = false; nHist.unshift(n); if (nHist.length > 10) nHist.pop(); }
          else nNotify(n);
        });
        if (backlog && !list.length) after = 0;
        setTimeout(loop, r.ok ? 50 : 5000);
      });
    })();
  }

  // Camera / microphone in use: icon + what is used, in the corner opposite the cards.
  function privacy(parent, pos) {
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;' + pos + ';z-index:10002;display:none;gap:10px;align-items:center;padding:8px 16px;border-radius:999px;background:rgba(14,22,40,.62);backdrop-filter:blur(24px);border:1px solid #2A3A55;color:#E8F1FB;font-weight:600;font-size:18px;pointer-events:none';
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

  window.uraxCommon = { notifications, privacy, nsvc };
})();
