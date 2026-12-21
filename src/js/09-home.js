/* =====================================================================
 *  HOME  (only the logged-in person's numbers)
 * ===================================================================== */
SCR.home = {
  build: function (el) {
    el.appendChild(h('div', { class: 'top clean' },
      h('div', { style: { flex: 1, display: 'flex', alignItems: 'center', gap: '10px' } }, markSVG('mini-mark sm'),
        h('div', null, h('div', { class: 'brand-t' }, 'PACKPROOF'), h('div', { class: 'brand-s' }, 'Dermatouch'))),
      h('span', { class: 'badge b-ok', id: 'net-pill' }, '● Online'),
      bellBtn(),
      h('button', { class: 'ib', id: 'theme-btn', onclick: function () { toggleTheme(); this.replaceChild(icon(document.body.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'), this.firstChild); } }, icon(document.body.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'))));
    el.appendChild(h('div', { id: 'home-body' }));
  },
  show: function () {
    renderHome(); loadHomeStats(); updateBell();
    loadOverview(30, function (o) { if (o && $('home-ov')) { overviewCard($('home-ov')); pendingReminder(); } });
  },
  onJobs: function () { renderHomeSync(); }
};
var DAILY_GOAL = 40;
function renderHome() {
  var u = me(); if (!u) return;
  var b = clear($('home-body'));
  var st = (S.stats && S.stats.me) || {};
  var ring = progressRing(Math.min(1, (st.todayBoxes || 0) / DAILY_GOAL), 'ring-boxes');
  b.appendChild(h('div', { class: 'hero' },
    h('div', { class: 'hero-top' },
      h('button', { class: 'av-ring', onclick: function () { go('profile'); } }, avatar(u, 56)),
      h('div', { class: 'tx' }, h('div', { class: 'g' }, greet() + ' 👋'), h('div', { class: 'n' }, u.name),
        h('span', { class: 'role' }, u.role === 'admin' ? 'ADMIN' : 'PACKER')),
      isAdmin() ? h('button', { class: 'ib glassbtn', onclick: function () { go('admin'); } }, icon('settings')) : null),
    h('div', { class: 'hero-stats' },
      h('div', { class: 'ringwrap' }, ring, h('div', { class: 'ring-c' }, h('b', { id: 'st-boxes' }, st.todayBoxes || 0), h('small', null, 'aaj ke box'))),
      h('div', { class: 'hs-list' },
        heroStat('st-orders', st.todayOrders, 'Orders aaj', 'clip'),
        heroStat('st-man', st.todayManifests, 'Manifest aaj', 'truck'),
        heroStat('st-total', st.total, 'Meri total photos', 'cloud')))));
  b.appendChild(h('div', { id: 'storage-banner' }));
  b.appendChild(h('div', { id: 'home-sync' }));
  var ovw = h('div', { id: 'home-ov' }); b.appendChild(ovw); overviewCard(ovw);
  b.appendChild(h('div', { class: 'actions stagger' },
    actTile('a1', 'camera', 'Box Photo', 'Ek-ek box', function () { go('capture'); }),
    actTile('a2', 'layers', 'Bulk Upload', 'Camera / Gallery', function () { go('bulk'); }),
    actTile('a3', 'truck', 'Courier Manifest', 'Pickup proof', function () { go('manifest'); }),
    actTile('a4', 'chart', 'Overview', 'Pending / complete', function () { go('overview'); }),
    h('button', { class: 'act wide rsact', onclick: function () { go('reship'); } }, h('div', { class: 'ai' }, icon('refresh')),
      h('div', { style: { flex: 1 } }, h('b', null, 'Reship'), h('small', null, 'Courier ne shipment kho diya? Dobara bhejo')), icon('chev', 'ico'))));
  var q = h('input', { class: 'inp', inputmode: 'numeric', placeholder: 'Doc number → seedha photo', style: { marginBottom: 0 } });
  var qgo = function () { if (!q.value.trim()) { toast('Doc number dalo', true); return; } setDoc(canonDoc(/^\d+$/.test(q.value.trim()) ? S.settings.docPrefix + q.value.trim() : q.value)); go('capture'); };
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); qgo(); } });
  b.appendChild(h('div', { class: 'quick' }, h('span', { class: 'pfx' }, S.settings.docPrefix), q, h('button', { class: 'qbtn', onclick: qgo }, icon('search'))));
  var rec = recentDocs(6);
  b.appendChild(h('div', { class: 'sec' }, 'Mere recent orders', h('button', { onclick: function () { go('history'); } }, 'Sab dekho')));
  if (!rec.length) b.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big float' }, '📦'), 'Abhi koi upload nahi. "Box Photo" se shuru karo.'));
  var rl = h('div', { class: 'stagger' });
  rec.forEach(function (r) {
    rl.appendChild(h('button', { class: 'list-row', onclick: function () { setDoc(r.doc); go('capture'); } },
      h('div', { class: 'ri' }, icon('box')), h('div', { class: 'm' }, h('div', { class: 't' }, r.doc), h('div', { class: 's' }, (r.party ? r.party + ' · ' : '') + r.n + ' photo · ' + fmtTime(r.at))),
      icon('chev', 'ico')));
  });
  b.appendChild(rl);
  if (isAdmin() && S.stats) b.appendChild(h('div', { class: 'card flat team' }, h('b', null, '👥 Team aaj: '), (S.stats.todayBoxes || 0) + ' box · ' + (S.stats.todayOrders || 0) + ' orders · ' + (S.stats.todayManifests || 0) + ' manifest'));
  renderHomeSync(); renderStorageBanner(); updateNet();
  requestAnimationFrame(function () { setRing(ring, Math.min(1, (st.todayBoxes || 0) / DAILY_GOAL)); });
}
function heroStat(id, v, l, ic) { return h('div', { class: 'hs' }, h('span', { class: 'hsi' }, icon(ic)), h('b', { id: id }, v || 0), h('small', null, l)); }
function actTile(cls, ic, t, s, fn) {
  return h('button', { class: 'act ' + cls, onclick: fn }, h('div', { class: 'ai' }, icon(ic)), h('div', null, h('b', null, t), h('small', null, s)));
}
function progressRing(frac) {
  var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('class', 'ring');
  s.innerHTML = '<circle cx="50" cy="50" r="42" class="rb"/><circle cx="50" cy="50" r="42" class="rf" stroke-dasharray="264" stroke-dashoffset="264"/>';
  return s;
}
function setRing(svg, frac) { var c = svg.querySelector('.rf'); if (c) c.setAttribute('stroke-dashoffset', String(264 - 264 * Math.max(0.02, frac))); }
function recentDocs(n) {
  var seen = {}, out = [];
  S.hist.forEach(function (r) {
    if (r.kind !== 'doc' || !r.doc || !mineHist(r)) return;
    if (!seen[r.doc]) { seen[r.doc] = { doc: r.doc, party: r.party, n: 0, at: r.at }; out.push(seen[r.doc]); }
    seen[r.doc].n++;
    if (!seen[r.doc].party && r.party) seen[r.doc].party = r.party;
  });
  return out.slice(0, n);
}
function renderHomeSync() {
  var w = $('home-sync'); if (!w) return;
  clear(w);
  var act = S.jobs.filter(function (j) { return mineJob(j) && j.status !== 'draft' && j.status !== 'done'; });
  var drafts = S.jobs.filter(function (j) { return mineJob(j) && j.status === 'draft'; });
  if (drafts.length) {
    w.appendChild(h('button', { class: 'banner info pulse-in', style: { width: '100%', border: 0, textAlign: 'left' }, onclick: function () {
      var d = drafts[0]; if (d.group === 'single') go('preview', { id: d.id }); else if (d.group === 'manifest') go('manifest'); else { setDoc(d.doc); go('bulk'); }
    } }, icon('image', 'ico'), h('div', null, h('b', null, drafts.length + ' photo upload ke liye ruki hai'), h('div', null, 'Tap karke upload karo'))));
  }
  if (!act.length) return;
  var todayDone = S.jobs.filter(function (j) { return mineJob(j) && j.status === 'done' && j.doneAt && new Date(j.doneAt).toDateString() === new Date().toDateString(); }).length;
  var up = act.filter(function (j) { return j.status === 'uploading'; }).length;
  var pct = Math.round(todayDone / (todayDone + act.length) * 100);
  w.appendChild(h('button', { class: 'syncbar', onclick: function () { go('uploads'); } },
    up ? h('div', { class: 'spin', style: { color: 'var(--brand)' } }) : icon(online() ? 'clock' : 'wifioff', 'ico'),
    h('div', { class: 'm' }, act.length + ' photo upload ho rahi hain', h('small', null, online() ? (up ? 'App khula rakho…' : 'Thodi der me dobara try') : 'Internet aate hi upload hogi'),
      h('div', { class: 'pbar' }, h('i', { style: { width: pct + '%' } }))), icon('chev', 'ico')));
}
function renderStorageBanner() {
  var w = $('storage-banner'); if (!w) return;
  clear(w);
  var blocked = S.jobs.some(function (j) { return j.status === 'blocked'; });
  if (S.storageFull || blocked || (S.stats && S.stats.storageFull)) {
    w.appendChild(h('div', { class: 'banner err' }, icon('drive', 'ico'), h('div', null, h('b', null, 'Drive storage full!'),
      h('div', null, isAdmin() ? 'Admin > Storage me nayi storage add karo. Photos phone me safe hain.' : 'Admin ko batao. Photos phone me safe hain, storage aate hi upload ho jayengi.'))));
  }
}
function loadHomeStats() {
  if (!online()) return;
  api('getHomeStats').then(function (r) {
    if (!r.ok) return;
    S.stats = r;
    if (S.screen !== 'home') return;
    var m = r.me || {};
    countUp($('st-boxes'), m.todayBoxes); countUp($('st-orders'), m.todayOrders); countUp($('st-man'), m.todayManifests); countUp($('st-total'), m.total);
    var ring = document.querySelector('#home-body .ring'); if (ring) setRing(ring, Math.min(1, (m.todayBoxes || 0) / DAILY_GOAL));
    if (isAdmin() && !document.querySelector('#home-body .team')) renderHome();
    renderStorageBanner();
  });
}
function updateNet() {
  var p = $('net-pill'); if (!p) return;
  p.textContent = online() ? '● Online' : '● Offline';
  p.className = 'badge ' + (online() ? 'b-ok' : 'b-err');
}
