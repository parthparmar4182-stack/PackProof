/* =====================================================================
 *  DISPATCH CHECK  (role: dispatch / admin)
 *  DOCs that are packed but have no courier in PI yet (DISPATCH empty or
 *  "Not Found"). The dispatch person walks the floor, finds each box and
 *  marks ✓ Mila / ✗ Nahi mila. Every check is logged in the log book.
 * ===================================================================== */
S.disp = ls.get('pp5_disp', null); // {wait:{DOC:{pd,a,p,q,n,nf}}, sent:{DOC:[courier, date]}, checks:{DOC:{f,by,t,n}}, canCheck, at, syncedAt}
// Everyone (packers too) can see dispatch status; only Dispatch / Admin can mark Mila / Nahi mila.
function canDispCheck() { return myRole() === 'dispatch' || isAdmin(); }
// Status of one DOC for History / Home / Pack: {k:'sent', c, dd} | {k:'wait', age, chk, nf} | null (unknown)
function dispStatus(doc) {
  var d = S.disp; if (!d || !doc) return null;
  var s = d.sent && d.sent[doc]; if (s) return { k: 'sent', c: s[0], dd: s[1] };
  var w = d.wait && d.wait[doc]; if (w) return { k: 'wait', age: w.a || 0, chk: (d.checks || {})[doc] || null, nf: !!w.nf };
  return null;
}
function dispChip(doc) {
  var st = dispStatus(doc); if (!st) return null;
  if (st.k === 'sent') return h('span', { class: 'badge b-ok ds-chip' }, icon('truck'), ' Dispatch: ' + prettyCourier(st.c) + (st.dd ? ' · ' + st.dd : ''));
  return h('span', { class: 'badge ' + (st.age >= 2 ? 'b-err' : 'b-warn') + ' ds-chip' }, icon('truck'), ' Dispatch baaki' + (st.age ? ' · ' + st.age + ' din' : ''));
}
function dispStale(ms) { return !S.disp || Date.now() - (S.disp.syncedAt || 0) > (ms || 120000); }
SCR.dispatch = {
  build: function (el) {
    el.appendChild(topbar(canDispCheck() ? 'Dispatch check' : 'Dispatch status', 'Packed hai · dispatch baaki / ho gaya', function () { go('home', null, true); },
      h('button', { class: 'ib', 'aria-label': 'Scan', onclick: function () { packScan(onDispatchCode); } }, icon('qr'))));
    var q = h('input', { class: 'inp', id: 'ds-q', placeholder: 'DOC number / party', autocomplete: 'off', enterkeyhint: 'search' });
    q.addEventListener('input', drawDispatch);
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); onDispatchCode(q.value); } });
    el.appendChild(h('div', { class: 'v5p' },
      h('div', { id: 'ds-k' }),
      h('div', { class: 'srch' }, icon('search', 'ico'), q),
      h('div', { class: 'chips', id: 'ds-f' }),
      h('div', { id: 'ds-list' })));
  },
  show: function () {
    drawDispatch(); loadDispatch();
  }
};
var dispLoading = null;
function loadDispatch() {
  if (!online()) { if (S.screen === 'dispatch') toast('Offline — purani list dikha rahe hain', true); return Promise.resolve(); }
  if (dispLoading) return dispLoading;   // one request at a time (home / history / dispatch all ask)
  var r0 = $('ds-sync'); if (r0) r0.classList.add('spinning');
  return dispLoading = api('getDispatchList').then(function (r) {
    if (!r.ok) { if (S.screen === 'dispatch') toast(r.error, true); return; }
    S.disp = { wait: r.wait || {}, sent: r.sent || {}, checks: r.checks || {}, canCheck: !!r.canCheck, at: r.at, syncedAt: Date.now() };
    ls.set('pp5_disp', S.disp);
    if (S.screen === 'dispatch') drawDispatch();
    if (S.screen === 'home') renderHome();
    if (S.screen === 'history' && $('scr-history') && $('scr-history')._draw) $('scr-history')._draw();
  }, function () {}).then(function () { dispLoading = null; var r1 = $('ds-sync'); if (r1) r1.classList.remove('spinning'); });
}
function sentList() {
  var d = S.disp || {}, s = d.sent || {};
  return Object.keys(s).map(function (doc) { return { doc: doc, c: s[doc][0], dd: s[doc][1] }; })
    .sort(function (a, b) { return b.doc.localeCompare(a.doc, undefined, { numeric: true }); });
}
function dispList() {
  var d = S.disp || {}, wt = d.wait || {}, ck = d.checks || {};
  return Object.keys(wt).map(function (doc) {
    var w = wt[doc]; return { doc: doc, party: w.p, pd: w.pd, age: w.a || 0, qty: w.q, lines: w.n, nf: !!w.nf, chk: ck[doc] || null };
  }).sort(function (a, b) { return (b.age - a.age) || a.doc.localeCompare(b.doc, undefined, { numeric: true }); });
}
function drawDispatch() {
  var all = dispList(), k = clear($('ds-k')), fw = clear($('ds-f')), w = clear($('ds-list'));
  var found = all.filter(function (x) { return x.chk && x.chk.f; }).length, miss = all.filter(function (x) { return x.chk && !x.chk.f; }).length;
  k.appendChild(h('div', { class: 'ds-hero' },
    h('div', null, h('b', null, all.length), h('small', null, 'dispatch baaki')),
    h('div', { class: 'ok' }, h('b', null, found), h('small', null, 'mila ✓')),
    h('div', { class: 'err' }, h('b', null, miss), h('small', null, 'nahi mila')),
    h('button', { class: 'hx-sync', id: 'ds-sync', onclick: function () { loadDispatch(); } }, icon('refresh'), h('span', null, S.disp && S.disp.at ? S.disp.at : ''))));
  var f = S.dsFilter || 'todo';
  var sl = sentList();
  [['todo', 'Check baaki', all.filter(function (x) { return !x.chk; }).length], ['miss', 'Nahi mila', miss], ['old', '2+ din', all.filter(function (x) { return x.age >= 2; }).length], ['all', 'Sab baaki', all.length], ['sent', 'Dispatch ho gaya', sl.length]]
    .forEach(function (x) { fw.appendChild(h('button', { class: 'chip' + (f === x[0] ? ' on' : ''), onclick: function () { S.dsFilter = x[0]; drawDispatch(); } }, x[1] + ' ' + x[2])); });
  var q = String(($('ds-q') || {}).value || '').trim().toUpperCase();
  if (!S.disp) { w.appendChild(h('div', { class: 'pk-load' }, h('div', { class: 'spin' }), h('div', null, 'List aa rahi hai…'))); return; }
  if (f === 'sent') {
    var sl2 = sl.filter(function (x) { return !q || x.doc.indexOf(q) >= 0 || x.doc.replace(/\D/g, '').indexOf(q.replace(/\D/g, '') || '§') >= 0 || String(x.c).toUpperCase().indexOf(q) >= 0; });
    if (!sl2.length) { w.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '🚚'), 'Pichhle 30 din me koi dispatch nahi mila')); return; }
    var l2 = h('div', { class: 'stagger' });
    sl2.slice(0, 300).forEach(function (x) {
      l2.appendChild(h('div', { class: 'ds-row ok', 'data-doc': x.doc },
        h('div', { class: 'ds-m' }, h('div', { class: 'ds-t' }, h('b', null, x.doc), h('span', { class: 'badge b-ok' }, 'Dispatch ho gaya')),
          h('div', { class: 'ds-s' }, prettyCourier(x.c) + (x.dd ? ' · ' + x.dd : ''))),
        h('div', { class: 'ds-cm' }, courierMark(x.c))));
    });
    w.appendChild(l2); return;
  }
  var list = all.filter(function (x) {
    if (q) return x.doc.indexOf(q) >= 0 || String(x.party).toUpperCase().indexOf(q) >= 0 || x.doc.replace(/\D/g, '').indexOf(q.replace(/\D/g, '') || '§') >= 0;
    return f === 'all' ? true : f === 'todo' ? !x.chk : f === 'miss' ? x.chk && !x.chk.f : x.age >= 2;
  });
  if (!list.length) { w.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big float' }, all.length ? '🔍' : '🎉'), all.length ? 'Is filter me kuch nahi' : 'Sab dispatch ho gaya — kuch baaki nahi')); return; }
  var l = h('div', { class: 'stagger' });
  list.slice(0, 300).forEach(function (x) { l.appendChild(dispRow(x)); });
  w.appendChild(l);
}
function dispRow(x) {
  var st = x.chk ? (x.chk.f ? 'ok' : 'err') : '';
  return h('div', { class: 'ds-row ' + st, 'data-doc': x.doc },
    h('div', { class: 'ds-m' },
      h('div', { class: 'ds-t' }, h('b', null, x.doc), h('span', { class: 'badge ' + (x.age >= 2 ? 'b-err' : x.age === 1 ? 'b-warn' : 'b-ok') }, x.age === 0 ? 'Aaj packed' : x.age + ' din se')),
      h('div', { class: 'ds-p' }, x.party || '—'),
      h('div', { class: 'ds-s' }, 'Pack: ' + x.pd + ' · ' + x.lines + ' SKU · ' + fmtQty(x.qty) + ' pcs' + (x.nf ? ' · PI: Not Found' : '')),
      x.chk ? h('div', { class: 'ds-c' }, (x.chk.f ? '✓ Mila' : '✗ Nahi mila') + ' · ' + x.chk.by + ' ' + x.chk.t + (x.chk.n ? ' · ' + x.chk.n : '')) : null),
    !canDispCheck() ? null : h('div', { class: 'ds-b' },
      h('button', { class: 'ds-yes' + (x.chk && x.chk.f ? ' on' : ''), 'aria-label': 'Mila', onclick: function () { dispMark(x.doc, true); } }, icon('check')),
      h('button', { class: 'ds-no' + (x.chk && !x.chk.f ? ' on' : ''), 'aria-label': 'Nahi mila', onclick: function () { dispMissSheet(x.doc); } }, icon('x'))));
}
function dispMissSheet(doc) {
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, doc + ' nahi mila?'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Kuch likhna ho to likho (optional).'));
    var n = h('input', { class: 'inp', placeholder: 'jaise: floor pe nahi hai, galti se dispatch?', maxlength: '120' });
    sh.appendChild(n);
    ['Floor pe nahi hai', 'Shayad dispatch ho gaya', 'Box adhura hai'].forEach(function (t) { sh.appendChild(h('button', { class: 'chip', onclick: function () { n.value = t; } }, t)); });
    sh.appendChild(h('button', { class: 'btn btn-d', onclick: function () { closeSheet(); dispMark(doc, false, n.value); } }, icon('x'), 'Nahi mila — save karo'));
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Cancel'));
  });
}
function dispMark(doc, found, note) {
  var u = me() || {}, now = new Date();
  if (!S.disp || !canDispCheck()) return;
  S.disp.checks = S.disp.checks || {};
  S.disp.checks[doc] = { f: found ? 1 : 0, by: u.name, t: pad2(now.getHours()) + ':' + pad2(now.getMinutes()), n: note || '' };
  ls.set('pp5_disp', S.disp); vib(found ? 15 : [40, 30, 40]); beep(found ? 'ok' : 'err');
  drawDispatch();
  api('dispatchCheck', doc, !!found, note || '').then(function (r) {
    if (!r.ok) { toast(r.error, true); return; }
    S.disp.checks[doc] = r.check; ls.set('pp5_disp', S.disp);
  });
}
function onDispatchCode(code) {
  var doc = canonDoc(/^\d+$/.test(String(code).trim()) ? S.settings.docPrefix + String(code).trim() : code);
  if (!doc) return;
  var q = $('ds-q'); if (q) q.value = '';
  var st = dispStatus(doc);
  if (st && st.k === 'sent') { packErr(doc + ' dispatch ho chuka hai', prettyCourier(st.c) + (st.dd ? ' · ' + st.dd : '')); return; }
  if (!st) { packErr(doc + ' list me nahi hai', 'Ye DOC ya to abhi pack nahi hua, ya 30 din se purana hai.'); return; }
  S.dsFilter = 'all'; drawDispatch();
  var el = document.querySelector('.ds-row[data-doc="' + doc + '"]');
  if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  beep('ok'); vib(20);
}
// Home for the dispatch role: only what they need.
function renderDispatchHome(b, u) {
  var all = dispList(), todo = all.filter(function (x) { return !x.chk; }).length;
  b.appendChild(h('div', { class: 'hx' },
    h('div', { class: 'hx-bg' }, h('i', { class: 'b1' }), h('i', { class: 'b2' }), h('i', { class: 'b3' })),
    h('div', { class: 'hm-hello' },
      h('button', { class: 'av-ring', onclick: function () { go('profile'); } }, avatar(u, 44)),
      h('div', { class: 'tx' }, h('div', { class: 'g' }, greet() + ' 👋'), h('div', { class: 'n' }, u.name))),
    h('div', { class: 'hx-main' },
      h('div', { class: 'hx-num' }, h('small', null, 'Dispatch baaki'), h('b', null, all.length), h('span', null, todo + ' DOC abhi check karne hain')))));
  b.appendChild(h('button', { class: 'btn btn-p glow', onclick: function () { go('dispatch'); } }, icon('truck'), 'Dispatch check shuru karo'));
  b.appendChild(trainingCard(true));
  b.appendChild(h('div', { class: 'hm-acts stagger' },
    hmAct('box', 'Box size', 'Dimension / weight', 'c3', function () { go('boxsize'); }),
    hmAct('qr', 'DOC scan', 'Floor par check', 'c1', function () { go('dispatch'); setTimeout(function () { packScan(onDispatchCode); }, 350); })));
  if (dispStale(60000)) loadDispatch();
}
