// UraxOS Task Manager: the design's Task Manager window on real numbers (svc/procs).
// Loaded in app windows (urax-shell --window taskmgr). Same tabs as the design: Processes,
// Performance, Startup apps, Details, Services.
(function () {
  if (typeof PI !== 'undefined' && !PI.perf) PI.perf = '<path d="M3 20h18"/><path d="M4 16l5-5 4 3 7-8"/><path d="M15 6h5v5"/>';
  if (!window.urax || window.urax.mode() !== 'window') return;
  const U = window.urax;
  const ps = (op, x) => U.svc('procs', Object.assign({ op }, x || {}));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const gb = b => (b / 1073741824).toFixed(1);
  const rate = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB/s' : (b / 1024).toFixed(0) + ' KB/s';
  const mbps = b => (b * 8 / 1e6).toFixed(1) + ' Mbps';
  const N = 60, H = { cpu: [], mem: [], gpu: [], disk: [], net: [] };
  Object.keys(H).forEach(k => { for (let i = 0; i < N; i++) H[k].push(0); });
  const push = (k, v) => { H[k].push(Math.max(0, Math.min(100, v || 0))); H[k].shift(); };
  let snap = null, startup = null, services = null;

  pcTaskMgr = function () {
    let tab = 'proc', sortK = 'cpu', sel = null, pm = 'cpu', w;
    let timer = 0;
    w = pcWin({ app: 'taskmgr', t: 'Task Manager', w: 1220, h: 740, render: ww => { w = ww; tick(); },
      onClose: () => { clearInterval(timer); timer = 0; w = null; } });
    const graph = (arr, col) => '<svg viewBox="0 0 600 200" preserveAspectRatio="none"><polyline points="' + arr.map((v, i) => (i * 600 / (N - 1)).toFixed(1) + ',' + (200 - v * 2).toFixed(1)).join(' ') + ' 600,200 0,200" fill="' + col + '33" stroke="' + col + '" stroke-width="2"/></svg>';

    function tick() {
      ps('snapshot').then(r => {
        if (r.ok) {
          snap = r.result;
          const m = snap.mem.total ? 100 * snap.mem.used / snap.mem.total : 0;
          push('cpu', snap.cpu); push('mem', m); push('gpu', snap.gpu == null ? 0 : snap.gpu);
          push('disk', Math.min(100, (snap.disk.read + snap.disk.write) / 1048576)); push('net', Math.min(100, (snap.net.rx + snap.net.tx) * 8 / 1e6));
        }
        draw();
      });
    }
    // One refresh timer per window, stopped when the window closes (each open used to add
    // another timer that kept reading every process for the rest of the session).
    timer = setInterval(() => { if (w && !w.min && !document.hidden) tick(); }, 2000);
    const load = () => { ps('startup').then(r => { startup = r.ok ? r.result : []; draw(); }); ps('services').then(r => { services = r.ok ? r.result : []; draw(); }); };
    load();

    // One row per program, like Windows: its processes added together.
    function groups() {
      const by = {};
      (snap ? snap.procs : []).forEach(p => {
        const k = (p.app ? 'a:' : 'b:') + p.n;
        const g = by[k] || (by[k] = { key: k, n: p.n, app: p.app, sys: p.sys, cpu: 0, mem: 0, pids: [] });
        g.cpu += p.cpu; g.mem += p.mem; g.pids.push(p.pid); g.sys = g.sys && p.sys;
      });
      return Object.values(by).sort((a, b) => sortK === 'name' ? a.n.localeCompare(b.n) : b[sortK] - a[sortK]);
    }

    function draw() {
      if (!w || w.min) return;
      const g = groups(), apps = g.filter(x => x.app), bg = g.filter(x => !x.app), last = k => H[k][N - 1];
      const nav = [['proc', 'Processes', 'task'], ['perf', 'Performance', 'perf'], ['start', 'Startup apps', 'power'], ['det', 'Details', 'list'], ['svc', 'Services', 'gear']];
      const row = x => '<div class="ptr2' + (sel === x.key ? ' on' : '') + '" data-p="' + esc(x.key) + '"><span class="ptn"><span class="pai xs plain">' + PSV(x.app ? PI.app : PI.gear) + '</span>' + esc(x.n) + (x.pids.length > 1 ? ' (' + x.pids.length + ')' : '') + '</span><span>' + x.cpu.toFixed(1) + '%</span><span>' + x.mem.toFixed(0) + ' MB</span><span>' + (x.sys ? 'System' : '') + '</span><span></span></div>';
      let main = '';
      if (!snap) main = '<div class="pse">Reading processes…</div>';
      else if (tab === 'proc') main = '<div class="pth"><b>Processes</b><button class="bt sc" data-x="end"' + (sel ? '' : ' disabled') + '>End task</button></div><div class="ptg"><div class="pthd">'
        + [['name', 'Name'], ['cpu', 'CPU ' + last('cpu').toFixed(0) + '%'], ['mem', 'Memory ' + last('mem').toFixed(0) + '%'], ['', ''], ['', '']].map(c => '<span data-s="' + c[0] + '" class="' + (c[0] && sortK === c[0] ? 'on' : '') + '">' + c[1] + '</span>').join('')
        + '</div><div class="ptsec">Apps (' + apps.length + ')</div>' + apps.map(row).join('') + '<div class="ptsec">Background processes (' + bg.length + ')</div>' + bg.map(row).join('') + '</div>';
      else if (tab === 'perf') {
        const s = snap, up = Math.floor(s.uptime);
        const M = [
          ['cpu', 'CPU', last('cpu').toFixed(0) + '%  ' + s.cores + ' threads', '#4FB3F6', [['Utilization', last('cpu').toFixed(0) + '%'], ['Model', esc(s.model || '—')], ['Processes', s.procs.length], ['Threads', s.threads], ['Up time', Math.floor(up / 86400) + 'd ' + Math.floor(up % 86400 / 3600) + 'h ' + Math.floor(up % 3600 / 60) + 'm']]],
          ['mem', 'Memory', gb(s.mem.used) + '/' + gb(s.mem.total) + ' GB', '#a184ff', [['In use', gb(s.mem.used) + ' GB'], ['Available', gb(s.mem.total - s.mem.used) + ' GB'], ['Swap', gb(s.swap.used) + ' / ' + gb(s.swap.total) + ' GB']]],
          ['gpu', 'GPU', s.gpu == null ? 'Not reported' : last('gpu').toFixed(0) + '%', '#4fd18b', [['Utilization', s.gpu == null ? 'Not reported by this graphics driver' : last('gpu').toFixed(0) + '%'], ['Adapter', esc((HW && HW.gpu) || '—')]]],
          ['disk', 'Disk', rate(s.disk.read + s.disk.write), '#ffd166', [['Read speed', rate(s.disk.read)], ['Write speed', rate(s.disk.write)]]],
          ['net', 'Network', esc(s.net.name || '—'), '#ff6b9a', [['Send', mbps(s.net.tx)], ['Receive', mbps(s.net.rx)], ['Adapter', esc(s.net.name || '—')]]]];
        const m = M.find(x => x[0] === pm);
        main = '<div class="ptpf"><div class="ptpl">' + M.map(x => '<div class="ptpi' + (x[0] === pm ? ' on' : '') + '" data-m="' + x[0] + '"><span class="ptpg">' + graph(H[x[0]], x[3]) + '</span><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></div>').join('')
          + '</div><div class="ptpm"><div class="pth"><b>' + m[1] + '</b><span>' + m[2] + '</span></div><div class="ptpb">' + graph(H[pm], m[3]) + '</div><div class="ptps">' + m[4].map(x => '<div><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('') + '</div></div></div>';
      }
      else if (tab === 'start') main = '<div class="pth"><b>Startup apps</b></div><div class="ptg"><div class="pthd s3"><span>Name</span><span>Status</span><span>Startup impact</span></div>'
        + (startup || []).map((s, k) => '<div class="ptr2 s3" data-st="' + k + '"><span class="ptn">' + esc(s.n) + '</span><span>' + (s.on ? 'Enabled' : 'Disabled') + '</span><span>' + esc(s.impact) + '</span></div>').join('')
        + '<p class="ptnote">Click an app to enable or disable it at sign-in (this profile only).</p></div>';
      else if (tab === 'det') main = '<div class="pth"><b>Details</b><button class="bt sc" data-x="kill"' + (typeof sel === 'number' ? '' : ' disabled') + '>End process</button></div><div class="ptg"><div class="pthd s4"><span>Name</span><span>PID</span><span>User</span><span>Memory</span></div>'
        + snap.procs.slice().sort((a, b) => b.mem - a.mem).map(p => '<div class="ptr2 s4' + (sel === p.pid ? ' on' : '') + '" data-d="' + p.pid + '"><span class="ptn">' + esc(p.n) + '</span><span>' + p.pid + '</span><span>' + esc(p.user) + '</span><span>' + p.mem.toFixed(0) + ' MB</span></div>').join('') + '</div>';
      else main = '<div class="pth"><b>Services</b></div><div class="ptg"><div class="pthd s4"><span>Name</span><span>Description</span><span>Status</span><span></span></div>'
        + (services || []).map((s, k) => '<div class="ptr2 s4"><span class="ptn">' + esc(s.n) + '</span><span>' + esc(s.d) + '</span><span>' + (s.on ? 'Running' : 'Stopped') + '</span><span><button class="bt sc" data-sv="' + k + '">' + (s.on ? 'Stop' : 'Start') + '</button></span></div>').join('') + '</div>';
      w.body.innerHTML = '<div class="ptm2"><div class="ptnav">' + nav.map(n => '<div class="ptni' + (n[0] === tab ? ' on' : '') + '" data-t="' + n[0] + '">' + PSV(PI[n[2]]) + '<span>' + n[1] + '</span></div>').join('') + '</div><div class="ptmain">' + main + '</div></div>';
      const B = w.body;
      B.querySelectorAll('[data-t]').forEach(e => e.onclick = () => { tab = e.dataset.t; sel = null; if (tab === 'start' || tab === 'svc') load(); draw(); });
      B.querySelectorAll('[data-s]').forEach(e => e.onclick = () => { if (e.dataset.s) { sortK = e.dataset.s; draw(); } });
      B.querySelectorAll('[data-p]').forEach(e => e.onclick = () => { sel = e.dataset.p; draw(); });
      B.querySelectorAll('[data-d]').forEach(e => e.onclick = () => { sel = +e.dataset.d; draw(); });
      B.querySelectorAll('[data-m]').forEach(e => e.onclick = () => { pm = e.dataset.m; draw(); });
      B.querySelectorAll('[data-st]').forEach(e => e.onclick = () => { const s = startup[+e.dataset.st]; ps('startup-set', { id: s.id, on: !s.on }).then(r => { if (!r.ok) toast(r.error); load(); }); });
      B.querySelectorAll('[data-sv]').forEach(e => e.onclick = () => { const s = services[+e.dataset.sv]; toast((s.on ? 'Stopping ' : 'Starting ') + s.n + '…'); ps('service-set', { n: s.n, on: !s.on }).then(r => { toast(r.ok ? s.n + (s.on ? ' stopped' : ' started') : r.error); load(); }); });
      const end = B.querySelector('[data-x=end]');
      if (end) end.onclick = () => {
        const x = groups().find(q => q.key === sel);
        if (!x) return;
        if (x.sys) { toast(x.n + ' is a system process and cannot be ended'); return; }
        if (x.n === 'UraxOS' || x.n === 'UraxOS (web content)') { toast('UraxOS cannot be ended from here'); return; }
        Promise.all(x.pids.map(pid => ps('end', { pid }))).then(rs => { const bad = rs.find(r => !r.ok); toast(bad ? bad.error : 'Ended ' + x.n); sel = null; tick(); });
      };
      const kill = B.querySelector('[data-x=kill]');
      if (kill) kill.onclick = () => {
        const p = snap && snap.procs.find(q => q.pid === sel);
        if (p && /^UraxOS/.test(p.n)) { toast('UraxOS cannot be ended from here'); return; }
        ps('end', { pid: sel }).then(r => { toast(r.ok ? 'Process ' + sel + ' ended' : r.error); sel = null; tick(); });
      };
    }
    return w;
  };
})();
