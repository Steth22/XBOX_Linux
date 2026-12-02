// UraxOS shared host pieces, loaded before host.js / host-pc.js (not in the greeter).
// Real notifications and the camera/microphone indicator work the same in Console Mode
// and on the PC Mode taskbar surface; each surface shows them only while it is on screen.
(function () {
  if (!window.urax || window.urax.host !== 'uraxos') return;
  const U = window.urax;
  const nsvc = (op, x) => U.svc('notify', Object.assign({ op }, x || {}));

  // Real system only: the design page keeps a simulator state (sample users, games, files,
  // notifications) in localStorage and restores it on every load. Never save or restore it.
  saveOff = true;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage unavailable */ }
  // No sample games or pictures on any surface: the design's library also simulates a download
  // ("Dead Cells is ready to play") that would pop up as a notification in PC Mode.
  // Console Mode refills these from the real system (host.js).
  LIB.splice(0, LIB.length);
  GAL.splice(0, GAL.length);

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
          if (backlog || document.hidden || it.quiet) { n.seen = false; nHist.unshift(n); if (nHist.length > 10) nHist.pop(); }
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
    el.className = 'uxpill';
    el.style.cssText = 'position:absolute;z-index:10002;display:none;font-size:16px;pointer-events:none;' + pos;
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

  // One look for every panel UraxOS adds (taskbar flyouts, widgets, clipboard, Quick Settings):
  // same radius, spacing, row height, button and switch sizes as the design's own flyouts.
  const css = document.createElement('style');
  css.textContent = [
    // Same tokens as the design's #pcfly / .psb / .pcci: 10px panels, 6px buttons, 20px padding,
    // 15-16px text, filled buttons without borders.
    '.uxp{position:absolute;z-index:10001;background:rgba(14,22,40,.96);backdrop-filter:blur(30px);border:1px solid #2A3A55;border-radius:10px;box-shadow:0 30px 90px rgba(0,0,0,.6);padding:20px;color:#E8F1FB;font-size:16px;line-height:1.35;box-sizing:border-box}',
    '.uxh{font-weight:700;font-size:18px;margin:0 0 10px}',
    '.uxsec{font-weight:700;font-size:15px;color:#E8F1FB;margin:14px 0 4px}',
    '.uxrow{display:flex;align-items:center;gap:12px;min-height:48px;padding:6px 0;border-bottom:1px solid #2A3A55;box-sizing:border-box}',
    '.uxrow:last-child{border-bottom:0}.uxrow.click{cursor:pointer}.uxrow.click:hover{background:rgba(79,179,246,.08)}',
    '.uxgrow{flex:1;min-width:0}.uxgrow b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.uxsub{color:#9FB3C8;font-size:14px}',
    '.uxbtn{min-height:34px;padding:6px 14px;border-radius:6px;border:0;background:rgba(232,241,251,.08);color:#E8F1FB;font:inherit;font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box}',
    '.uxbtn:hover{background:rgba(232,241,251,.16)}.uxbtn.pri{background:var(--blue,#4FB3F6);color:#0B1220;font-weight:700}.uxbtn.pri:hover{filter:brightness(1.08)}',
    '.uxbtn.danger{background:rgba(232,80,58,.16);color:#ff8a75}.uxbtn.danger:hover{background:rgba(232,80,58,.26)}.uxbtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}',
    '.uxw{width:440px}.uxw.wide{width:520px}',
    '.uxtg{flex:none;width:44px;height:24px;border-radius:12px;position:relative;background:#3a4b63}.uxtg.on{background:var(--blue,#4FB3F6)}',
    '.uxtg i{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s}.uxtg.on i{left:23px}',
    '.uxbar{height:6px;border-radius:3px;background:#2A3A55;overflow:hidden}.uxbar i{display:block;height:100%;background:var(--blue,#4FB3F6)}',
    '.uxpill{display:flex;gap:10px;align-items:center;padding:8px 16px;border-radius:999px;background:rgba(14,22,40,.62);backdrop-filter:blur(24px);border:1px solid #2A3A55;color:#E8F1FB;font-weight:600}',
    '.uxin{width:100%;height:40px;box-sizing:border-box;border-radius:6px;border:1px solid #2A3A55;background:#0B1220;color:#E8F1FB;font:inherit;padding:0 12px}',
    '.uxcard{background:rgba(232,241,251,.05);border:1px solid #2A3A55;border-radius:10px;padding:14px 16px;margin-bottom:12px}',
  ].join('');
  document.head.appendChild(css);
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

  window.uraxCommon = { notifications, privacy, nsvc, esc };
})();
