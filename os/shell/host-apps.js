// UraxOS Text Editor and Photos: the design's windows on real files (svc/files).
// Loaded in app windows (urax-shell --window notes|photos [--file <path>]). The Calculator
// needs nothing here: the design's calculator already does real math.
(function () {
  if (!window.urax || window.urax.mode() !== 'window') return;
  const U = window.urax;
  const fsv = (op, x) => U.svc('files', Object.assign({ op }, x || {}));
  const fileUrl = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
  const base = p => p.split('/').pop();
  const dir = p => p.split('/').slice(0, -1).join('/') || '/';
  let HOME = null;
  fsv('places').then(r => { if (r.ok) HOME = r.result.home; });

  // ---- Text Editor ----
  pcNotes = function (path) {
    let f = path || null, dirty = false, w;
    w = pcWin({ app: 'notes', t: 'Text Editor', w: 880, h: 620, render: ww => { w = ww; build(); } });
    function build() {
      w.body.innerHTML = '<div class="pnt"><div class="pnm"><button data-x="new">New</button><button data-x="open">Open</button><button data-x="save">Save</button><button data-x="saveas">Save as</button></div><textarea spellcheck="false" placeholder="Start typing…"></textarea><div class="pns"><span class="pnc2"></span><span>UTF-8 • Plain text</span></div></div>';
      const ta = w.body.querySelector('textarea'), st = w.body.querySelector('.pnc2');
      const upd = () => { const t = ta.value; st.textContent = t.length + ' characters • ' + (t.trim() ? t.trim().split(/\s+/).length : 0) + ' words'; pcTitle(w, (dirty ? '• ' : '') + (f ? base(f) : 'Untitled') + ' — Text Editor'); };
      const load = p => fsv('read', { path: p }).then(r => { if (!r.ok) { toast(r.error); return; } f = p; ta.value = r.result; dirty = false; upd(); });
      const save = as => {
        if (!f || as) {
          const folder = f ? dir(f) : (HOME || '') + '/Documents';
          dgOpen({ t: 'Save as', x: 'Saved in ' + folder.replace(HOME || '\0', 'Home'), input: { ph: 'File name' }, btns: [
            { t: 'Save', f() { let v = $('#dgin').value.trim(); if (!v || v.includes('/')) { dgC.err = 'Type a file name'; dgDraw(); return; } if (!/\.\w+$/.test(v)) v += '.txt';
              dgClose(); fsv('write', { path: folder + '/' + v, text: ta.value, new: true }).then(r => { if (!r.ok) { toast(r.error); return; } f = r.result; dirty = false; upd(); toast('Saved ' + base(f)); }); } },
            { t: 'Cancel', dn: 1, f() { dgClose(); } }] });
          return;
        }
        fsv('write', { path: f, text: ta.value }).then(r => { if (!r.ok) { toast(r.error); return; } dirty = false; upd(); toast('Saved ' + base(f)); });
      };
      ta.oninput = () => { dirty = true; upd(); };
      ta.onkeydown = e => { e.stopPropagation(); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(e.shiftKey); } };
      w.body.querySelectorAll('[data-x]').forEach(b => b.onclick = () => {
        const x = b.dataset.x;
        if (x === 'new') { f = null; ta.value = ''; dirty = false; upd(); }
        else if (x === 'save') save(false);
        else if (x === 'saveas') save(true);
        else fsv('list', { path: (f ? dir(f) : (HOME || '') + '/Documents') }).then(r => {
          const txt = (r.ok ? r.result : []).filter(e => e.kind === 'txt').slice(0, 12);
          dgOpen({ t: 'Open a text file', x: txt.length ? '' : 'No text files in this folder', list: 1, btns: txt.map(e => ({ t: e.n, f() { dgClose(); load(e.path); } })).concat([{ t: 'Cancel', dn: 1, f() { dgClose(); } }]) });
        });
      });
      upd();
      if (f) load(f);
      setTimeout(() => ta.focus(), 60);
    }
    return w;
  };

  // ---- Photos ----
  pcPhotos = function (path) {
    let pics = [], i = 0, z = 1, w;
    w = pcWin({ app: 'photos', t: 'Photos', w: 1100, h: 700, render: ww => { w = ww; start(); } });
    function start() {
      const where = path || (HOME ? HOME + '/Pictures' : null);
      if (!where) { setTimeout(start, 200); return; }
      fsv('images', { path: where }).then(r => {
        pics = r.ok ? r.result : [];
        i = Math.max(0, path ? pics.indexOf(path) : 0);
        draw();
      });
    }
    function draw() {
      const p = pics[i];
      pcTitle(w, (p ? base(p) : 'Photos') + ' — Photos');
      w.body.innerHTML = '<div class="pph2"><div class="ppi" style="background-image:url(\'' + (p ? fileUrl(p).replace(/'/g, '%27') : '') + '\');transform:scale(' + z + ')"></div>'
        + (p ? '' : '<div class="pse" style="position:absolute;inset:0;display:grid;place-items:center">No pictures here yet</div>')
        + '<button class="ppn l">' + PSV(PI.back) + '</button><button class="ppn r">' + PSV(PI.fwd) + '</button><div class="ppb"><span>' + (pics.length ? (i + 1) + ' / ' + pics.length : '0') + '</span><button data-z="-">−</button><span>' + Math.round(z * 100) + '%</span><button data-z="+">+</button><button data-w="1"' + (p ? '' : ' disabled') + '>Set as desktop background</button></div></div>';
      const step = d => { if (!pics.length) return; i = (i + d + pics.length) % pics.length; z = 1; draw(); };
      w.body.querySelector('.l').onclick = () => step(-1);
      w.body.querySelector('.r').onclick = () => step(1);
      w.body.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { z = pcClamp(z + (b.dataset.z === '+' ? .25 : -.25), .5, 3); draw(); });
      w.body.querySelector('[data-w]').onclick = () => { if (!p) return; U.svc('session', { op: 'prefs-set', key: 'wallpaper', value: p }).then(r => toast(r.ok ? 'Desktop background changed' : 'Could not change the background')); };
      w.step = step;
    }
    addEventListener('keydown', e => { if (!w || !w.step || dgOn) return; if (e.key === 'ArrowLeft') w.step(-1); else if (e.key === 'ArrowRight') w.step(1); });
    return w;
  };
})();
