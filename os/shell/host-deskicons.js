// UraxOS PC Mode desktop icons, on the real ~/Desktop folder (svc/files).
// Runs on the "desk" surface only. Like Windows: icons sit on a grid and can be dragged
// anywhere (positions are kept per profile), selected with a box or Ctrl/Shift-click,
// sorted, auto-arranged, opened, renamed in place, cut/copied/pasted, deleted to the Trash,
// and files dropped from a Files window land here. The system icons (This PC, Trash, apps)
// come from the design's DESK list as before.
(function () {
  if (!window.urax || window.urax.mode() !== 'desktop' || window.urax.surface() !== 'desk') return;
  const U = window.urax;
  const fsv = (op, x) => U.svc('files', Object.assign({ op }, x || {}));
  const esc = window.uraxCommon.esc;
  const fileUrl = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
  const shq = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const KIND_ICO = { dir: 'folder', txt: 'txt', img: 'img', vid: 'vid', mus: 'mus', zip: 'zip', app: 'app', doc: 'doc', file: 'doc' };
  const CELL = [[84, 100], [104, 118], [132, 150]];  // grid cell per icon size (small, medium, large)

  const st = {
    home: null, desk: null, files: [], sel: new Set(), pos: {}, sort: 'name', auto: false, hidden: false,
    stamp: '', ren: null, thumbs: {}, launchers: {}, trash: 0,
  };
  const el = $('#pcicons');
  document.head.insertAdjacentHTML('beforeend', '<style>' +
    '#pcicons{display:block!important;overflow:hidden;right:12px}#pcicons.uxhide .pdi{display:none}' +
    '#pcicons .pdi{position:absolute;box-sizing:border-box;margin:0;transition:left .12s,top .12s;user-select:none}' +
    '#pcicons .pdi.drag{transition:none;opacity:.75;z-index:5;pointer-events:none}' +
    '#pcicons .pdi.drop{background:rgba(79,179,246,.25);border-color:#4FB3F6}' +
    '#pcicons .pdl{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}' +
    '#pcicons .pdi.on .pdl{-webkit-line-clamp:unset}' +
    '#pcicons .pdth{display:block;border-radius:6px;background:center/cover no-repeat #0B1220;box-shadow:0 2px 8px rgba(0,0,0,.5)}' +
    '#pcicons .pdcount{position:absolute;top:6px;right:14px;min-width:20px;height:20px;border-radius:10px;background:#4FB3F6;color:#0B1220;font:800 12px Cairo,sans-serif;display:grid;place-items:center}' +
    '#pcicons input.pdr{width:100%;box-sizing:border-box;font:inherit;font-size:14px;text-align:center;background:#0B1220;color:#E8F1FB;border:1px solid #4FB3F6;border-radius:4px;padding:2px}' +
    '#uxband{position:absolute;border:1px solid #4FB3F6;background:rgba(79,179,246,.18);z-index:4;pointer-events:none;display:none}' +
    '</style>');
  const band = document.createElement('div');
  band.id = 'uxband';
  el.appendChild(band);

  const prefSet = (key, value) => U.svc('session', { op: 'prefs-set', key, value });
  let saveT;
  const savePos = () => { clearTimeout(saveT); saveT = setTimeout(() => prefSet('deskPos', st.pos), 600); };
  const saveView = () => prefSet('deskView', { size: pcIcoSize, sort: st.sort, auto: st.auto, hidden: st.hidden });

  // ---- items ----
  const sysItems = () => DESK.map(d => ({ key: 'sys:' + d.n, n: d.n, sys: d }));
  const fileItems = () => st.files.map(f => ({ key: f.n, n: st.launchers[f.path] ? st.launchers[f.path].n : f.n, f }));
  const all = () => sysItems().concat(fileItems());
  const byKey = k => all().find(i => i.key === k);
  const selFiles = () => [...st.sel].map(byKey).filter(i => i && i.f).map(i => i.f.path);

  function sorted(list) {
    const k = st.sort;
    const f = list.filter(i => i.f).sort((a, b) => (b.f.dir - a.f.dir) || (k === 'date' ? b.f.mod - a.f.mod : k === 'size' ? b.f.size - a.f.size
      : k === 'type' ? (a.f.kind + a.n).localeCompare(b.f.kind + b.n) : a.n.localeCompare(b.n, undefined, { numeric: true, sensitivity: 'base' })));
    return list.filter(i => !i.f).concat(f);
  }
  function grid() {
    const [cw, ch] = CELL[pcIcoSize];
    const rows = Math.max(1, Math.floor(el.clientHeight / ch));
    const cols = Math.max(1, Math.floor(el.clientWidth / cw));
    return { cw, ch, rows, cols };
  }
  const cellOf = n => { const g = grid(); return [Math.floor(n / g.rows), n % g.rows]; };  // column by column, like Windows
  // Give every item a cell: kept positions first, new items in the first free cells.
  function place() {
    const g = grid(), items = sorted(all()), used = new Set(), out = {};
    if (!st.auto) items.forEach(i => {
      const p = st.pos[i.key];
      if (p && p[0] < g.cols && p[1] < g.rows && !used.has(p.join())) { out[i.key] = p; used.add(p.join()); }
    });
    let n = 0;
    items.forEach(i => {
      if (out[i.key]) return;
      while (used.has(cellOf(n).join())) n++;
      out[i.key] = cellOf(n); used.add(out[i.key].join()); n++;
    });
    return out;
  }
  function nearestFree(c, r, taken) {
    const g = grid();
    for (let d = 0; d < g.cols + g.rows; d++)
      for (let dc = -d; dc <= d; dc++)
        for (let dr = -d; dr <= d; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== d) continue;
          const x = c + dc, y = r + dr;
          if (x >= 0 && y >= 0 && x < g.cols && y < g.rows && !taken.has(x + ',' + y)) return [x, y];
        }
    return [c, r];
  }

  // ---- drawing ----
  function icon(i) {
    if (i.sys) return i.sys.app ? appIco(i.sys.app, 'big') : '<span class="pai big plain">' + PSV(PI[i.sys.ic] || PI.app) + '</span>';
    const f = i.f, L = st.launchers[f.path];
    if (L && L.icon) return '<span class="pai big uxi" style="background:none;box-shadow:none"><img src="' + fileUrl(L.icon) + '" alt="" style="width:100%;height:100%;object-fit:contain"></span>';
    const t = f.kind === 'img' ? f.path : st.thumbs[f.path];
    if (t) return '<span class="pai big plain pdth" style="background-image:url(\'' + fileUrl(t).replace(/'/g, '%27') + '\')"></span>';
    return '<span class="pai big plain">' + PSV(PI[KIND_ICO[f.kind] || 'doc'] || PI.doc) + '</span>';
  }
  let P = {};
  pcIcons = function () {
    el.className = 's' + pcIcoSize + (st.hidden ? ' uxhide' : '');
    P = place();
    const g = grid();
    [...el.querySelectorAll('.pdi')].forEach(x => x.remove());
    all().forEach(i => {
      const e = document.createElement('div');
      e.className = 'pdi' + (st.sel.has(i.key) ? ' on' : '');
      e.dataset.k = i.key;
      e.style.left = P[i.key][0] * g.cw + 'px';
      e.style.top = P[i.key][1] * g.ch + 'px';
      e.style.width = (g.cw - 6) + 'px';
      e.title = i.f ? i.n : '';
      e.innerHTML = icon(i) + (st.ren === i.key ? '<input class="pdr" value="' + esc(i.f.n) + '">' : '<span class="pdl">' + esc(i.n) + '</span>')
        + (i.sys && i.sys.app === 'trashbin' && st.trash ? '<span class="pdcount">' + st.trash + '</span>' : '');
      el.appendChild(e);
    });
    const r = el.querySelector('input.pdr');
    if (r) {
      r.focus(); r.setSelectionRange(0, r.value.replace(/\.[^.]+$/, '').length || r.value.length);
      const commit = () => {
        if (st.ren == null) return;
        const it = byKey(st.ren), v = r.value.trim(); st.ren = null;
        if (!it || !v || v === it.f.n) { pcIcons(); return; }
        fsv('rename', { path: it.f.path, name: v }).then(x => {
          if (!x.ok) toast(x.error);
          else { const nk = x.result.split('/').pop(); st.pos[nk] = st.pos[it.key] || P[it.key]; delete st.pos[it.key]; st.sel = new Set([nk]); savePos(); }
          load();
        });
      };
      r.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { st.ren = null; pcIcons(); } };
      r.onblur = commit;
      r.onmousedown = e => e.stopPropagation();
    }
  };

  // ---- loading ----
  function load() {
    if (!st.desk) return;
    fsv('list', { path: st.desk }).then(r => {
      st.files = r.ok ? r.result : [];
      // Pictures for videos/PDFs and names/icons for .desktop shortcuts, asked for once each.
      st.files.forEach(f => {
        if ((f.kind === 'vid' || /\.pdf$/i.test(f.n)) && st.thumbs[f.path] === undefined) {
          st.thumbs[f.path] = '';
          fsv('thumb', { path: f.path }).then(x => { if (x.ok && x.result) { st.thumbs[f.path] = x.result; pcIcons(); } });
        }
        if (/\.desktop$/.test(f.n) && !st.launchers[f.path]) {
          st.launchers[f.path] = { n: f.n.replace(/\.desktop$/, '') };
          fsv('launcher', { path: f.path }).then(x => { if (x.ok) { st.launchers[f.path] = x.result; pcIcons(); } });
        }
      });
      const keys = new Set(all().map(i => i.key));
      st.sel = new Set([...st.sel].filter(k => keys.has(k)));
      pcIcons();
    });
    fsv('stamp', { path: st.desk }).then(r => { st.stamp = r.ok ? r.result : ''; });
    fsv('places').then(r => { if (r.ok && r.result.trash !== st.trash) { st.trash = r.result.trash; pcIcons(); } });
  }
  Promise.all([fsv('places'), U.svc('session', { op: 'prefs-get' })]).then(([pl, pr]) => {
    st.home = pl.ok ? pl.result.home : null;
    st.trash = pl.ok ? pl.result.trash : 0;
    const d = pl.ok && pl.result.folders.find(f => f.n === 'Desktop');
    st.desk = d ? d.path : null;
    const p = (pr.ok && pr.result) || {};
    st.pos = p.deskPos || {};
    const v = p.deskView || {};
    if (v.size != null) pcIcoSize = v.size;
    st.sort = v.sort || 'name'; st.auto = !!v.auto; st.hidden = !!v.hidden;
    load();
  });
  // Live: something changed ~/Desktop (a download, a save, another window).
  setInterval(() => {
    if (!st.desk || st.ren || drag || document.hidden) return;
    fsv('stamp', { path: st.desk }).then(r => { if (r.ok && r.result !== st.stamp) load(); });
    fsv('places').then(r => { if (r.ok && r.result.trash !== st.trash) { st.trash = r.result.trash; pcIcons(); } });
  }, 5000);
  // Redraw when the icon area changes size (resolution change, first show).
  let lastSize = '';
  new ResizeObserver(() => { const s = el.clientWidth + 'x' + el.clientHeight; if (s !== lastSize) { lastSize = s; pcIcons(); } }).observe(el);

  // ---- actions ----
  function open(i) {
    if (!i) return;
    if (i.sys) { i.sys.app ? PAPPS[i.sys.app].open() : i.sys.f(); return; }
    if (i.f.dir) U.spawn('urax-shell --window files ' + shq(i.f.path));
    else if (/\.desktop$/.test(i.f.n)) U.spawn('gio launch ' + shq(i.f.path));
    else if (/\.(exe|pkg)$|^eboot\.bin$/i.test(i.f.n)) uraxCommon.openExe(i.f.path);  // Windows app, PS4 game
    else fsv('open', { path: i.f.path });
  }
  const done = r => { if (!r.ok) toast(r.error); load(); return r; };
  function trash(paths) {
    if (!paths.length) return;
    fsv('trash', { paths }).then(r => { if (r.ok) toast(paths.length + ' item(s) moved to Trash'); done(r); });
  }
  function clipSet(mode) { const p = selFiles(); if (!p.length) return; fsv('clip-set', { mode, paths: p }).then(() => toast(p.length + ' item(s) ' + (mode === 'cut' ? 'cut' : 'copied'))); }
  // Paste or drop into a folder; same-name items ask: replace, skip or keep both.
  function pasteInto(dir, mode, paths, after) {
    const run = conflict => fsv('paste', { mode, paths, dir, conflict }).then(r => { if (r.ok) after && after(); done(r); });
    fsv('conflicts', { mode, paths, dir }).then(r => {
      const names = (r.ok && r.result) || [];
      if (!names.length) { run('both'); return; }
      dgOpen({ t: names.length === 1 ? '“' + names[0] + '” already exists' : names.length + ' items already exist', x: 'Replace, skip, or keep both?', list: true, btns: [
        { t: 'Replace', f() { dgClose(); run('replace'); } }, { t: 'Skip these', f() { dgClose(); run('skip'); } },
        { t: 'Keep both', f() { dgClose(); run('both'); } }, { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
    });
  }
  function paste() {
    fsv('clip-get').then(r => {
      const c = r.ok && r.result;
      if (!c) { toast('Nothing to paste'); return; }
      pasteInto(st.desk, c.mode, c.paths, () => { if (c.mode === 'cut') fsv('clip-clear', { token: c.token }); });
    });
  }
  function emptyTrash() {
    dgOpen({ t: 'Empty Trash?', x: 'Everything in the Trash will be deleted permanently.', btns: [
      { t: 'Empty Trash', f() { dgClose(); fsv('empty').then(r => { if (r.ok) toast('Trash emptied'); done(r); }); } },
      { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
  }
  function props(i) {
    fsv('info', { path: i.f.path }).then(r => {
      const x = r.ok ? r.result : {};
      const sz = b => b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(1) + ' GB';
      dgOpen({ t: i.f.n, x: (i.f.dir ? 'Folder' : 'File') + ' • ' + (x.size != null ? sz(x.size) : '—') + (i.f.dir && x.count != null ? ' • ' + x.count + ' items' : '')
        + ' • modified ' + new Date(i.f.mod).toLocaleString('en-GB'), btns: [{ t: 'OK', f() { dgClose(); } }] });
    });
  }
  function newItem(op) {
    fsv(op, { dir: st.desk }).then(r => {
      if (!r.ok) { toast(r.error); return; }
      const k = r.result.split('/').pop();
      st.sel = new Set([k]); st.ren = k;
      // New items go where the menu was opened, when that cell is free.
      if (ctxCell) { st.pos[k] = nearestFree(ctxCell[0], ctxCell[1], new Set(Object.values(P).map(p => p.join()))); savePos(); }
      load();
    });
  }
  function arrange(by) { st.sort = by; st.pos = {}; savePos(); saveView(); pcIcons(); }

  // ---- menus ----
  let ctxCell = null;
  el.oncontextmenu = null;
  $('#pcwall').oncontextmenu = null;
  function deskMenu(e) {
    const g = grid(), b = el.getBoundingClientRect();
    ctxCell = [Math.floor((e.clientX - b.left) / g.cw), Math.floor((e.clientY - b.top) / g.ch)];
    st.sel.clear(); pcIcons();
    pcCtx(e, [
      { t: 'View: ' + ['Small', 'Medium', 'Large'][pcIcoSize] + ' icons', ic: 'grid', f: () => { pcIcoSize = (pcIcoSize + 1) % 3; saveView(); pcIcons(); } },
      { t: 'Sort by: ' + st.sort, ic: 'list', f: () => arrange({ name: 'date', date: 'type', type: 'size', size: 'name' }[st.sort]) },
      { t: (st.auto ? '✓ ' : '') + 'Auto arrange icons', f: () => { st.auto = !st.auto; if (st.auto) st.pos = {}; saveView(); savePos(); pcIcons(); } },
      { t: st.hidden ? 'Show desktop icons' : 'Hide desktop icons', f: () => { st.hidden = !st.hidden; saveView(); pcIcons(); } },
      { t: 'Refresh', ic: 'refresh', f: () => load() },
      { sep: 1 },
      { t: 'Paste', ic: 'paste', k: 'Ctrl+V', f: paste },
      { t: 'New folder', ic: 'folder', f: () => newItem('mkdir') },
      { t: 'New text document', ic: 'txt', f: () => newItem('touch') },
      { sep: 1 },
      { t: 'Open in Files', ic: 'folder', f: () => U.spawn('urax-shell --window files ' + shq(st.desk)) },
      { t: 'Open in Terminal', ic: 'term', f: () => U.spawn('konsole --workdir ' + shq(st.desk)) },
      { t: 'Display settings', ic: 'pc', f: () => pcSettings('Display') },
      { t: 'Personalize', ic: 'gear', f: () => pcSettings('Personalization') }]);
  }
  function itemMenu(e, i) {
    if (!st.sel.has(i.key)) { st.sel = new Set([i.key]); pcIcons(); }
    if (i.sys) {
      pcCtx(e, [{ t: 'Open', f: () => open(i) }].concat(i.sys.app === 'trashbin' ? [{ sep: 1 }, { t: 'Empty Trash', ic: 'trash', dis: !st.trash, f: emptyTrash }] : []));
      return;
    }
    const n = selFiles().length;
    pcCtx(e, [{ t: 'Open', f: () => open(i) },
      ...(n === 1 && !i.f.dir ? [{ t: 'Open with…', f: () => uraxCommon.openWith(i.f.path) }] : []),
      ...(i.f.kind === 'zip' ? [{ t: 'Extract here', ic: 'zip', f: () => fsv('extract', { path: i.f.path }).then(done) }] : []),
      ...(n === 1 && !i.f.dir && !/\.exe$/i.test(i.f.n) ? [{ t: 'Check Installer', ic: 'store', f: () => uraxCommon.checkInstaller(i.f.path) }] : []),
      { sep: 1 },
      { t: 'Cut', ic: 'cut', k: 'Ctrl+X', f: () => clipSet('cut') }, { t: 'Copy', ic: 'copy', k: 'Ctrl+C', f: () => clipSet('copy') },
      { t: 'Compress to ZIP', ic: 'zip', f: () => fsv('compress', { paths: selFiles(), dir: st.desk }).then(done) },
      ...(n === 1 ? [{ t: 'Rename', ic: 'rename', k: 'F2', f: () => { st.ren = i.key; pcIcons(); } }] : []),
      { t: 'Delete', ic: 'trash', k: 'Del', f: () => trash(selFiles()) },
      { sep: 1 },
      { t: 'Show in Files', ic: 'folder', f: () => U.spawn('urax-shell --window files ' + shq(st.desk)) },
      ...(n === 1 ? [{ t: 'Properties', ic: 'info', f: () => props(i) }] : [])]);
  }

  // ---- mouse: select, box select, drag to move or onto a folder/Trash ----
  let drag = null, boxSel = null;
  const itemAt = (x, y) => { const t = document.elementFromPoint(x, y); const d = t && t.closest && t.closest('#pcicons .pdi'); return d ? byKey(d.dataset.k) : null; };
  el.addEventListener('mousedown', e => {
    if (e.button !== 0 || e.target.closest('input')) return;
    const d = e.target.closest('.pdi');
    if (!d) {
      if (!e.ctrlKey) st.sel.clear();
      const b = el.getBoundingClientRect();
      boxSel = { x: e.clientX - b.left, y: e.clientY - b.top, base: new Set(st.sel) };
      pcIcons();
      return;
    }
    const k = d.dataset.k;
    if (e.shiftKey && st.sel.size) {
      const list = sorted(all()).map(i => i.key), a = list.indexOf([...st.sel][0]), z = list.indexOf(k);
      list.slice(Math.min(a, z), Math.max(a, z) + 1).forEach(x => st.sel.add(x));
    } else if (e.ctrlKey) { st.sel.has(k) ? st.sel.delete(k) : st.sel.add(k); }
    else if (!st.sel.has(k)) st.sel = new Set([k]);
    drag = { k, x: e.clientX, y: e.clientY, moved: false };
    pcIcons();
  });
  addEventListener('mousemove', e => {
    if (boxSel) {
      const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      const l = Math.min(x, boxSel.x), t = Math.min(y, boxSel.y), w = Math.abs(x - boxSel.x), h = Math.abs(y - boxSel.y);
      Object.assign(band.style, { display: 'block', left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px' });
      st.sel = new Set(boxSel.base);
      el.querySelectorAll('.pdi').forEach(d => {
        const r = d.getBoundingClientRect(), rl = r.left - b.left, rt = r.top - b.top;
        if (rl < l + w && rl + r.width > l && rt < t + h && rt + r.height > t) st.sel.add(d.dataset.k);
        d.classList.toggle('on', st.sel.has(d.dataset.k));
      });
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    el.querySelectorAll('.pdi').forEach(d => {
      if (!st.sel.has(d.dataset.k)) { d.classList.remove('drop'); return; }
      d.classList.add('drag'); d.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    });
    const over = itemAt(e.clientX, e.clientY);
    el.querySelectorAll('.pdi').forEach(d => d.classList.toggle('drop', !!over && d.dataset.k === over.key && !st.sel.has(over.key) && (over.f ? over.f.dir : over.sys.app === 'trashbin')));
  });
  addEventListener('mouseup', e => {
    if (boxSel) { boxSel = null; band.style.display = 'none'; pcIcons(); return; }
    if (!drag) return;
    const dr = drag; drag = null;
    if (!dr.moved) return;
    const over = itemAt(e.clientX, e.clientY);
    const paths = selFiles();
    if (over && !st.sel.has(over.key) && over.sys && over.sys.app === 'trashbin') { trash(paths); return; }
    if (over && !st.sel.has(over.key) && over.f && over.f.dir) { if (paths.length) pasteInto(over.f.path, e.ctrlKey ? 'copy' : 'cut', paths); else pcIcons(); return; }
    // Move on the grid: every selected icon keeps its offset from the one that was grabbed.
    const g = grid(), dc = Math.round((e.clientX - dr.x) / g.cw), drr = Math.round((e.clientY - dr.y) / g.ch);
    const moving = [...st.sel], taken = new Set(Object.keys(P).filter(k => !st.sel.has(k)).map(k => P[k].join()));
    if (st.auto) { st.auto = false; saveView(); Object.keys(P).forEach(k => { st.pos[k] = P[k]; }); }
    moving.forEach(k => {
      const p = P[k]; if (!p) return;
      const c = Math.min(g.cols - 1, Math.max(0, p[0] + dc)), r = Math.min(g.rows - 1, Math.max(0, p[1] + drr));
      st.pos[k] = nearestFree(c, r, taken); taken.add(st.pos[k].join());
    });
    savePos(); pcIcons();
  });
  el.addEventListener('dblclick', e => { const d = e.target.closest('.pdi'); if (d && !e.target.closest('input')) open(byKey(d.dataset.k)); });
  el.addEventListener('contextmenu', e => {
    e.preventDefault(); e.stopPropagation();
    const d = e.target.closest('.pdi');
    if (d) itemMenu(e, byKey(d.dataset.k)); else deskMenu(e);
  }, true);
  $('#pcwall').addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); deskMenu(e); }, true);

  // Files dragged in from a Files window (or any app that gives file:// links).
  // Same drive moves, another drive copies; Ctrl forces copy, Shift forces move (like Windows).
  const driveOf = p => { const m = /^\/(?:run\/media\/[^/]+|media|mnt)\/[^/]+/.exec(p || ''); return m ? m[0] : '/'; };
  const dropMode = (e, paths, dir) => e.ctrlKey ? 'copy' : e.shiftKey ? 'cut'
    : (paths.length && paths.every(p => driveOf(p) === driveOf(dir)) ? 'cut' : 'copy');
  const dropDir = e => { const o = itemAt(e.clientX, e.clientY); return o && o.f && o.f.dir ? o.f.path : st.desk; };
  el.addEventListener('dragover', e => {
    e.preventDefault();
    const dir = dropDir(e), o = itemAt(e.clientX, e.clientY);
    e.dataTransfer.dropEffect = dropMode(e, window.uxDragPaths || [], dir) === 'copy' ? 'copy' : 'move';
    el.querySelectorAll('.pdi').forEach(d => d.classList.toggle('drop', !!(o && o.f && o.f.dir && d.dataset.k === o.key)));
  });
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.querySelectorAll('.pdi.drop').forEach(d => d.classList.remove('drop')); });
  el.addEventListener('drop', e => {
    e.preventDefault();
    let paths = [];
    try { paths = JSON.parse(e.dataTransfer.getData('text/x-urax-paths') || '[]'); } catch (err) { paths = []; }
    if (!paths.length) paths = (e.dataTransfer.getData('text/uri-list') || '').split(/\r?\n/).filter(u => u.startsWith('file://')).map(u => decodeURIComponent(u.slice(7)));
    el.querySelectorAll('.pdi.drop').forEach(d => d.classList.remove('drop'));
    const dir = dropDir(e);
    paths = paths.filter(p => p !== dir && p.replace(/\/[^/]+$/, '') !== dir);
    if (paths.length) pasteInto(dir, dropMode(e, paths, dir), paths);
  });

  // ---- keyboard (the desk surface takes keys when it is clicked) ----
  addEventListener('keydown', e => {
    if (dgOn || st.ren || e.defaultPrevented || e.isComposing ||
        (e.target.closest && e.target.closest('input,textarea,[contenteditable]:not([contenteditable="false"])'))) return;
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (e.repeat && ((c && 'acvx'.includes(k) && k.length === 1) || ['delete', 'enter', 'f2'].includes(k))) {
      e.preventDefault();
      return;
    }
    const one = st.sel.size === 1 ? byKey([...st.sel][0]) : null;
    if (!c && !e.altKey && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) {
      const items = sorted(all());
      const now = items.findIndex(item => st.sel.has(item.key));
      const step = ['arrowleft', 'arrowup'].includes(k) ? -1 : 1;
      const next = now < 0 ? 0 : Math.max(0, Math.min(items.length - 1, now + step));
      if (items[next]) { st.sel = new Set([items[next].key]); pcIcons(); }
    }
    else if (k === 'delete') trash(selFiles());
    else if (k === 'f2' && one && one.f) { st.ren = one.key; pcIcons(); }
    else if (k === 'enter') [...st.sel].forEach(x => open(byKey(x)));
    else if (c && k === 'a') { st.sel = new Set(all().map(i => i.key)); pcIcons(); }
    else if (c && k === 'c') clipSet('copy');
    else if (c && k === 'x') clipSet('cut');
    else if (c && k === 'v') paste();
    else if (k === 'f5') load();
    else if (k === 'escape') { st.sel.clear(); pcIcons(); }
    else return;
    e.preventDefault();
  });
})();
