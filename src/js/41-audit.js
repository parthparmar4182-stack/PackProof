/* =====================================================================
 *  v6 — INVENTORY AUDIT (Auditor / Admin, from the phone)
 *  audit    : start FG / MM / PM, open audits, past reports
 *  audcount : shelf-wise blind count (no Expected shown), saved on the
 *             phone at once and on the server every 20 rows / 30 s
 *  audrep   : difference report (SKU = pakka, batch = andaza), packed list,
 *             Excel download, admin closes
 *  Nothing here loads until the screen is opened (app stays light).
 * ===================================================================== */
function canAudit() { var r = myRole(); return r === 'admin' || r === 'auditor'; }
var AUD = { a: null, q: '', shelf: '', timer: null, saving: null, dirtyN: 0 };
var AUD_TAB_LABEL = { FG: 'Finished goods', MM: 'Marketing material', PM: 'Packing material' };
function audTime(ms) { if (!ms) return '—'; var d = new Date(ms); return pad2(d.getDate()) + '-' + pad2(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
function audAgoH(ms) { return ms ? Math.round((Date.now() - ms) / 36e5) : 0; }
// Phone draft: {counts:{k:[q, at]}, extra:[{k,sh,s,b,q,at}], dirty:{k:1}, xdirty:{k:1}}
function audDraftKey(id) { return 'pp6_aud_' + id; }
function audDraft() { var a = AUD.a; if (!a) return null; return a._d || (a._d = ls.get(audDraftKey(a.id), null) || { counts: {}, extra: [], dirty: {}, xdirty: {} }); }
function audDraftSave() { if (AUD.a && AUD.a._d) ls.set(audDraftKey(AUD.a.id), AUD.a._d); }
// Count of a row: the phone's own (unsaved) value first, then the server's.
function audCount(k) {
  var d = audDraft();
  if (d && d.dirty[k]) return d.counts[k] ? d.counts[k][0] : null;
  var c = AUD.a.counts[k]; return c ? c.q : null;
}
function audExtras() {
  var d = audDraft(), m = {};
  (AUD.a.extra || []).forEach(function (x) { m[x.k] = x; });
  (d.extra || []).forEach(function (x) { if (x.q === null) delete m[x.k]; else m[x.k] = x; });
  return Object.keys(m).map(function (k) { return m[k]; });
}

SCR.audit = {
  build: function (el) { el.appendChild(topbar('Inventory audit', 'Shelf ke hisaab se ginti', function () { go(isAdmin() ? 'admin' : 'home', null, true); })); el.appendChild(h('div', { id: 'au-body', class: 'v5p' })); },
  show: function () {
    if (!canAudit()) { go('home'); return; }
    var b = clear($('au-body'));
    b.appendChild(h('div', { class: 'sk', style: { height: '200px' } }));
    api('auditHome').then(function (r) {
      clear(b);
      if (!r.ok) { b.appendChild(h('div', { class: 'banner err' }, r.error)); return; }
      var open = {}; r.list.forEach(function (x) { if (x.st === 'open') open[x.tab] = x; });
      b.appendChild(h('div', { class: 'sec' }, 'Naya audit / jaari rakho'));
      var m = h('div', { class: 'menu' });
      r.tabs.forEach(function (tab) {
        var o = open[tab];
        m.appendChild(h('button', { onclick: function () { audStart(tab); } },
          h('div', { class: 'mi', style: { background: (o ? '#D97706' : '#1FA38A') + '22', color: o ? '#D97706' : '#1FA38A' } }, icon(o ? 'clock' : 'listcheck')),
          h('div', { class: 'mt' }, h('b', null, tab + ' · ' + AUD_TAB_LABEL[tab]),
            h('small', null, o ? 'Chal raha hai · ' + o.done + ' / ' + o.n + ' gini · ' + o.by + ' ne shuru kiya' : 'Naya audit shuru karo')),
          icon('chev', 'chev')));
      });
      b.appendChild(m);
      var past = r.list.filter(function (x) { return x.st !== 'open'; });
      b.appendChild(h('div', { class: 'sec' }, 'Pichhle audit'));
      if (!past.length) b.appendChild(h('div', { class: 'empty' }, 'Abhi koi audit nahi hua'));
      past.forEach(function (x) {
        var s = x.sum || {};
        b.appendChild(h('button', { class: 'list-row', onclick: function () { go('audrep', { id: x.id }); } },
          h('div', { class: 'ri' }, icon(x.st === 'closed' ? 'check' : 'chart')),
          h('div', { class: 'm' }, h('div', { class: 't' }, x.tab + ' · ' + audTime(x.at)),
            h('div', { class: 's' }, (x.st === 'closed' ? 'Band · ' : 'Admin dekhega · ') + (s.skuShort || 0) + ' SKU kam · ' + (s.skuOver || 0) + ' zyada · ' + (s.skuMatch || 0) + ' barabar')),
          icon('chev')));
      });
      if (r.book) b.appendChild(h('button', { class: 'btn btn-soft btn-sm', style: { marginTop: '12px' }, onclick: function () { openUrl(r.book); } }, icon('sheet'), 'PackProof Audit sheet kholo'));
    });
  }
};
function audStart(tab) {
  busy('Inventory sheet padh rahe hain…');
  api('auditStart', tab).then(function (r) {
    unbusy();
    if (!r.ok) { toast(r.error, true); return; }
    if (r.joined) toast('Chal rahe audit me jud gaye');
    AUD.a = r.audit; AUD.q = ''; AUD.shelf = '';
    go('audcount');
  });
}

SCR.audcount = {
  build: function (el) {
    el.appendChild(topbar('Ginti', null, function () { audFlush(); go('audit', null, true); },
      h('button', { class: 'ib', 'aria-label': 'Scan', onclick: function () { packScan(audOnScan); } }, icon('qr'))));
    var q = h('input', { class: 'inp', id: 'ac-q', placeholder: 'SKU / naam / shelf dhundho', autocomplete: 'off', enterkeyhint: 'search' });
    q.addEventListener('input', function () { AUD.q = q.value; audDraw(); });
    el.appendChild(h('div', { class: 'v5p' }, h('div', { id: 'ac-head' }), q, h('div', { id: 'ac-shelves', class: 'chips' }), h('div', { id: 'ac-list' }), h('div', { id: 'ac-foot' })));
  },
  show: function () {
    if (!canAudit() || !AUD.a) { go('audit'); return; }
    $('ac-q').value = AUD.q || '';
    audDraw();
    // Fresh counts from the server (another auditor may be counting too).
    api('auditGet', AUD.a.id).then(function (r) {
      if (!r.ok || S.screen !== 'audcount' || !AUD.a || r.audit.id !== AUD.a.id) return;
      var d = AUD.a._d; AUD.a = r.audit; AUD.a._d = d;
      if (r.audit.st !== 'open') { toast('Ye audit submit ho chuka hai'); go('audrep', { id: r.audit.id }); return; }
      audDraw();
    });
    clearInterval(AUD.timer);
    AUD.timer = setInterval(function () { if (S.screen !== 'audcount') { clearInterval(AUD.timer); return; } audFlush(); }, 30000);
  }
};
document.addEventListener('visibilitychange', function () { if (document.hidden && AUD.a) audFlush(); });

function audShelves() {
  var m = {}, order = [];
  AUD.a.rows.forEach(function (r) { var s = r.sh || '—'; if (!m[s]) { m[s] = { n: 0, done: 0 }; order.push(s); } m[s].n++; if (audCount(r.k) != null) m[s].done++; });
  return { m: m, order: order };
}
function audDraw() {
  var a = AUD.a; if (!a) return;
  var total = a.rows.length, done = 0;
  a.rows.forEach(function (r) { if (audCount(r.k) != null) done++; });
  var d = audDraft(), unsaved = Object.keys(d.dirty).length + Object.keys(d.xdirty).length;
  var old = audAgoH(a.sheetAt) - audAgoH(a.at);
  var hd = clear($('ac-head'));
  hd.appendChild(h('div', { class: 'card au-hd' },
    h('div', { class: 'au-t' }, h('b', null, a.tab + ' audit'), h('span', { class: 'badge b-brand' }, done + ' / ' + total + ' gini')),
    h('div', { class: 'au-bar' }, h('i', { style: { width: (total ? Math.round(done * 100 / total) : 0) + '%' } })),
    h('small', null, 'Sheet update: ' + audTime(a.sheetAt) + ' · shuru: ' + audTime(a.at) + ' (' + a.by + ')' + (unsaved ? ' · ' + unsaved + ' save baaki' : ' · sab save'))));
  if (audAgoH(a.at) - audAgoH(a.sheetAt) < -24 || old < -24) hd.appendChild(h('div', { class: 'banner warn' }, 'Inventory sheet ' + Math.abs(old) + ' ghante purani thi jab audit shuru hua. Farak zyada aa sakta hai.'));
  if (a.bad && a.bad.length) hd.appendChild(h('div', { class: 'banner warn' }, a.bad.length + ' row me Qty samajh nahi aayi (0 maana): ' + a.bad.slice(0, 3).map(function (x) { return x.sku + ' (row ' + x.row + ')'; }).join(', ')));
  // Shelf chips
  var sv = audShelves(), ch = clear($('ac-shelves'));
  ch.appendChild(h('button', { class: 'chip' + (!AUD.shelf ? ' on' : ''), onclick: function () { AUD.shelf = ''; audDraw(); } }, 'Sab'));
  sv.order.forEach(function (s) {
    var x = sv.m[s];
    ch.appendChild(h('button', { class: 'chip' + (AUD.shelf === s ? ' on' : '') + (x.done === x.n ? ' ok' : ''), onclick: function () { AUD.shelf = AUD.shelf === s ? '' : s; audDraw(); } }, s + ' ' + x.done + '/' + x.n));
  });
  // Rows
  var q = String(AUD.q || '').trim().toUpperCase(), L = clear($('ac-list')), last = '', shown = 0;
  a.rows.forEach(function (r) {
    if (AUD.shelf && r.sh !== AUD.shelf) return;
    if (q && (r.s + ' ' + r.n + ' ' + r.sh + ' ' + r.b + ' ' + r.vb).toUpperCase().indexOf(q) < 0) return;
    if (r.sh !== last) { last = r.sh; L.appendChild(h('div', { class: 'sec au-sh' }, '📍 ' + (r.sh || 'Shelf nahi likha'))); }
    L.appendChild(audRow(r)); shown++;
  });
  audExtras().forEach(function (x) {
    if (AUD.shelf && x.sh !== AUD.shelf) return;
    if (q && (x.s + ' ' + x.sh + ' ' + x.b).toUpperCase().indexOf(q) < 0) return;
    L.appendChild(audExtraRow(x)); shown++;
  });
  if (!shown) L.appendChild(h('div', { class: 'empty' }, 'Kuch nahi mila'));
  var f = clear($('ac-foot'));
  f.appendChild(h('button', { class: 'btn btn-soft', onclick: function () { audExtraSheet(); } }, icon('plus'), 'List se bahar ka maal jodo'));
  f.appendChild(h('button', { class: 'btn btn-p glow', onclick: audSubmit }, icon('check'), 'Submit karo'));
  if (isAdmin()) f.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: audCancel }, 'Ye audit galti se shuru hua — hatao'));
}
function audRow(r) {
  var v = audCount(r.k), img = prodImgSrc(r.s) || r.im || '';
  var inp = h('input', { class: 'inp au-q', type: 'number', inputmode: 'decimal', min: '0', placeholder: 'Gino', value: v == null ? '' : String(v), 'aria-label': 'Qty ' + r.s + ' ' + r.b });
  var row = h('div', { class: 'au-row' + (v != null ? ' done' : ''), 'data-k': r.k },
    img ? h('img', { class: 'au-img', src: img, alt: '', loading: 'lazy', onclick: function () { lightbox(img); } }) : h('div', { class: 'au-img ph' }, icon('box')),
    h('div', { class: 'm' }, h('b', null, r.s), h('small', null, r.n || ''), h('small', { class: 'au-meta' }, 'Batch ' + (r.b || '—') + (r.vb ? ' · VB ' + r.vb : '') + (r.e ? ' · Exp ' + r.e : ''))),
    inp);
  inp.addEventListener('change', function () { audSet(r.k, inp.value); row.classList.toggle('done', inp.value !== ''); });
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var n = row.nextElementSibling; while (n && !n.querySelector('.au-q')) n = n.nextElementSibling; if (n) n.querySelector('.au-q').focus(); else inp.blur(); } });
  return row;
}
function audExtraRow(x) {
  return h('div', { class: 'au-row done extra' },
    h('div', { class: 'au-img ph' }, icon('plus')),
    h('div', { class: 'm' }, h('b', null, x.s), h('small', null, 'List se bahar · ' + (x.sh || '—')), h('small', { class: 'au-meta' }, 'Batch ' + (x.b || '—'))),
    h('div', { class: 'au-xq' }, h('b', null, String(x.q)), h('button', { class: 'ib', 'aria-label': 'Hatao', onclick: function () { audSetExtra({ k: x.k, q: null }); audDraw(); } }, icon('trash'))));
}
function audSet(k, val) {
  var d = audDraft(), s = String(val == null ? '' : val).trim();
  if (s === '') d.counts[k] = null;
  else { var q = parseFloat(s); if (!isFinite(q) || q < 0) { toast('Qty sahi likho', true); return; } d.counts[k] = [Math.round(q * 100) / 100, Date.now()]; }
  d.dirty[k] = 1; audDraftSave(); AUD.dirtyN++;
  if (AUD.dirtyN >= 20) audFlush();
  audHeadOnly();
}
function audSetExtra(x) {
  var d = audDraft();
  d.extra = (d.extra || []).filter(function (y) { return y.k !== x.k; });
  d.extra.push(x); d.xdirty[x.k] = 1; audDraftSave(); AUD.dirtyN++;
}
function audHeadOnly() {
  // Cheap update of the progress numbers (the list is not redrawn under the auditor's fingers).
  var a = AUD.a, total = a.rows.length, done = 0; a.rows.forEach(function (r) { if (audCount(r.k) != null) done++; });
  var b = document.querySelector('#ac-head .au-t .badge'); if (b) b.textContent = done + ' / ' + total + ' gini';
  var bar = document.querySelector('#ac-head .au-bar i'); if (bar) bar.style.width = (total ? Math.round(done * 100 / total) : 0) + '%';
}
// Send unsaved counts. Keeps them on the phone until the server says ok.
function audFlush() {
  var a = AUD.a; if (!a) return Promise.resolve(true);
  if (AUD.saving) return AUD.saving;
  var d = audDraft(), keys = Object.keys(d.dirty), xk = Object.keys(d.xdirty);
  if (!keys.length && !xk.length) return Promise.resolve(true);
  if (!online()) return Promise.resolve(false);
  var counts = {}; keys.forEach(function (k) { counts[k] = d.counts[k] ? d.counts[k] : [null, Date.now()]; });
  var extra = (d.extra || []).filter(function (x) { return d.xdirty[x.k]; });
  AUD.dirtyN = 0;
  AUD.saving = api('auditSave', a.id, counts, extra).then(function (r) {
    AUD.saving = null;
    if (!r.ok) { if (r.code === 'NOT_OPEN') { toast(r.error, true); } else if (!r.net) toast('Save nahi hua: ' + r.error, true); return false; }
    // Saved: move them into the server copy, forget the phone marks (unless changed again meanwhile).
    keys.forEach(function (k) {
      if (JSON.stringify(d.counts[k]) !== JSON.stringify(counts[k]) && d.counts[k] !== null) return;
      if (counts[k][0] === null) delete a.counts[k]; else a.counts[k] = { q: counts[k][0], at: counts[k][1], by: me().name };
      delete d.dirty[k]; delete d.counts[k];
    });
    extra.forEach(function (x) {
      a.extra = (a.extra || []).filter(function (y) { return y.k !== x.k; });
      if (x.q !== null) a.extra.push(x);
      delete d.xdirty[x.k]; d.extra = d.extra.filter(function (y) { return y.k !== x.k; });
    });
    audDraftSave();
    if (S.screen === 'audcount') { var sm = document.querySelector('#ac-head small'); if (sm) sm.textContent = sm.textContent.replace(/ · \d+ save baaki| · sab save/, ' · sab save'); }
    return true;
  });
  return AUD.saving;
}
function audOnScan(code) {
  var c = String(code || '').trim(), sku = eanMap()[c.replace(/\D/g, '')] || c.toUpperCase();
  var rows = AUD.a.rows.filter(function (r) { return skuKey(r.s) === skuKey(sku); });
  if (!rows.length) { packErr(sku + ' is audit ki list me nahi hai', 'Shelf par mila hai to "List se bahar ka maal jodo" dabao.'); return; }
  var p = product(rows[0].s);
  AUD.q = rows[0].s; AUD.shelf = ''; $('ac-q').value = AUD.q; audDraw();
  toast('✓ ' + rows[0].s + (p && p.name ? ' · ' + p.name : '') + ' · ' + rows.length + ' row');
  var first = document.querySelector('#ac-list .au-q'); if (first) setTimeout(function () { first.focus(); }, 200);
  beep('ok'); vib(20);
}
function skuKey(s) { return String(s || '').toUpperCase().replace(/\s+/g, ''); }
function audExtraSheet() {
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'List se bahar ka maal'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Shelf par mila par list me nahi hai (ya doosri shelf / batch par mila).'));
    var shf = h('input', { class: 'inp', placeholder: 'Shelf (jaise OD_05)', value: AUD.shelf || '' });
    var sk = h('input', { class: 'inp', placeholder: 'SKU', autocapitalize: 'characters' });
    var bt = h('input', { class: 'inp', placeholder: 'Batch (pata ho to)' });
    var qt = h('input', { class: 'inp', type: 'number', inputmode: 'decimal', placeholder: 'Kitna mila' });
    [['Shelf', shf], ['SKU', sk], ['Batch', bt], ['Qty', qt]].forEach(function (x) { sh.appendChild(h('label', { class: 'lb' }, x[0])); sh.appendChild(x[1]); });
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      var q = parseFloat(qt.value), s = sk.value.trim().toUpperCase();
      if (!s) { toast('SKU likho', true); return; }
      if (!isFinite(q) || q < 0) { toast('Qty likho', true); return; }
      audSetExtra({ k: 'x:' + uid(), sh: shf.value.trim().toUpperCase(), s: s, b: bt.value.trim(), q: Math.round(q * 100) / 100, at: Date.now() });
      closeSheet(); audDraw(); audFlush();
    } }, icon('plus'), 'Jodo'));
    sh.appendChild(h('button', { class: 'btn btn-g', onclick: closeSheet }, 'Cancel'));
  });
}
function audSubmit() {
  var a = AUD.a;
  busy('Save ho raha hai…');
  audFlush().then(function (ok) {
    var d = audDraft();
    if (!ok || Object.keys(d.dirty).length || Object.keys(d.xdirty).length) { unbusy(); toast(online() ? 'Ginti save nahi hui — dobara try karo' : 'Internet nahi — ginti phone me safe hai, net aane par submit karo', true); return; }
    return api('auditSubmit', a.id, false).then(function (r) {
      unbusy();
      if (!r.ok) { toast(r.error, true); return; }
      if (r.need) {
        openSheet(function (sh) {
          sh.appendChild(h('div', { class: 'sheet-ic warn' }, icon('alert')));
          sh.appendChild(h('h2', null, r.uncounted + ' row abhi nahi gini'));
          sh.appendChild(h('div', { class: 'sh-sub' }, 'Wapas jaakar gino, ya "aaj nahi gini" maan kar submit karo (in rows ka farak report me nahi aayega).'));
          sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () { closeSheet(); AUD.q = ''; AUD.shelf = ''; $('ac-q').value = ''; audDraw(); audJumpUncounted(); } }, 'Wapas jaakar gino'));
          sh.appendChild(h('button', { class: 'btn btn-soft', onclick: function () { closeSheet(); audFinal(true); } }, 'Aaj nahi gini — submit karo'));
        });
        return;
      }
      audDone(r);
    });
  });
}
function audJumpUncounted() {
  var el = Array.prototype.filter.call(document.querySelectorAll('#ac-list .au-row'), function (x) { return !x.classList.contains('done'); })[0];
  if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); var i = el.querySelector('.au-q'); if (i) setTimeout(function () { i.focus(); }, 400); }
}
function audFinal(partial) {
  busy('Report ban raha hai…');
  api('auditSubmit', AUD.a.id, !!partial).then(function (r) { unbusy(); if (!r.ok) { toast(r.error, true); return; } audDone(r); });
}
function audDone(r) {
  var id = AUD.a.id;
  ls.set(audDraftKey(id), null);
  AUD.a = null; confetti(false); vib([15, 40, 15]);
  toast('✅ Audit submit ho gaya');
  go('audrep', { id: id });
}
function audCancel() {
  confirmBox('Ye audit hatayein?', 'Is audit ki saari ginti hat jayegi. Sirf galti se shuru hua audit hatao.', 'Haan, hatao', true).then(function (y) {
    if (!y) return;
    var id = AUD.a.id;
    api('auditCancel', id).then(function (r) { if (!r.ok) { toast(r.error, true); return; } ls.set(audDraftKey(id), null); AUD.a = null; toast('Audit hata diya'); go('audit', null, true); });
  });
}

