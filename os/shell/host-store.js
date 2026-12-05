// Urax Store: the design's store window on real Flathub (svc/store). Loaded in app windows
// (urax-shell --window store). The design's catalog (STORE) is the featured list; the search
// box searches the whole Flathub catalog; install/remove are real, with live progress.
(function () {
  if (!window.urax || window.urax.mode() !== 'window') return;
  const U = window.urax;
  const sv = (op, x) => U.svc('store', Object.assign({ op }, x || {}));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fileUrl = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
  const PAL = [['#4FB3F6', '#1d3a6a'], ['#8b6cff', '#2f1d6a'], ['#4fd18b', '#1d5a3a'], ['#ff7a3d', '#7a2a0f'], ['#e86aa8', '#5a2a7a']];

  pcStore = function () {
    const cats = ['All', 'Installed', 'Browsers', 'Games', 'Media', 'Creative', 'Development', 'Productivity'];
    let cat = 'All', q = '', w, inst = {}, jobs = {}, results = null, searching = false, icons = {};
    w = pcWin({ app: 'store', t: 'Urax Store', w: 1240, h: 760, render: ww => { w = ww; refresh(); } });

    function refresh() {
      sv('installed').then(r => { inst = {}; (r.ok ? r.result : []).forEach(a => { inst[a.id] = a; }); fetchIcons(); draw(); });
    }
    function fetchIcons() {
      const ids = new Set(STORE.map(s => s.id).concat(Object.keys(inst), (results || []).map(s => s.id)));
      ids.forEach(id => { if (!(id in icons)) { icons[id] = null; sv('icon', { id }).then(r => { if (r.ok && r.result) { icons[id] = r.result; draw(); } }); } });
    }
    // Progress of running installs/removals.
    setInterval(() => {
      if (!Object.keys(jobs).length) return;
      sv('progress').then(r => {
        if (!r.ok) return;
        Object.keys(jobs).forEach(id => {
          const p = r.result[id];
          if (!p) return;
          jobs[id] = p;
          if (p.done) {
            delete jobs[id];
            if (p.ok) delete icons[id];
            const name = (STORE.find(s => s.id === id) || (results || []).find(s => s.id === id) || inst[id] || { n: id }).n;
            toast(p.ok ? name + (p.action === 'install' ? ' installed' : ' removed') : 'Could not ' + p.action + ' ' + name + (p.error ? ': ' + p.error : ''));
            refresh();
          }
        });
        draw();
      });
    }, 1500);

    function list() {
      if (q.trim().length >= 2) return results || [];
      if (cat === 'Installed') return Object.values(inst).map(a => ({ id: a.id, n: a.n, d: a.size ? a.size + ' • ' + (a.scope === 'user' ? 'this profile' : 'all profiles') : '', c: 'Installed' }));
      return STORE.filter(s => cat === 'All' || s.c === cat);
    }
    function draw() {
      if (!w) return;
      const L = list();
      w.body.innerHTML = '<div class="pst"><div class="pstn">' + cats.map(c => '<div class="pstc' + (c === cat && q.trim().length < 2 ? ' on' : '') + '">' + c + '</div>').join('') + '</div><div class="pstm"><div class="psts">' + PSV(PI.search) + '<input placeholder="Search Flathub" value="' + esc(q) + '"></div><div class="pstg">'
        + L.map((s, k) => {
          const j = jobs[s.id], on = !!inst[s.id], col = s.col || PAL[k % PAL.length];
          const ico = icons[s.id] ? '<span class="pai" style="background:none"><img src="' + esc(fileUrl(icons[s.id])) + '" alt="" style="width:100%;height:100%;object-fit:contain"></span>' : '<span class="pai" style="background:linear-gradient(150deg,' + col[0] + ',' + col[1] + ')"><b>' + esc(s.n[0] || '?') + '</b></span>';
          return '<div class="psta">' + ico + '<span class="pstt"><b>' + esc(s.n) + '</b><small>' + esc(s.d || '') + '</small><small>' + esc(s.c || 'Flathub') + ' • Flatpak</small></span>'
            + (j ? '<span class="pstp"><i style="width:' + Math.max(4, j.pct) + '%"></i></span>'
              : '<button class="bt' + (on ? ' sc' : '') + '" data-k="' + esc(s.id) + '">' + (on ? 'Uninstall' : 'Install') + '</button>') + '</div>';
        }).join('') + (searching ? '<div class="pse">Searching Flathub…</div>' : L.length ? '' : '<div class="pse">' + (q.trim().length >= 2 ? 'No apps found' : cat === 'Installed' ? 'No apps installed yet' : 'No apps found') + '</div>') + '</div></div></div>';
      w.body.querySelectorAll('.pstc').forEach(c => c.onclick = () => { cat = c.textContent; q = ''; results = null; draw(); });
      const i = w.body.querySelector('input');
      i.oninput = () => {
        q = i.value; const p = i.selectionStart;
        clearTimeout(draw.t);
        if (q.trim().length >= 2) draw.t = setTimeout(() => { searching = true; draw(); sv('search', { q: q.trim() }).then(r => { searching = false; results = r.ok ? r.result : []; if (!r.ok) toast(r.error || 'Search failed'); fetchIcons(); draw(); }); }, 500);
        else results = null;
        draw(); const n = w.body.querySelector('.psts input'); n.focus(); n.setSelectionRange(p, p);
      };
      i.onkeydown = e => e.stopPropagation();
      w.body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        const id = b.dataset.k, on = !!inst[id];
        const name = L.find(s => s.id === id)?.n;
        const go = () => sv(on ? 'remove' : 'install', { id, name }).then(r => { if (!r.ok) { toast(r.error); return; } jobs[id] = { pct: 0 }; draw(); });
        if (on) dgOpen({ t: 'Uninstall?', x: 'Remove this app? Its settings stay in your profile.', btns: [{ t: 'Uninstall', f() { dgClose(); go(); } }, { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
        else go();
      });
    }
    return w;
  };
})();
