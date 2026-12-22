/* =====================================================================
 *  RESHIP
 *  Courier lost / damaged a shipment → we pack and send it again.
 *  Own form, own Drive folder (Admin sets it), own Google Sheet log.
 *  Flow: Doc → reason → old courier/AWB → new courier/AWB → box photos
 *        → Submit. The log row is written once every photo is in Drive.
 * ===================================================================== */
var RS_REASONS = [['lost', 'Courier ne kho diya (Lost)'], ['damaged', 'Damaged / toota mila'], ['rto', 'RTO / wapas aaya'], ['wrong', 'Galat jagah delivery'], ['other', 'Other']];
S.rsMeta = ls.get('pp3_rsmeta', {});      // reshipId -> form data, kept until the log row is written
function rsNew(doc) {
  S.ui.rs = { id: 'rs' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4), doc: doc || S.ui.doc || '', reason: '', oldCourier: '', oldAwb: '', newCourier: '', newAwb: '', remarks: '' };
  saveUI();
}
function rs() { if (!S.ui.rs || !S.ui.rs.id) rsNew(); return S.ui.rs; }
function rsDrafts() { var r = rs(); return S.jobs.filter(function (j) { return j.kind === 'reship' && j.reshipId === r.id && j.status === 'draft' && mineJob(j); }).sort(function (a, b) { return a.boxNo - b.boxNo; }); }
SCR.reship = {
  build: function (el) {
    el.appendChild(topbar('Reship', 'Courier ne shipment kho diya? Dobara bhejo', 'home', h('button', { class: 'ib', onclick: function () { reshipHistory(); } }, icon('clock'))));
    var di = docInput(function (doc) { rs().doc = doc; saveUI(); orderCard($('rs-order'), doc); drawReship(); });
    el._di = di;
    el.appendChild(h('div', { class: 'rs-hero' }, h('div', { class: 'rs-ic' }, icon('refresh')),
      h('div', null, h('b', null, 'Reship entry'), h('small', null, 'Photos alag Reship folder me, record alag Reship sheet me'))));
    el.appendChild(h('div', { class: 'step' }, h('span', { class: 'sn' }, '1'), 'Doc Number'));
    el.appendChild(di.el);
    el.appendChild(h('div', { id: 'rs-order' }));
    el.appendChild(h('div', { id: 'rs-body' }));
  },
  show: function (el) {
    var r = rs();
    if (!r.doc && S.ui.doc) { r.doc = S.ui.doc; saveUI(); }
    el._di.set(r.doc);
    orderCard($('rs-order'), r.doc);
    drawReship();
  },
  onJobs: function () { drawReship(); }
};
function rsChips(list, cur, onPick, cls) {
  var w = h('div', { class: 'chips ' + (cls || '') });
  list.forEach(function (x) {
    var val = Array.isArray(x) ? x[0] : x, lab = Array.isArray(x) ? x[1] : x;
    var isC = list === S.couriers;
    w.appendChild(h('button', { class: 'chip' + (isC ? ' cpick' : '') + (cur === val ? ' on' : ''), onclick: function () { vib(6); onPick(cur === val ? '' : val); } },
      isC ? courierMark(val, 'xs') : null, lab));
  });
  return w;
}
function drawReship() {
  var b = $('rs-body'); if (!b) return;
  var r = rs();
  clear(b);
  var stepN = 2;
  function step(t) { b.appendChild(h('div', { class: 'step' }, h('span', { class: 'sn' }, String(stepN++)), t)); }
  step('Reship kyun?');
  b.appendChild(rsChips(RS_REASONS, r.reason, function (v) { r.reason = v; saveUI(); drawReship(); }));
  step('Purana courier (jisne kho diya)');
  b.appendChild(rsChips(S.couriers, r.oldCourier, function (v) { r.oldCourier = v; saveUI(); drawReship(); }, 'sm'));
  var oa = h('input', { class: 'inp mono', placeholder: 'Purana AWB / tracking no. (optional)', value: r.oldAwb });
  oa.addEventListener('input', function () { r.oldAwb = oa.value.trim(); saveUI(); });
  b.appendChild(oa);
  step('Naya courier (ab kisse bhej rahe)');
  b.appendChild(rsChips(S.couriers, r.newCourier, function (v) { r.newCourier = v; saveUI(); drawReship(); }, 'sm'));
  var na = h('input', { class: 'inp mono', placeholder: 'Naya AWB / tracking no. (optional)', value: r.newAwb });
  na.addEventListener('input', function () { r.newAwb = na.value.trim(); saveUI(); });
  b.appendChild(na);
  var rm = h('textarea', { class: 'inp', placeholder: 'Remarks (optional) — jaise customer ne complain kiya', style: { minHeight: '74px' } });
  rm.value = r.remarks || '';
  rm.addEventListener('input', function () { r.remarks = rm.value; saveUI(); });
  b.appendChild(rm);
  step('Reship box ki photos');
  var drafts = rsDrafts();
  if (drafts.length) {
    var l = h('div', { class: 'stagger' });
    drafts.forEach(function (d) {
      l.appendChild(h('div', { class: 'q' + seenCls('rs:' + d.id) },
        h('div', { class: 'boxno rs' }, h('small', null, 'BOX'), h('span', null, d.boxNo)),
        h('img', { class: 'th', src: thumbURL(d), onclick: function () { lightbox(blobURL(d)); } }),
        h('div', { class: 'm' }, h('div', { class: 't' }, 'RESHIP · BOX ' + d.boxNo), h('div', { class: 's' }, d.layers > 1 ? d.layers + ' layers' : 'Ready')),
        h('div', { class: 'acts' }, h('button', { class: 'ib', onclick: function () { DB.del(d.id).then(refreshJobs); } }, icon('trash')))));
    });
    b.appendChild(l);
  }
  b.appendChild(h('button', { class: 'capbig rs', onclick: function () { reshipCamera(); } },
    h('div', { class: 'cc' }, icon('camera')), h('b', null, drafts.length ? 'Aur box ki photo lo' : 'Camera — reship box photos'),
    h('small', null, 'Har click ek box: BOX ' + (drafts.length + 1) + (drafts.length ? '' : ', 2, 3…'))));
  var missing = !r.doc ? 'Doc Number dalo' : !r.reason ? 'Reship ka reason chuno' : !r.newCourier ? 'Naya courier chuno' : !drafts.length ? 'Kam se kam ek photo lo' : '';
  b.appendChild(h('button', { class: 'btn btn-p', disabled: !!missing, onclick: submitReship }, icon('cloud'), missing ? missing : 'Reship Submit karo (' + drafts.length + ' photo)'));
  if (drafts.length || r.reason || r.oldCourier || r.newCourier) b.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () {
    confirmBox('Form saaf karein?', drafts.length ? drafts.length + ' photo bhi hat jayengi (upload nahi hui).' : '', 'Saaf karo', true).then(function (y) {
      if (!y) return;
      Promise.all(drafts.map(function (d) { return DB.del(d.id); })).then(function () { rsNew(''); SCR.reship.show($('scr-reship')); refreshJobs(); });
    });
  } }, icon('x'), 'Naya reship / saaf karo'));
  // in-flight reships of mine
  var live = S.jobs.filter(function (j) { return j.kind === 'reship' && mineJob(j) && j.status !== 'draft' && (j.status !== 'done' || Date.now() - (j.doneAt || 0) < 3600e3); });
  if (live.length) {
    b.appendChild(h('div', { class: 'sec' }, 'Abhi ke reship uploads'));
    live.slice(-8).reverse().forEach(function (j) { b.appendChild(jobRow(j, true)); });
  }
}
function reshipCamera() {
  var r = rs();
  if (!r.doc) { toast('Pehle Doc Number dalo', true); try { $('scr-reship')._di.focus(); } catch (e) {} return; }
  var party = partyOf(r.doc);
  var n = rsDrafts().length + 1;
  var opened = openCamera({ mode: 'multi', title: 'RESHIP · ' + r.doc, sub: 'BOX ' + n + (party ? ' · ' + party : ''),
    onShot: function (blob) {
      var cur = n;
      return handleFile(blob, { mode: 'reship', doc: r.doc, reshipId: r.id, boxNo: cur, label: 'RESHIP · BOX ' + cur, filename: 'R' + r.id.slice(-5) + '-BOX-' + cur, party: party })
        .then(function () { n = cur + 1; return { tag: 'R' + cur, sub: 'BOX ' + cur + ' ✓ · ab BOX ' + n + ' ki photo lo' }; });
    },
    onDone: function () { drawReship(); },
    fallback: function () { camHelp(reshipCamera); },
    gallery: galleryAllowed() ? function () { CAP.rsDoc = r; pick('gal', 'reship', { doc: r.doc, reshipId: r.id, boxNo: rsDrafts().length + 1, label: 'RESHIP · BOX ' + (rsDrafts().length + 1), filename: 'R' + r.id.slice(-5) + '-BOX-' + (rsDrafts().length + 1), party: party }); } : null });
  if (!opened) camHelp(reshipCamera);
}
function submitReship() {
  var r = rs(), drafts = rsDrafts();
  if (!drafts.length) return;
  var meta = { reshipId: r.id, doc: r.doc, party: partyOf(r.doc), reason: (RS_REASONS.filter(function (x) { return x[0] === r.reason; })[0] || [0, r.reason])[1],
    oldCourier: r.oldCourier, oldAwb: r.oldAwb, newCourier: r.newCourier, newAwb: r.newAwb, boxes: drafts.length, remarks: r.remarks, dateStr: todayISO() };
  S.rsMeta[r.id] = meta; ls.set('pp3_rsmeta', S.rsMeta);
  queueUpload(drafts.map(function (d) { return d.id; })).then(function () {
    confetti(); vib([15, 40, 15]);
    notify('🔁 Reship ' + r.doc + ' upload ho raha hai', drafts.length + ' photo · ' + meta.newCourier, { kind: 'info', toast: true });
    rsNew('');
    SCR.reship.show($('scr-reship'));
  });
}
// Called by the outbox after each reship photo; writes the sheet row once all are in Drive.
var rsTimers = {};
function scheduleReshipLog(rid, tries) {
  tries = tries || 0;
  clearTimeout(rsTimers[rid]);
  rsTimers[rid] = setTimeout(function () {
    var meta = S.rsMeta[rid];
    if (!meta) return;
    var busyJobs = S.jobs.some(function (j) { return j.reshipId === rid && j.status !== 'done' && j.status !== 'draft'; });
    if (busyJobs) { scheduleReshipLog(rid, tries); return; }
    api('logReship', meta).then(function (res) {
      if (!res.ok) { if (res.code !== 'AUTH' && tries < 10) setTimeout(function () { scheduleReshipLog(rid, tries + 1); }, 30000); return; }
      delete S.rsMeta[rid]; ls.set('pp3_rsmeta', S.rsMeta);
      notify('✅ Reship logged: ' + meta.doc, res.photos + ' photo · ' + meta.reason + ' · ' + (meta.newCourier || ''), { kind: 'ok', system: true, toast: false });
    });
  }, tries ? 0 : 3000);
}
function resumeReshipLogs() { Object.keys(S.rsMeta).forEach(function (rid) { scheduleReshipLog(rid); }); }
function reshipHistory() {
  openSheet(function (sh) {
    sh.appendChild(h('div', { class: 'sheet-ic' }, icon('refresh')));
    sh.appendChild(h('h2', null, isAdmin() ? 'Saare reship' : 'Mere reship'));
    var w = h('div'); sh.appendChild(w);
    w.appendChild(h('div', { class: 'sk', style: { height: '60px' } }));
    api('listReships', 40).then(function (r) {
      clear(w);
      if (!r.ok || !r.list.length) { w.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big float' }, '📦'), (r && r.error) || 'Abhi koi reship nahi')); return; }
      var l = h('div', { class: 'stagger' });
      r.list.forEach(function (x) {
        l.appendChild(h('button', { class: 'list-row', onclick: function () { if (x.url) openUrl(x.url); } },
          h('div', { class: 'ri rs' }, icon('refresh')),
          h('div', { class: 'm' }, h('div', { class: 't' }, x.doc + (x.party ? ' · ' + x.party : '')),
            h('div', { class: 's' }, x.reason + ' · ' + (x.oldCourier ? x.oldCourier + ' → ' : '') + x.newCourier + ' · ' + x.date + ' ' + x.time + (isAdmin() ? ' · ' + x.by : ''))),
          h('span', { class: 'badge b-brand' }, x.photos + ' 📷')));
      });
      w.appendChild(l);
    });
    if (isAdmin()) sh.appendChild(h('button', { class: 'btn btn-g btn-sm', style: { marginTop: '10px' }, onclick: function () { openSheetUrl('getReshipLogSheetUrl'); } }, icon('sheet'), 'Reship sheet kholo'));
  });
}
