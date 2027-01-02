/* =====================================================================
 *  HOME  (only the logged-in person's numbers)
 * ===================================================================== */
SCR.home = {
  build: function (el) {
    el.appendChild(h('div', { class: 'top clean' },
      h('div', { style: { flex: 1, display: 'flex', alignItems: 'center', gap: '10px' } }, markSVG('mini-mark sm'),
        h('div', null, h('div', { class: 'brand-t' }, 'PACKPROOF'), h('div', { class: 'brand-s' }, 'Dermatouch'))),
      h('span', { class: 'badge b-ok', id: 'net-pill' }, '● Online'),
      msgBtn(),
      bellBtn(),
      h('button', { class: 'ib', id: 'theme-btn', onclick: function () { toggleTheme(); this.replaceChild(icon(document.body.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'), this.firstChild); } }, icon(document.body.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'))));
    el.appendChild(h('div', { id: 'home-body' }));
  },
  show: function () {
    renderHome(); loadHomeStats(); updateBell(); updateMsgBadge();
    syncMessages(); msgLoop();
    syncPackIndex(false).then(function () { if (S.screen === 'home') drawHomeOverview(); checkNoPhoto(); });
  },
  onJobs: function () { renderHomeSync(); }
};
var DAILY_GOAL = 40;
/* Home = the packing overview: what is pending, what got packed today.
 * Everything comes from the pending index on the phone, so it opens
 * instantly and keeps working offline. */
function renderHome() {
  var u = me(); if (!u) return;
  var b = clear($('home-body'));
  applyRoleUI();
  if (u.role === 'dispatch') { renderDispatchHome(b, u); return; }
  if (u.role === 'auditor') { renderAuditorHome(b, u); return; }
  // ---- Hero: live packing overview from the order sheet ----
  var ring = progressRing();
  b.appendChild(h('div', { class: 'hx' },
    h('div', { class: 'hx-bg' }, h('i', { class: 'b1' }), h('i', { class: 'b2' }), h('i', { class: 'b3' })),
    h('div', { class: 'hm-hello' },
      h('button', { class: 'av-ring', onclick: function () { go('profile'); } }, avatar(u, 44)),
      h('div', { class: 'tx' }, h('div', { class: 'g' }, greet() + ' 👋'), h('div', { class: 'n' }, u.name)),
      isAdmin() ? h('button', { class: 'ib glassbtn', 'aria-label': 'Admin', onclick: function () { go('admin'); } }, icon('settings')) : null),
    h('div', { class: 'hx-main' },
      h('div', { class: 'hx-ring' }, ring, h('div', { class: 'hx-pct' }, h('b', { id: 'hx-pct' }, '0'), h('small', null, '% aaj'))),
      h('div', { class: 'hx-num' }, h('small', null, 'Pending Qty'), h('b', { id: 'hx-pq' }, '0'), h('span', { id: 'hx-pd' }, 'Sheet load ho rahi hai…'),
        h('button', { class: 'hx-sync', id: 'hm-sync', onclick: function () { this.classList.add('spinning'); syncPackIndex(false, true).then(drawHomeOverview); } },
          icon('refresh'), h('span', { id: 'hm-at' }, '')))),
    h('div', { class: 'hx-pills', id: 'hm-kpis' })));
  b._ring = ring;
  // ---- DOC entry: type or scan -> straight into the pack screen ----
  var q = h('input', { class: 'inp', inputmode: 'numeric', placeholder: 'DOC number', autocomplete: 'off', enterkeyhint: 'go', style: { marginBottom: 0 } });
  var qgo = function () {
    var v = q.value.trim(); if (!v) { toast('DOC number daalo', true); q.focus(); return; }
    go('pack', { doc: canonDoc(/^\d+$/.test(v) ? S.settings.docPrefix + v : v) });
  };
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); qgo(); } });
  b.appendChild(h('div', { class: 'hm-go pop' },
    h('div', { class: 'quick' }, h('span', { class: 'pfx' }, S.settings.docPrefix), q, h('button', { class: 'qbtn', 'aria-label': 'Kholo', onclick: qgo }, icon('chev'))),
    h('button', { class: 'hm-scan', onclick: function () { go('pack'); setTimeout(packScan, 350); } }, icon('qr'), h('span', null, 'Scan'))));
  b.appendChild(trainingCard(true));
  b.appendChild(h('div', { id: 'storage-banner' }));
  b.appendChild(h('div', { id: 'home-sync' }));
  b.appendChild(h('div', { id: 'hm-np' }));
  b.appendChild(h('div', { id: 'hm-disp' }));
  b.appendChild(h('div', { id: 'hm-age' }));
  var srch = h('input', { class: 'inp hm-search', placeholder: 'Party / DOC dhoondho', autocomplete: 'off' });
  srch.addEventListener('input', function () { drawPendList(srch.value); });
  b.appendChild(h('div', { class: 'sec' }, h('span', null, 'Pending DOC'), h('span', { class: 'sec-n', id: 'hm-pn' }, '')));
  b.appendChild(h('div', { class: 'srch' }, icon('search', 'ico'), srch));
  b.appendChild(h('div', { id: 'hm-pend', class: 'stagger' }));
  b.appendChild(h('div', { class: 'sec' }, 'Aur kaam'));
  b.appendChild(h('div', { class: 'hm-acts stagger' },
    hmAct('truck', 'Courier Manifest', 'Pickup proof', 'c1', function () { go('manifest'); }),
    hmAct('refresh', 'Reship', 'Dobara bhejo', 'c2', function () { go('reship'); }),
    hmAct('chart', 'Overview', 'Pending / complete', 'c3', function () { go('overview'); }),
    hmAct('cloud', 'Uploads', 'Photo status', 'c4', function () { go('uploads'); }),
    hmAct('box', 'Box size', 'Case / dimension', 'c5', function () { go('boxsize'); }),
    isAdmin() ? hmAct('truck', 'Dispatch check', 'Packed, gaya nahi', 'c6', function () { go('dispatch'); }) : hmAct('plus', 'Naya product', 'SKU + EAN + photo', 'c6', function () { newSkuSheet(); }),
    isAdmin() ? hmAct('plus', 'Naya SKU / Products', 'Photo · naam · case qty', 'c1', function () { go('products'); }) : null,
    isAdmin() ? hmAct('users', 'Packers', 'Add / hatao', 'c2', function () { go('users'); }) : null));
  drawHomeOverview();
  renderHomeSync(); renderStorageBanner(); updateNet();
}
function hmAct(ic, t, sub, cls, fn) {
  return h('button', { class: 'hm-act ' + cls, onclick: fn }, h('span', { class: 'ai' }, icon(ic)), h('b', null, t), h('small', null, sub));
}
function homeKpi(cls, ic, val, label, sub) {
  var v = h('b', null, '0');
  var el = h('div', { class: 'hk ' + cls }, h('div', { class: 'hk-i' }, icon(ic)), h('div', { class: 'hk-t' }, v, h('div', { class: 'hk-l' }, label)), sub ? h('small', null, sub) : null);
  requestAnimationFrame(function () { countUp(v, Math.round(val)); });
  return el;
}
function drawHomeOverview() {
  var k = $('hm-kpis'); if (!k) return;
  var s = packStats(), list = pendingList();
  clear(k);
  var pq = $('hx-pq'), pd = $('hx-pd'), pc = $('hx-pct'), body = $('home-body');
  if (!S.pidx) {
    [0, 1, 2].forEach(function () { k.appendChild(h('div', { class: 'hk sk' })); });
  } else {
    k.appendChild(homeKpi('warm', 'boxes', s.pendingDocs, 'DOC baaki'));
    k.appendChild(homeKpi('ok', 'check', s.packedTodayDocs, 'Aaj packed'));
    k.appendChild(homeKpi('brand', 'box', s.packedTodayQty, 'Aaj pcs'));
    if (pq) countUp(pq, Math.round(s.pendingQty));
    if (pd) pd.textContent = s.pendingDocs + ' DOC · ' + (s.pendingLines || list.reduce(function (a, o) { return a + o.lines; }, 0)) + ' SKU line pack hona baaki';
    var tot = s.packedTodayQty + s.pendingQty, frac = tot ? s.packedTodayQty / tot : 0;
    if (pc) countUp(pc, Math.round(frac * 100));
    if (body && body._ring) requestAnimationFrame(function () { setRing(body._ring, frac); });
  }
  // Packed DOCs with no photo (everyone sees it)
  var npw = $('hm-np'); if (npw) { clear(npw); var npc = noPhotoCard(); if (npc) npw.appendChild(npc); }
  // Courier-wise dispatch today (PI sheet: DISPATCH + DAY DISPATCH)
  var dw = $('hm-disp');
  if (dw) {
    clear(dw);
    var dt = (S.pidx && S.pidx.stats && S.pidx.stats.dispatchToday) || {}, ks = Object.keys(dt).sort(function (a, b2) { return dt[b2] - dt[a]; });
    var totD = ks.reduce(function (a, c) { return a + dt[c]; }, 0);
    // Always visible for every packer: today's dispatch + packed-but-not-dispatched count.
    dw.appendChild(h('div', { class: 'sec' }, h('span', null, 'Aaj ka dispatch'), h('span', { class: 'sec-n' }, totD + ' DOC')));
    if (ks.length) {
      dw.appendChild(h('div', { class: 'disp stagger' }, ks.map(function (c) {
        return h('div', { class: 'dc' }, courierMark(c), h('b', null, dt[c]), h('small', null, prettyCourier(c)));
      })));
    } else if (S.pidx) {
      dw.appendChild(h('div', { class: 'ds-none' }, icon('truck'), h('span', null, 'Aaj abhi tak koi dispatch nahi hua')));
    }
    var nWait = S.disp ? dispList().length : ((S.pidx && S.pidx.stats && S.pidx.stats.waitDispatch) || 0);
    var nSent = S.disp ? sentList().length : 0;
    dw.appendChild(h('button', { class: 'list-row ds-home', onclick: function () { go('dispatch'); } },
      h('div', { class: 'ri' }, icon('truck')),
      h('div', { class: 'm' }, h('div', { class: 't' }, 'Dispatch status'),
        h('div', { class: 's' }, nWait + ' baaki' + (S.disp ? ' · ' + nSent + ' ho gaye (30 din)' : ''))),
      icon('chev')));
    if (online() && S.sess && dispStale()) loadDispatch();
  }
  var ag = clear($('hm-age'));
  if (list.length) {
    var a0 = 0, a1 = 0, a2 = 0;
    list.forEach(function (o) { if (o.age <= 0) a0++; else if (o.age === 1) a1++; else a2++; });
    var tot2 = list.length;
    ag.appendChild(h('div', { class: 'hm-agecard' },
      h('div', { class: 'hm-agebar' },
        h('i', { class: 'a0', style: { flexGrow: a0 } }), h('i', { class: 'a1', style: { flexGrow: a1 } }), h('i', { class: 'a2', style: { flexGrow: a2 } })),
      h('div', { class: 'hm-agel' }, h('span', { class: 'a0' }, 'Aaj ' + a0), h('span', { class: 'a1' }, 'Kal ' + a1), h('span', { class: 'a2' }, '2+ din ' + a2), h('span', { class: 'mut' }, tot2 + ' DOC'))));
  }
  var pn = $('hm-pn'); if (pn) pn.textContent = list.length ? list.length + '' : '';
  var at = $('hm-at'); if (at) { var sa = S.pidx && S.pidx.syncedAt ? new Date(S.pidx.syncedAt) : null; at.textContent = sa ? 'Sync ' + pad2(sa.getHours()) + ':' + pad2(sa.getMinutes()) + ':' + pad2(sa.getSeconds()) : ''; }
  var sb = $('hm-sync'); if (sb) sb.classList.remove('spinning');
  var srch = document.querySelector('#home-body .hm-search');
  drawPendList(srch ? srch.value : '');
}
function drawPendList(filter) {
  var w = $('hm-pend'); if (!w) return;
  clear(w);
  var f = String(filter || '').trim().toLowerCase();
  var list = pendingList().filter(function (o) { return !f || o.doc.toLowerCase().indexOf(f) >= 0 || (o.party || '').toLowerCase().indexOf(f) >= 0; });
  if (!S.pidx) { w.appendChild(h('div', { class: 'empty' }, h('div', { class: 'spin' }), online() ? 'Order sheet load ho rahi hai…' : 'Internet aate hi list aayegi')); return; }
  if (!list.length) { w.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big float' }, f ? '🔍' : '🎉'), f ? 'Kuch nahi mila' : 'Sab pack ho gaya! Koi DOC pending nahi.')); return; }
  list.slice(0, 40).forEach(function (o) { w.appendChild(pendRow(o)); });
  if (list.length > 40) w.appendChild(h('div', { class: 'hint center' }, '+ ' + (list.length - 40) + ' aur — search karo'));
}
function pendRow(o) {
  var cur = pk() && pk().doc === o.doc;
  return h('button', { class: 'pend-row' + (o.age >= 2 ? ' old' : o.age === 1 ? ' mid' : '') + (cur ? ' cur' : ''), onclick: function () { go('pack', { doc: o.doc }); } },
    h('div', { class: 'pr-age' }, h('b', null, o.age <= 0 ? 'Aaj' : o.age), o.age > 0 ? h('small', null, 'din') : null),
    h('div', { class: 'm' }, h('div', { class: 't' }, o.party || o.doc), h('div', { class: 's' }, o.doc + ' · ' + o.lines + ' SKU' + (cur ? ' · chalu hai' : ''))),
    h('div', { class: 'pr-q' }, h('b', null, fmtQty(o.qty)), h('small', null, 'pcs')), icon('chev', 'ico'));
}
function heroStat(id, v, l, ic) { return h('div', { class: 'hs' }, h('span', { class: 'hsi' }, icon(ic)), h('b', { id: id }, v || 0), h('small', null, l)); }
function actTile(cls, ic, t, s, fn) {
  return h('button', { class: 'act ' + cls, onclick: fn }, h('div', { class: 'ai' }, icon(ic)), h('div', null, h('b', null, t), h('small', null, s)));
}
function progressRing() {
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
    renderStorageBanner();
  });
}
function updateNet() {
  var p = $('net-pill'); if (!p) return;
  p.textContent = online() ? '● Online' : '● Offline';
  p.className = 'badge ' + (online() ? 'b-ok' : 'b-err');
}