/* ---------- report ---------- */
var AUDREP = { r: null, f: 'diff' };
SCR.audrep = {
  build: function (el) { el.appendChild(topbar('Audit report', null, function () { go('audit', null, true); })); el.appendChild(h('div', { id: 'ar-body', class: 'v5p' })); },
  show: function (el, p) {
    var b = clear($('ar-body'));
    b.appendChild(h('div', { class: 'sk', style: { height: '260px' } }));
    api('auditReport', p.id).then(function (r) {
      clear(b);
      if (!r.ok) { b.appendChild(h('div', { class: 'banner err' }, r.error)); return; }
      AUDREP.r = r; AUDREP.f = 'diff'; audRepDraw();
    });
  }
};
function audRepDraw() {
  var r = AUDREP.r, rp = r.report, s = rp.sum, b = clear($('ar-body'));
  b.appendChild(h('div', { class: 'card au-hd' },
    h('div', { class: 'au-t' }, h('b', null, r.tab + ' audit · ' + audTime(r.at)), h('span', { class: 'badge ' + (r.st === 'closed' ? 'b-ok' : 'b-warn') }, r.st === 'closed' ? 'Band' : 'Admin dekhe')),
    h('small', null, 'Shuru: ' + r.by + ' · submit: ' + (r.subBy || '') + ' ' + audTime(r.subAt) + ' · sheet update: ' + audTime(r.sheetAt)),
    h('small', null, 'Hisaab: ' + (r.mode === 'pend' ? 'ATP + Pendency − sheet ke baad pack hua' : 'ATP + pending orders − sheet ke baad pack hua'))));
  b.appendChild(h('div', { class: 'au-kpis' },
    audKpi('ok', s.skuMatch, 'SKU barabar'), audKpi('err', s.skuShort, 'SKU kam', s.skuShortQty ? '−' + s.skuShortQty + ' qty' : ''),
    audKpi('warn', s.skuOver, 'SKU zyada', s.skuOverQty ? '+' + s.skuOverQty + ' qty' : ''), audKpi('mut', s.skuNone + s.skuPartial, 'Nahi / adhura gina')));
  if (r.mode !== 'pend') b.appendChild(h('div', { class: 'banner warn' }, 'Is tab me "Pendency" column nahi hai, isliye pending orders order sheet se liye. Uniware export me "Pendency on all channels" jod do to hisaab aur pakka hoga.'));
  if (rp.amb && rp.amb.length) b.appendChild(h('div', { class: 'banner warn' }, rp.amb.length + ' DOC sheet update wale din pack hue par time pata nahi (PackProof se pack nahi hue) — ginti me nahi liye. "Time nahi" tab dekho.'));
  var tabs = [['diff', 'Farak'], ['sku', 'Sab SKU'], ['rows', 'Shelf / Batch'], ['packed', 'Packed (' + rp.packed.length + ')']];
  if (rp.amb && rp.amb.length) tabs.push(['amb', 'Time nahi']);
  var ch = h('div', { class: 'chips' });
  tabs.forEach(function (t) { ch.appendChild(h('button', { class: 'chip' + (AUDREP.f === t[0] ? ' on' : ''), onclick: function () { AUDREP.f = t[0]; audRepDraw(); } }, t[1])); });
  b.appendChild(ch);
  var L = h('div', { class: 'au-rep' }); b.appendChild(L);
  var f = AUDREP.f;
  if (f === 'diff' || f === 'sku') {
    var list = rp.skus.filter(function (x) { return f === 'sku' || x.diff !== 0 || x.partial || x.nosheet; });
    if (!list.length) L.appendChild(h('div', { class: 'empty' }, '🎉 Koi farak nahi'));
    list.forEach(function (x) {
      var st = x.nosheet ? ['warn', 'Sheet me nahi'] : x.cnt == null ? ['mut', 'Nahi gina'] : x.partial ? ['mut', 'Adhura gina'] : x.diff === 0 ? ['ok', 'Barabar'] : x.diff < 0 ? ['err', 'Kam'] : ['warn', 'Zyada'];
      L.appendChild(h('div', { class: 'au-r ' + st[0] },
        h('div', { class: 'm' }, h('b', null, x.s), h('small', null, x.n || ''),
          h('small', { class: 'au-meta' }, 'ATP ' + x.atp + (x.pend ? ' + pending ' + x.pend : '') + (x.packed ? ' − packed ' + x.packed : '') + ' = expected ' + x.exp + ' · gina ' + (x.cnt == null ? '—' : x.cnt))),
        h('div', { class: 'au-d' }, h('b', null, x.diff == null ? '—' : (x.diff > 0 ? '+' : '') + x.diff), h('small', null, st[1]))));
    });
  } else if (f === 'rows') {
    var last = '';
    rp.rows.forEach(function (x) {
      if (x.sh !== last) { last = x.sh; L.appendChild(h('div', { class: 'sec au-sh' }, '📍 ' + (x.sh || '—'))); }
      var st = x.x ? 'warn' : x.cnt == null ? 'mut' : x.diff === 0 ? 'ok' : x.diff < 0 ? 'err' : 'warn';
      L.appendChild(h('div', { class: 'au-r ' + st },
        h('div', { class: 'm' }, h('b', null, x.s + (x.x ? ' · list se bahar' : '')), h('small', { class: 'au-meta' }, 'Batch ' + (x.b || '—') + (x.vb ? ' · VB ' + x.vb : '') + (x.e ? ' · Exp ' + x.e : '')),
          h('small', { class: 'au-meta' }, 'Expected (andaza) ' + x.exp + ' · gina ' + (x.cnt == null ? '—' : x.cnt) + (x.by ? ' · ' + x.by : ''))),
        h('div', { class: 'au-d' }, h('b', null, x.diff == null ? '—' : (x.diff > 0 ? '+' : '') + x.diff))));
    });
  } else if (f === 'packed') {
    if (!rp.packed.length) L.appendChild(h('div', { class: 'empty' }, 'Sheet update ke baad is tab ka kuch pack nahi hua'));
    rp.packed.forEach(function (p) {
      L.appendChild(h('div', { class: 'au-r mut' }, h('div', { class: 'm' }, h('b', null, p.d + ' · ' + p.s), h('small', { class: 'au-meta' }, audTime(p.t) + (p.nt ? ' (time nahi)' : '') + ' · ' + (p.sh || '—') + ' · Batch ' + (p.b || '—') + (p.vb ? ' · VB ' + p.vb : '') + ' (andaza)')),
        h('div', { class: 'au-d' }, h('b', null, '−' + p.q))));
    });
  } else {
    rp.amb.forEach(function (p) { L.appendChild(h('div', { class: 'au-r mut' }, h('div', { class: 'm' }, h('b', null, p.d), h('small', null, 'Pack: ' + p.pd)), h('div', { class: 'au-d' }, h('b', null, String(p.q))))); });
  }
  b.appendChild(h('button', { class: 'btn btn-soft', onclick: audRepCsv }, icon('download'), 'Excel download (CSV)'));
  if (r.url) b.appendChild(h('button', { class: 'btn btn-soft', onclick: function () { openUrl(r.url); } }, icon('sheet'), 'Google Sheet me dekho'));
  if (isAdmin() && r.st === 'submitted') b.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
    confirmBox('Audit band karein?', 'Report dekh li aur farak Uniware me theek kar diya? App aapki inventory sheet nahi badalta.', 'Haan, band karo').then(function (y) {
      if (!y) return;
      api('auditClose', r.id).then(function (x) { if (!x.ok) { toast(x.error, true); return; } r.st = 'closed'; toast('✅ Audit band'); audRepDraw(); });
    });
  } }, icon('check'), 'Audit band karo'));
  if (r.st === 'closed' && r.closedBy) b.appendChild(h('div', { class: 'hint' }, 'Band kiya: ' + r.closedBy + ' · ' + audTime(r.closedAt)));
}
function audKpi(cls, n, label, sub) {
  return h('div', { class: 'au-k ' + cls }, h('b', null, String(n || 0)), h('span', null, label), sub ? h('small', null, sub) : null);
}
function audRepCsv() {
  var r = AUDREP.r, rp = r.report, out = [];
  out.push(['Audit ' + r.id, r.tab, 'Shuru ' + audTime(r.at), 'Sheet update ' + audTime(r.sheetAt)]);
  out.push([]);
  out.push(['SKU', 'Item', 'ATP', 'Pending', 'Packed', 'Expected', 'Counted', 'Difference', 'Status']);
  rp.skus.forEach(function (x) { out.push([x.s, x.n, x.atp, x.pend, x.packed, x.exp, x.cnt == null ? '' : x.cnt, x.diff == null ? '' : x.diff, x.nosheet ? 'Sheet me nahi' : x.cnt == null ? 'Nahi gina' : x.partial ? 'Adhura' : x.diff === 0 ? 'Barabar' : x.diff < 0 ? 'Kam' : 'Zyada']); });
  out.push([]);
  out.push(['Shelf', 'SKU', 'Item', 'Batch', 'Vendor Batch', 'Expiry', 'ATP', 'Expected (andaza)', 'Counted', 'Difference', 'Gina', 'Time']);
  rp.rows.forEach(function (x) { out.push([x.sh, x.s, x.n, x.b, x.vb, x.e, x.atp, x.exp, x.cnt == null ? '' : x.cnt, x.diff == null ? '' : x.diff, x.by || '', x.at ? audTime(x.at) : '']); });
  out.push([]);
  out.push(['DOC', 'SKU', 'Qty', 'Pack time', 'Shelf (andaza)', 'Batch (andaza)', 'Vendor Batch (andaza)']);
  rp.packed.forEach(function (p) { out.push([p.d, p.s, p.q, audTime(p.t) + (p.nt ? ' (time nahi)' : ''), p.sh, p.b, p.vb]); });
  csvDownload(out, 'audit-' + r.id + '.csv');
}
function csvDownload(rows, name) {
  var blob = new Blob(['\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n')], { type: 'text/csv' });
  downloadBlob(blob, name);
}

