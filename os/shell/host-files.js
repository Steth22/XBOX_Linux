// UraxOS Files: the design's File Explorer window on the real file system (svc/files).
// Loaded in app windows (urax-shell --window files); same look as the design's simulator,
// but every folder, thumbnail, copy, move, rename and delete is real.
(function () {
  if (!window.urax || window.urax.mode() !== 'window') return;
  const U = window.urax;
  const fsv = (op, x) => U.svc('files', Object.assign({ op }, x || {}));
  const fileUrl = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICO = k => PI[{ dir: 'folder', file: 'doc' }[k] || k] || PI.doc;
  const KIND = { dir: 'Folder', txt: 'Text document', img: 'Image', vid: 'Video', mus: 'Audio', zip: 'Archive', app: 'App package', doc: 'Document', file: 'File' };
  const size = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(1) + ' GB';
  const date = t => { const d = new Date(t); return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  const base = p => p.replace(/\/+$/, '').split('/').pop() || '/';
  const parent = p => p === '/' ? null : (p.replace(/\/+$/, '').split('/').slice(0, -1).join('/') || '/');
  let PLACES = null, clip = null;
  const THUMB = {};  // video/PDF path -> picture (or '' while asked / when there is none)
  document.head.insertAdjacentHTML('beforeend', '<style>.fxi.drop,.fxsi.drop{outline:2px solid #4FB3F6;outline-offset:-2px;background:rgba(79,179,246,.16)}.fxwh{display:block;font-size:12px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}</style>');
  document.head.insertAdjacentHTML('beforeend', '<style>.uxprops{display:grid;grid-template-columns:120px 1fr;gap:8px 16px;margin:6px 0 4px;font-size:16px}.uxprops dt{color:var(--muted)}.uxprops dd{margin:0;word-break:break-all}</style>');

  pcExplorer = function (start) {
    const st = { loc: null, items: [], back: [], fwd: [], sel: new Set(), view: 'grid', sort: 'name', q: '', ren: null, busy: false, hidden: false, found: null, stamp: '' };
    let w;
    w = pcWin({ app: 'files', t: 'Files', w: 1180, h: 700, render: ww => { w = ww; init(); } });

    // View, sort and hidden files are kept per profile.
    const saveView = () => U.svc('session', { op: 'prefs-set', key: 'filesView', value: { view: st.view, sort: st.sort, hidden: st.hidden } });
    function init() {
      U.svc('session', { op: 'prefs-get' }).then(r => {
        const v = (r.ok && r.result && r.result.filesView) || {};
        if (v.view) st.view = v.view;
        if (v.sort) st.sort = v.sort;
        st.hidden = !!v.hidden;
        if (st.loc) load();
      });
      fsv('places').then(r => {
        PLACES = r.ok ? r.result : { home: '/', folders: [], drives: [], trash: 0 };
        go(start === 'pc' ? 'pc' : start === 'trash' ? 'trash:///' : (start && start[0] === '/' ? start : PLACES.home), true);
      });
    }
    function go(loc, noHistory) {
      if (!noHistory && st.loc) { st.back.push(st.loc); st.fwd = []; }
      st.loc = loc; st.sel.clear(); st.q = ''; st.ren = null; st.found = null;
      load();
    }
    function load() {
      if (st.loc === 'pc') { fsv('places').then(r => { if (r.ok) PLACES = r.result; st.items = []; draw(); }); return; }
      st.busy = true; draw();
      fsv('list', { path: st.loc, hidden: st.hidden }).then(r => {
        st.busy = false;
        if (!r.ok) { toast(r.error); st.items = []; } else st.items = r.result;
        // The desktop's own shortcuts (This PC, Trash, apps) are not files: show them in the
        // Desktop folder too, so it matches what the desktop shows.
        const dk = PLACES && PLACES.folders.find(f => f.n === 'Desktop');
        if (dk && st.loc === dk.path && typeof DESK !== 'undefined')
          st.items = DESK.map(d => ({ n: d.n, path: 'urax-desk:' + d.n, dir: false, size: 0, mod: 0, kind: 'app', ext: '', virt: d })).concat(st.items);
        draw();
      });
      fsv('stamp', { path: st.loc }).then(r => { st.stamp = r.ok ? r.result : ''; });
    }
    function items() {
      // Typing filters this folder at once; subfolders are searched too (st.found).
      let a = st.found || st.items.slice();
      if (st.q && !st.found) a = a.filter(x => x.n.toLowerCase().includes(st.q.toLowerCase()));
      const k = st.sort;
      a.sort((x, y) => (y.dir - x.dir) || (k === 'date' ? y.mod - x.mod : k === 'size' ? y.size - x.size : k === 'type' ? x.kind.localeCompare(y.kind) : x.n.localeCompare(y.n, undefined, { numeric: true, sensitivity: 'base' })));
      return a;
    }
    const sel = () => items().filter(x => st.sel.has(x.path) && !x.virt);
    const inTrash = () => st.loc === 'trash:///';
    const title = () => st.loc === 'pc' ? 'This PC' : inTrash() ? 'Trash' : st.loc === PLACES.home ? 'Home' : base(st.loc);

    function crumbs() {
      if (st.loc === 'pc' || inTrash()) return [['This PC', 'pc']].concat(inTrash() ? [['Trash', 'trash:///']] : []);
      const out = [];
      const home = PLACES.home;
      let p = st.loc;
      while (p) {
        out.unshift([p === home ? 'Home' : p === '/' ? 'System' : base(p), p]);
        if (p === home) break;
        p = parent(p);
      }
      return out;
    }

    function draw() {
      if (!w || !PLACES) return;
      const B = w.body, it = items(), s = sel(), path = crumbs();
      pcTitle(w, title() + ' — Files');
      const side = [['Home', PLACES.home, 'home']].concat(PLACES.folders.map(f => [f.n, f.path, { Desktop: 'desk', Documents: 'doc', Downloads: 'dl', Pictures: 'img', Music: 'mus', Videos: 'vid' }[f.n] || 'folder']),
        [null, ['This PC', 'pc', 'pc']], PLACES.drives.filter(d => d.removable).map(d => [d.n, d.path, 'usb']), [['Trash', 'trash:///', 'trash']]);
      const canPaste = st.loc !== 'pc' && !inTrash();
      B.innerHTML = '<div class="fxb"><div class="fxn"><button data-x="back"' + (st.back.length ? '' : ' disabled') + '>' + PSV(PI.back) + '</button><button data-x="fwd"' + (st.fwd.length ? '' : ' disabled') + '>' + PSV(PI.fwd) + '</button><button data-x="up"' + (st.loc !== 'pc' && !inTrash() && parent(st.loc) ? '' : ' disabled') + '>' + PSV(PI.up) + '</button><button data-x="ref">' + PSV(PI.refresh) + '</button></div>'
        + '<div class="fxa">' + path.map((p, k) => '<span data-p="' + k + '">' + esc(p[0]) + '</span>').join('<i>›</i>') + '</div>'
        + '<div class="fxs">' + PSV(PI.search) + '<input placeholder="Search ' + esc(title()) + '" value="' + esc(st.q) + '"></div></div>'
        + '<div class="fxt">' + (st.loc === 'pc' ? '' : inTrash()
          ? '<button data-x="restore"' + (s.length ? '' : ' disabled') + '>' + PSV(PI.restore) + 'Restore</button><button data-x="del"' + (s.length ? '' : ' disabled') + '>' + PSV(PI.trash) + 'Delete permanently</button><button data-x="empty"' + (st.items.length ? '' : ' disabled') + '>Empty Trash</button>'
          : '<button data-x="new">' + PSV(PI.plus) + 'New folder</button><button data-x="newt">' + PSV(PI.txt) + 'New file</button><i></i><button data-x="cut"' + (s.length ? '' : ' disabled') + '>' + PSV(PI.cut) + '</button><button data-x="copy"' + (s.length ? '' : ' disabled') + '>' + PSV(PI.copy) + '</button><button data-x="paste"' + (canPaste ? '' : ' disabled') + '>' + PSV(PI.paste) + '</button><button data-x="ren"' + (s.length === 1 ? '' : ' disabled') + '>' + PSV(PI.rename) + '</button><button data-x="del"' + (s.length ? '' : ' disabled') + '>' + PSV(PI.trash) + '</button>')
        + (st.loc === 'pc' ? '' : '<i></i><button data-x="sort">Sort: ' + st.sort + '</button><button data-x="view">' + PSV(st.view === 'grid' ? PI.list : PI.grid) + (st.view === 'grid' ? 'List' : 'Grid') + '</button>') + '</div>'
        + '<div class="fxm"><div class="fxside">' + side.map(x => x ? '<div class="fxsi' + (x[1] === st.loc ? ' on' : '') + '" data-s="' + esc(x[1]) + '">' + PSV(PI[x[2]] || PI.folder) + '<span>' + esc(x[0]) + '</span></div>' : '<div class="fxsep"></div>').join('') + '</div>'
        + '<div class="fxc ' + st.view + '">' + (st.loc === 'pc'
          ? '<div class="fxdrv">' + PLACES.drives.map(d => '<div class="fxd" data-d="' + esc(d.path) + '">' + PSV(PI[d.removable ? 'usb' : d.n === 'Home' ? 'home' : 'drive']) + '<span><b>' + esc(d.n) + '</b><small>' + esc(d.path) + '</small><i class="fxbar"><b style="width:' + Math.round(100 * d.used / Math.max(1, d.total)) + '%"></b></i><small>' + size(d.used) + ' used of ' + size(d.total) + '</small></span></div>').join('') + '</div>'
          : st.busy ? '<div class="pse">Loading…</div>'
          : (st.view === 'list' ? '<div class="fxh"><span>Name</span><span>Date modified</span><span>Type</span><span>Size</span></div>' : '')
            + (it.length ? it.map((x, i) => '<div class="fxi' + (st.sel.has(x.path) ? ' on' : '') + '" data-i="' + i + '">'
              + (x.kind === 'img' ? '<span class="fxth" style="background-image:url(\'' + fileUrl(x.path).replace(/'/g, '%27') + '\')"></span>'
                : THUMB[x.path] ? '<span class="fxth" style="background-image:url(\'' + fileUrl(THUMB[x.path]).replace(/'/g, '%27') + '\')"></span>'
                : '<span class="fxic t' + x.kind + '">' + PSV(ICO(x.kind)) + '</span>')
              + (st.ren === x.path ? '<input class="fxr" value="' + esc(x.n) + '">' : '<span class="fxl">' + esc(x.n) + (st.found && x.where ? '<small class="fxwh">' + esc(x.where) + '</small>' : '') + '</span>')
              + (st.view === 'list' ? '<span>' + date(x.mod) + '</span><span>' + (KIND[x.kind] || 'File') + '</span><span>' + (x.dir ? '' : size(x.size)) + '</span>' : '') + '</div>').join('')
              : '<div class="pse">' + (st.q ? (st.searching ? 'Searching subfolders…' : 'No items match “' + esc(st.q) + '”') : inTrash() ? 'Trash is empty' : 'This folder is empty') + '</div>'))
        + '</div>' + (s.length === 1 ? '<div class="fxp">' + (s[0].kind === 'img' ? '<div class="fxpi" style="background-image:url(\'' + fileUrl(s[0].path).replace(/'/g, '%27') + '\')"></div>' : '<div class="fxpc">' + PSV(ICO(s[0].kind)) + '</div>')
          + '<b>' + esc(s[0].n) + '</b><small>' + (KIND[s[0].kind] || 'File') + '</small><dl>' + (s[0].dir ? '' : '<dt>Size</dt><dd>' + size(s[0].size) + '</dd>') + '<dt>Modified</dt><dd>' + date(s[0].mod) + '</dd>' + (s[0].orig ? '<dt>From</dt><dd>' + esc(s[0].orig) + '</dd>' : '') + '</dl></div>' : '') + '</div>'
        + '<div class="fxst"><span>' + (st.loc === 'pc' ? PLACES.drives.length + ' drives' : it.length + ' items') + (s.length ? ' • ' + s.length + ' selected' : '') + '</span>' + (clip ? '<span>' + clip.paths.length + ' item(s) on clipboard (' + clip.mode + ')</span>' : '') + '</div>';

      B.querySelectorAll('[data-x]').forEach(b => b.onclick = e => { e.stopPropagation(); act(b.dataset.x); });
      B.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { const p = path[+x.dataset.p][1]; if (p !== st.loc) go(p); });
      B.querySelectorAll('[data-s]').forEach(x => x.onclick = () => { if (x.dataset.s !== st.loc) go(x.dataset.s); });
      B.querySelectorAll('[data-d]').forEach(x => x.onclick = x.ondblclick = () => go(x.dataset.d));
      const si = B.querySelector('.fxs input');
      si.oninput = () => {
        st.q = si.value; st.found = null; const p = si.selectionStart; draw(); const n = w.body.querySelector('.fxs input'); n.focus(); n.setSelectionRange(p, p);
        // After a pause, search the subfolders too (not in This PC or the Trash).
        clearTimeout(st.qt);
        if (st.q.trim().length >= 2 && st.loc !== 'pc' && !inTrash()) st.qt = setTimeout(() => {
          const q = st.q; st.searching = true; draw(); refocus();
          fsv('search', { path: st.loc, q }).then(r => { st.searching = false; if (st.q !== q) return; st.found = r.ok ? r.result : null; if (!r.ok) toast(r.error); draw(); refocus(); });
        }, 500);
      };
      const refocus = () => { const n = w.body.querySelector('.fxs input'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } };
      si.onkeydown = e => e.stopPropagation();
      const fc = B.querySelector('.fxc');
      fc.onclick = e => { if (!e.target.closest('.fxi')) { st.sel.clear(); draw(); } };
      fc.oncontextmenu = e => {
        if (e.target.closest('.fxi') || st.loc === 'pc') return;
        e.preventDefault(); e.stopPropagation(); st.sel.clear(); draw();
        pcCtx(e, inTrash() ? [{ t: 'Empty Trash', ic: 'trash', f: () => act('empty') }]
          : [{ t: 'New folder', ic: 'folder', f: () => act('new') }, { t: 'New text document', ic: 'txt', f: () => act('newt') }, { sep: 1 },
            { t: 'Paste', ic: 'paste', k: 'Ctrl+V', dis: !clip, f: () => act('paste') }, { t: 'Sort by: ' + st.sort, f: () => act('sort') },
            { t: st.view === 'grid' ? 'List view' : 'Grid view', f: () => act('view') }, { t: st.hidden ? 'Hide hidden files' : 'Show hidden files', f: () => { st.hidden = !st.hidden; saveView(); load(); } },
            { sep: 1 }, { t: 'Open in Terminal', ic: 'term', f: () => U.spawn("konsole --workdir '" + st.loc.replace(/'/g, "'\\''") + "'") },
            { t: 'Properties', ic: 'info', f: () => props({ path: st.loc, n: title(), dir: true, kind: 'dir' }) }]);
      };
      // Pictures for videos and PDFs, asked for once each.
      it.forEach(x => {
        if ((x.kind === 'vid' || /\.pdf$/i.test(x.n)) && THUMB[x.path] === undefined) {
          THUMB[x.path] = '';
          fsv('thumb', { path: x.path }).then(r => { if (r.ok && r.result) { THUMB[x.path] = r.result; clearTimeout(draw.tt); draw.tt = setTimeout(draw, 150); } });
        }
      });
      // Drag and drop like Windows: same drive moves, another drive copies; Ctrl forces copy,
      // Shift forces move. Drops from other apps (file:// links) work too, onto a folder, a
      // sidebar place or the empty part of the folder. Hovering a folder for a moment opens it.
      const driveOf = p => (String(p).match(/^\/run\/media\/[^/]+\/[^/]+|^\/media\/[^/]+|^\/mnt\/[^/]+/) || ['/'])[0];
      const dragPaths = e => {
        try { const own = JSON.parse(e.dataTransfer.getData('text/x-urax-paths') || '[]'); if (own.length) return own; } catch (err) { /* fall through */ }
        return (e.dataTransfer.getData('text/uri-list') || '').split(/\r?\n/).filter(u => u.startsWith('file://'))
          .map(u => { try { return decodeURIComponent(new URL(u).pathname); } catch (err) { return ''; } }).filter(Boolean);
      };
      const effect = (e, dest, paths) => e.ctrlKey ? 'copy' : e.shiftKey ? 'move'
        : (paths && paths.length && paths.every(p => driveOf(p) === driveOf(dest)) ? 'move' : paths && paths.length ? 'copy' : 'move');
      let spring = null;
      const dropOn = (el, dest, isFolder) => {
        el.ondragover = e => {
          if (!dest || inTrash()) return;
          e.preventDefault(); e.stopPropagation();
          e.dataTransfer.dropEffect = effect(e, dest, window.uxDragPaths);
          el.classList.add('drop');
          if (isFolder && (!spring || spring.el !== el)) {
            clearTimeout(spring && spring.t);
            spring = { el, t: setTimeout(() => { spring = null; go(dest); }, 1100) };
          }
        };
        el.ondragleave = () => { el.classList.remove('drop'); if (spring && spring.el === el) { clearTimeout(spring.t); spring = null; } };
        el.ondrop = e => {
          e.preventDefault(); e.stopPropagation(); el.classList.remove('drop');
          if (spring) { clearTimeout(spring.t); spring = null; }
          const all = dragPaths(e).filter(p => p !== dest && !dest.startsWith(p + '/'));
          const mode = effect(e, dest, all) === 'copy' ? 'copy' : 'cut';
          // Moving an item into the folder it is already in does nothing (like Windows).
          const paths = mode === 'cut' ? all.filter(p => parent(p) !== dest) : all;
          if (paths.length) pasteInto(dest, mode, paths);
        };
      };
      B.querySelectorAll('.fxsi').forEach(x => { const d = x.dataset.s; if (d && d[0] === '/') dropOn(x, d, false); });
      const pane = B.querySelector('.fxc');
      if (pane && st.loc && st.loc[0] === '/') dropOn(pane, st.loc, false);
      B.querySelectorAll('.fxi').forEach(d => {
        const x = it[+d.dataset.i];
        if (!inTrash() && !x.virt) {
          d.draggable = true;
          d.ondragstart = e => {
            if (!st.sel.has(x.path)) { st.sel.clear(); st.sel.add(x.path); }
            e.dataTransfer.setData('text/x-urax-paths', JSON.stringify([...st.sel]));
            // file:// links too, so the desktop and other apps accept the drop.
            e.dataTransfer.setData('text/uri-list', [...st.sel].map(p => fileUrl(p)).join(String.fromCharCode(13, 10)));
            e.dataTransfer.effectAllowed = 'copyMove';
            window.uxDragPaths = [...st.sel];
            // A small "N items" badge under the pointer instead of the whole row.
            const badge = document.createElement('div');
            badge.textContent = st.sel.size > 1 ? st.sel.size + ' items' : x.n;
            badge.style.cssText = 'position:fixed;top:-100px;left:0;padding:6px 10px;border-radius:8px;background:#4FB3F6;color:#0B1220;font:600 13px sans-serif;max-width:240px;overflow:hidden;white-space:nowrap';
            document.body.appendChild(badge);
            e.dataTransfer.setDragImage(badge, -12, -12);
            setTimeout(() => badge.remove(), 0);
          };
          d.ondragend = () => { window.uxDragPaths = null; };
          if (x.dir) dropOn(d, x.path, true);
        }
        d.onclick = e => { e.stopPropagation(); if (e.ctrlKey) { st.sel.has(x.path) ? st.sel.delete(x.path) : st.sel.add(x.path); } else if (e.shiftKey && st.sel.size) { const a = it.findIndex(q => st.sel.has(q.path)), b = it.indexOf(x); it.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(q => st.sel.add(q.path)); } else { st.sel.clear(); st.sel.add(x.path); } draw(); };
        d.ondblclick = () => open(x);
        d.oncontextmenu = e => {
          e.preventDefault(); e.stopPropagation();
          if (!st.sel.has(x.path)) { st.sel.clear(); st.sel.add(x.path); draw(); }
          pcCtx(e, inTrash() ? [{ t: 'Restore', ic: 'restore', f: () => act('restore') }, { t: 'Delete permanently', ic: 'trash', f: () => act('del') }]
            : [{ t: 'Open', f: () => open(x) }, ...(x.virt ? [] : [...(!x.dir && st.sel.size === 1 ? [{ t: 'Open with…', f: () => uraxCommon.openWith(x.path) }] : []), ...(st.found && x.where ? [{ t: 'Open file location', ic: 'folder', f: () => go(x.where) }] : []), { sep: 1 }, { t: 'Cut', ic: 'cut', k: 'Ctrl+X', f: () => act('cut') }, { t: 'Copy', ic: 'copy', k: 'Ctrl+C', f: () => act('copy') },
              { t: 'Compress to ZIP', ic: 'zip', f: () => act('zip') }, ...(x.kind === 'zip' ? [{ t: 'Extract here', ic: 'zip', f: () => act('unzip') }] : []),
              ...(!x.dir && x.ext !== 'exe' && st.sel.size === 1 ? [{ t: 'Check Installer', ic: 'store', f: () => uraxCommon.checkInstaller(x.path) }] : []),
              { t: 'Rename', ic: 'rename', k: 'F2', f: () => act('ren') }, { t: 'Delete', ic: 'trash', k: 'Del', f: () => act('del') }, { sep: 1 }, { t: 'Properties', ic: 'info', f: () => props(x) }])]);
        };
      });
      const r = B.querySelector('.fxr');
      if (r) {
        r.focus(); r.setSelectionRange(0, r.value.replace(/\.[^.]+$/, '').length || r.value.length);
        const commit = () => {
          if (st.ren == null) return;
          const old = st.ren, v = r.value.trim(); st.ren = null;
          if (!v || v === base(old)) { draw(); return; }
          fsv('rename', { path: old, name: v }).then(x => { if (!x.ok) toast(x.error); else { st.sel.clear(); st.sel.add(x.result); } load(); });
        };
        r.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { st.ren = null; draw(); } };
        r.onblur = commit;
      }
    }

    function open(x) {
      if (x.virt) {
        // This window has no taskbar wiring (host-pc.js): start the real apps directly.
        const run = { files: () => go(PLACES.home), brave: () => U.spawn('flatpak run com.brave.Browser'), steam: () => U.spawn('steam'),
          console: () => U.consoleMode && U.consoleMode() }[x.virt.app];
        if (run) run();
        else if (x.virt.n === 'This PC') go('pc');
        else if (x.virt.n === 'Trash') go('trash:///');
        return;
      }
      if (inTrash()) { props(x); return; }
      if (x.dir) go(x.path);
      else if (x.ext === 'exe' || x.ext === 'pkg' || /\/eboot\.bin$/i.test(x.path)) uraxCommon.openExe(x.path);  // Windows app, PS4 game
      else fsv('open', { path: x.path }).then(r => { if (!r.ok) toast(r.error); });
    }
    function props(x) {
      fsv('info', { path: x.path }).then(r => {
        const i = r.ok ? r.result : {};
        dgOpen({ t: x.n + ' properties', html: () => '<dl class="uxprops">' + [['Type', KIND[x.kind] || 'File'], ['Location', esc(parent(x.path) || '/')],
          ['Size', i.size != null ? size(i.size) + (x.dir ? ' • ' + i.count + ' items' : '') + (i.partial ? ' (some items could not be read)' : '') : '—'], ['Modified', i.mod ? date(i.mod) : '—'],
          ['Owner', esc(i.owner || '—')], ['Permissions', esc(i.perm || '—') + (i.writable === false ? ' (read only)' : '')]].map(p => '<dt>' + p[0] + '</dt><dd>' + p[1] + '</dd>').join('') + '</dl>',
          btns: [{ t: 'OK', f() { dgClose(); } }] });
      });
    }
    const done = r => { if (!r.ok) toast(r.error); load(); return r; };
    // Paste / drop: when names are already used there, ask like Windows (replace, skip, keep both).
    function pasteInto(dir, mode, paths, after) {
      const run = conflict => {
        toast(mode === 'cut' ? 'Moving…' : 'Copying…');
        fsv('paste', { mode, paths, dir, conflict }).then(r => { if (r.ok) { after && after(); toast(r.result.length + ' item(s) ' + (mode === 'cut' ? 'moved' : 'copied')); } done(r); });
      };
      fsv('conflicts', { mode, paths, dir }).then(r => {
        const names = (r.ok && r.result) || [];
        if (!names.length) { run('both'); return; }
        dgOpen({ t: names.length === 1 ? '“' + names[0] + '” already exists' : names.length + ' items already exist', x: 'The destination already has ' + (names.length === 1 ? 'an item' : 'items') + ' with the same name.', list: true, btns: [
          { t: 'Replace', f() { dgClose(); run('replace'); } },
          { t: 'Skip these', f() { dgClose(); run('skip'); } },
          { t: 'Keep both', f() { dgClose(); run('both'); } },
          { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
      });
    }
    // Live refresh: the folder is redrawn when something changes it from outside.
    const live = setInterval(() => {
      if (!w || !w.body || !document.body.contains(w.body)) { clearInterval(live); return; }
      if (st.busy || st.ren || st.loc === 'pc' || st.found || document.hidden || dgOn) return;
      fsv('stamp', { path: st.loc }).then(r => {
        if (!r.ok || !st.stamp || r.result === st.stamp) return;
        const keep = new Set(st.sel);
        fsv('list', { path: st.loc, hidden: st.hidden }).then(x => { if (!x.ok) return; st.items = x.result; st.sel = new Set([...keep].filter(p => x.result.some(i => i.path === p))); st.stamp = r.result; draw(); });
      });
    }, 3000);
    function act(a) {
      const s = sel(), paths = s.map(x => x.path);
      if (a === 'back' && st.back.length) { st.fwd.push(st.loc); st.loc = st.back.pop(); st.sel.clear(); load(); }
      else if (a === 'fwd' && st.fwd.length) { st.back.push(st.loc); st.loc = st.fwd.pop(); st.sel.clear(); load(); }
      else if (a === 'up') { const p = parent(st.loc); if (p && st.loc !== 'pc' && !inTrash()) go(p); }
      else if (a === 'ref') load();
      else if (a === 'new' || a === 'newt') fsv(a === 'new' ? 'mkdir' : 'touch', { dir: st.loc }).then(r => { if (!r.ok) { toast(r.error); return; } st.sel.clear(); st.sel.add(r.result); st.ren = r.result; load(); });
      else if (a === 'cut' || a === 'copy') { if (!paths.length || inTrash()) return; clip = { mode: a, paths }; fsv('clip-set', clip); toast(paths.length + ' item(s) ' + (a === 'cut' ? 'cut' : 'copied')); draw(); }
      else if (a === 'paste') {
        if (st.loc === 'pc' || inTrash()) return;
        // The clipboard is shared with the desktop and the other Files windows.
        fsv('clip-get').then(r => {
          const c = r.ok ? r.result : null;
          if (!c) { toast('Nothing to paste'); return; }
          pasteInto(st.loc, c.mode, c.paths, () => { if (c.mode === 'cut') { clip = null; fsv('clip-clear', { token: c.token }); } });
        });
      }
      else if (a === 'zip') { if (!s.length || inTrash()) return; toast('Compressing…'); fsv('compress', { paths, dir: st.loc }).then(r => { if (r.ok) { toast('Created ' + base(r.result)); st.sel.clear(); st.sel.add(r.result); } done(r); }); }
      else if (a === 'unzip') { if (s.length !== 1) return; toast('Extracting…'); fsv('extract', { path: s[0].path }).then(r => { if (r.ok) toast('Extracted to ' + base(r.result)); done(r); }); }
      else if (a === 'ren') { if (s.length === 1 && !inTrash()) { st.ren = s[0].path; draw(); } }
      else if (a === 'del') {
        if (!s.length) return;
        if (inTrash()) dgOpen({ t: 'Delete permanently?', x: s.length + ' item(s) will be deleted. This cannot be undone.', btns: [
          { t: 'Delete', f() { dgClose(); fsv('delete', { names: s.map(x => x.trash) }).then(done); } }, { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
        else fsv('trash', { paths }).then(r => { if (r.ok) toast(paths.length + ' item(s) moved to Trash'); done(r); });
      }
      else if (a === 'restore') { if (s.length) fsv('restore', { names: s.map(x => x.trash) }).then(r => { if (r.ok) toast('Restored'); done(r); }); }
      else if (a === 'empty') { if (st.items.length) dgOpen({ t: 'Empty Trash?', x: st.items.length + ' item(s) will be deleted permanently.', btns: [
          { t: 'Empty Trash', f() { dgClose(); fsv('empty').then(done); } }, { t: 'Cancel', dn: 1, f() { dgClose(); } }] }); }
      else if (a === 'sort') { st.sort = { name: 'date', date: 'size', size: 'type', type: 'name' }[st.sort]; saveView(); draw(); }
      else if (a === 'view') { st.view = st.view === 'grid' ? 'list' : 'grid'; saveView(); draw(); }
      else if (a === 'selall') { items().forEach(x => st.sel.add(x.path)); draw(); }
      else if (a === 'open') { if (s[0]) open(s[0]); }
    }
    // Windows-style keys inside the window.
    addEventListener('keydown', e => {
      if (!w || dgOn || e.defaultPrevented || e.isComposing ||
          (e.target.closest && e.target.closest('input,textarea,[contenteditable]:not([contenteditable="false"])'))) return;
      const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
      const m = c && k === 'c' ? 'copy' : c && k === 'x' ? 'cut' : c && k === 'v' ? 'paste' : c && k === 'a' ? 'selall'
        : k === 'delete' ? 'del' : k === 'f2' ? 'ren' : k === 'f5' ? 'ref' : k === 'enter' ? 'open' : k === 'backspace' ? 'back' : e.altKey && k === 'arrowup' ? 'up'
        : e.altKey && k === 'arrowleft' ? 'back' : e.altKey && k === 'arrowright' ? 'fwd' : null;
      if (!m) return;
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) act(m);
    }, true);
    return w;
  };
})();