/* ---------- Auditor home ---------- */
function renderAuditorHome(b, u) {
  b.appendChild(h('div', { class: 'hx' },
    h('div', { class: 'hx-bg' }, h('i', { class: 'b1' }), h('i', { class: 'b2' }), h('i', { class: 'b3' })),
    h('div', { class: 'hm-hello' },
      h('button', { class: 'av-ring', onclick: function () { go('profile'); } }, avatar(u, 44)),
      h('div', { class: 'tx' }, h('div', { class: 'g' }, greet() + ' 👋'), h('div', { class: 'n' }, u.name))),
    h('div', { class: 'hx-main' }, h('div', { class: 'hx-num' }, h('small', null, 'Inventory audit'), h('b', null, '📋'), h('span', null, 'Shelf ke hisaab se ginti, phone se')))));
  b.appendChild(h('button', { class: 'btn btn-p glow', onclick: function () { go('audit'); } }, icon('listcheck'), 'Audit shuru / jaari rakho'));
  b.appendChild(trainingCard(true));
  b.appendChild(h('div', { class: 'hm-acts stagger' },
    hmAct('box', 'Box size', 'Dimension / weight', 'c3', function () { go('boxsize'); }),
    hmAct('msg', 'Messages', 'Admin se baat', 'c1', function () { go('messages'); })));
}
