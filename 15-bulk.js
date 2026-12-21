/* =====================================================================
 *  BULK
 * ===================================================================== */
SCR.bulk = {
  build: function (el) {
    el.appendChild(topbar('Bulk Upload', 'Gallery se kai box photos', 'home'));
    var di = docInput(function (doc) { setDoc(doc); renderBulk(true); });
    el._di = di;
    el.appendChild(h('label', { class: 'lb' }, 'Doc Number'));
    el.appendChild(di.el);
    el.appendChild(h('div', { id: 'bk-order' }));
    el.appendChild(h('div', { id: 'bk-body' }));
  },
  show: function (el) { el._di.set(S.ui.doc); renderBulk(true); },
  onJobs: function () { renderBulk(); }
};
function renderBulk(reload) {
  var doc = S.ui.doc;
  if (reload) orderCard($('bk-order'), doc, function () { if (S.screen === 'bulk') renderBulk(); });
  var b = $('bk-body'); if (!b) return;
  clear(b);
  var otherDrafts = draftsOf('bulk').filter(function (d) { return d.doc !== doc; });
  if (otherDrafts.length) {
    var od = otherDrafts[0].doc;
    b.appendChild(h('div', { class: 'banner warn' }, icon('alert', 'ico'), h('div', { style: { flex: 1 } },
      h('b', null, od + ' ki ' + otherDrafts.filter(function (d) { return d.doc === od; }).length + ' photo pending hai'),
      h('div', { style: { marginTop: '6px', display: 'flex', gap: '6px' } },
        h('button', { class: 'chip', onclick: function () { setDoc(od); SCR.bulk.show($('scr-bulk')); } }, 'Kholo'),
        h('button', { class: 'chip', onclick: function () {
          confirmBox('Photos hata dein?', od + ' ki pending (upload nahi hui) photos delete ho jayengi.', 'Delete', true).then(function (y) {
            if (y) Promise.all(otherDrafts.filter(function (d) { return d.doc === od; }).map(function (d) { return DB.del(d.id); })).then(refreshJobs);
          });
        } }, 'Delete')))));
  }
  if (!doc) { b.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '🗂️'), 'Pehle Doc Number dalo')); return; }
  var drafts = draftsOf('bulk', doc).sort(function (a, c) { return a.boxNo - c.boxNo; });
  var batch = S.ui.batch && S.ui.batch.doc === doc ? S.ui.batch : null;
  var bjobs = batch ? S.jobs.filter(function (j) { return batch.ids.indexOf(j.id) >= 0; }) : [];
  if (!drafts.length) {
    var nb = bulkStartNo(doc);
    b.appendChild(h('div', { class: 'stepper' }, h('div', { class: 'sl' }, 'Pehla Box Number', h('small', null, 'Agla khali box: ' + nextBox(doc))),
      h('button', { onclick: function () { S.ui.bulkStart = Math.max(1, nb - 1); S.ui._bulkTouched = doc; saveUI(); renderBulk(); } }, '−'),
      h('div', { class: 'sv' }, pad2(nb)),
      h('button', { onclick: function () { S.ui.bulkStart = nb + 1; S.ui._bulkTouched = doc; saveUI(); renderBulk(); } }, '+')));
    b.appendChild(h('button', { class: 'capbig', onclick: function () { bulkCamera(); } },
      h('div', { class: 'cc' }, icon('camera')), h('b', null, 'Camera — lagatar photo lo'), h('small', null, 'Har click ek naya box: BOX ' + nb + ', ' + (nb + 1) + '…')));
    if (galleryAllowed()) b.appendChild(h('button', { class: 'btn btn-g', onclick: function () { pick('multi', 'bulk', {}); } }, icon('image'), 'Gallery se kai photos chuno'));
  } else {
    b.appendChild(h('div', { class: 'sec' }, drafts.length + ' photo ready', h('span', null, h('button', { onclick: function () { bulkCamera(true); } }, '📷 Camera'), galleryAllowed() ? h('button', { onclick: function () { pick('multi', 'bulk', {}); } }, '🖼️ Gallery') : null)));
    var dupes = {};
    drafts.forEach(function (d) { dupes[d.boxNo] = (dupes[d.boxNo] || 0) + 1; });
    drafts.forEach(function (d) {
      b.appendChild(h('div', { class: 'q' + seenCls('d:' + d.id) },
        h('button', { class: 'boxno', style: dupes[d.boxNo] > 1 ? { background: 'var(--errSoft)', color: 'var(--err)' } : null, onclick: function () { editBoxNo(d); } }, h('small', null, 'BOX'), h('span', null, d.boxNo)),
        h('img', { class: 'th', src: thumbURL(d), onclick: function () { lightbox(blobURL(d)); } }),
        h('div', { class: 'm' }, h('div', { class: 't' }, d.filename), h('div', { class: 's' }, (d.layers > 1 ? d.layers + ' layers · ' : '') + (dupes[d.boxNo] > 1 ? '⚠️ Same box number do baar' : boxDoneLocally(doc, d.boxNo) ? '⚠️ Ye box pehle upload hai — replace hoga' : 'Ready'))),
        h('div', { class: 'acts' },
          h('button', { class: 'ib', title: 'Layer jodo', onclick: function () { shoot('cam', 'blayer', { targetId: d.id, doc: d.doc, label: d.label, party: d.party }, { title: d.doc, sub: d.label + ' · layer' }); } }, icon('layers')),
          h('button', { class: 'ib', title: 'Hatao', onclick: function () { DB.del(d.id).then(refreshJobs); } }, icon('trash')))));
    });
    b.appendChild(h('button', { class: 'btn btn-p', style: { marginTop: '6px' }, onclick: function () {
      if (Object.keys(dupes).some(function (k) { return dupes[k] > 1; })) { toast('Do photo ka same box number hai — theek karo', true); return; }
      var ids = drafts.map(function (d) { return d.id; });
      S.ui.batch = { doc: doc, ids: ids.concat(batch ? batch.ids : []), celebrated: false };
      saveUI();
      queueUpload(ids).then(function () { toast('⬆️ ' + ids.length + ' photo upload ho rahi hain'); });
    } }, icon('cloud'), 'Sab Upload karo (' + drafts.length + ')'));
    b.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () {
      confirmBox('Sab photos hata dein?', 'Ye ' + drafts.length + ' photo abhi upload nahi hui hain.', 'Haan, hatao', true).then(function (y) {
        if (y) Promise.all(drafts.map(function (d) { return DB.del(d.id); })).then(refreshJobs);
      });
    } }, icon('x'), 'Clear'));
  }
  if (bjobs.length) {
    var done = bjobs.filter(function (j) { return j.status === 'done'; }).length;
    var failed = bjobs.filter(function (j) { return j.status === 'blocked' || (j.status === 'retry' && j.attempts >= 3); });
    var pct = Math.round(done / bjobs.length * 100);
    var all = done === bjobs.length;
    b.appendChild(h('div', { class: 'sec' }, all ? 'Batch complete ✓' : 'Uploading ' + done + '/' + bjobs.length));
    var card = h('div', { class: 'card' }, h('div', { class: 'pbar', style: { height: '10px', marginTop: 0 } }, h('i', { style: { width: pct + '%' } })));
    if (all) {
      if (!batch.celebrated) { batch.celebrated = true; saveUI(); confetti(true); vib([15, 50, 15, 50, 20]); delete S.orderLive[doc]; setTimeout(function () { if (S.screen === 'bulk') orderCard($('bk-order'), doc); }, 4500); }
      card.appendChild(h('div', { class: 'okt', style: { fontSize: '17px', margin: '12px 0 10px' } }, '✅ Saari ' + done + ' photo Drive me pahunch gayi'));
      card.appendChild(h('div', { class: 'row', style: { marginBottom: '8px' } },
        h('button', { class: 'btn btn-g btn-sm', onclick: function () { waShare(doc, partyOf(doc), bjobs.map(function (j) { return { label: j.label, url: j.result && j.result.url }; })); } }, icon('msg'), 'WhatsApp'),
        h('button', { class: 'btn btn-g btn-sm', onclick: function () { qrSticker(doc); } }, icon('qr'), 'QR Sticker')));
      card.appendChild(h('button', { class: 'btn btn-soft btn-sm', style: { marginBottom: 0 }, onclick: function () { S.ui.batch = null; setDoc(''); saveUI(); SCR.bulk.show($('scr-bulk')); } }, icon('plus'), 'Naya Order'));
    } else {
      card.appendChild(h('div', { class: 'hint', style: { margin: '10px 0 0' } }, online() ? 'App khula rakho — screen on rahegi. Band ho gaya to dobara kholne par wahi se chalu hoga.' : 'Offline — internet aate hi upload hogi.'));
      if (failed.length) card.appendChild(h('button', { class: 'btn btn-od btn-sm', style: { margin: '10px 0 0' }, onclick: function () { Outbox.retryNow(failed.map(function (j) { return j.id; })); } }, icon('refresh'), failed.length + ' failed — Retry'));
    }
    b.appendChild(card);
    bjobs.slice().sort(function (a, c) { return a.boxNo - c.boxNo; }).forEach(function (j) { b.appendChild(jobRow(j, true)); });
  }
}
// First box for a new bulk batch: the next EMPTY box, unless the packer
// deliberately changed it for this doc.
function bulkStartNo(doc) {
  if (S.ui._bulkTouched === doc && S.ui.bulkStart) return S.ui.bulkStart;
  return nextBox(doc);
}
function bulkCamera(skipCheck) {
  var doc = S.ui.doc;
  if (!doc) { toast('Pehle Doc Number dalo', true); return; }
  if (!skipCheck) { packCheck(doc, tr('Har box'), function () { bulkCamera(true); }); return; }
  var existing = draftsOf('bulk', doc);
  var n = existing.length ? Math.max.apply(null, existing.map(function (d) { return d.boxNo; })) + 1 : bulkStartNo(doc);
  var party = partyOf(doc);
  var opened = openCamera({ mode: 'multi', title: doc, sub: 'BOX ' + n + (party ? ' · ' + party : ''),
    onShot: function (blob) {
      var cur = n;
      return handleFile(blob, { mode: 'bulk', doc: doc, type: 'box', boxNo: cur, label: 'BOX ' + cur, filename: 'BOX-' + cur, party: party })
        .then(function () { n = cur + 1; return { tag: 'B' + cur, sub: 'BOX ' + cur + ' ✓ · ab BOX ' + n + ' ki photo lo' }; });
    },
    onDone: function (k) { if (k) toast('✅ ' + k + ' box ready — "Sab Upload karo" dabao'); renderBulk(); },
    fallback: function () { camHelp(function () { bulkCamera(true); }); },
    gallery: galleryAllowed() ? function () { pick('multi', 'bulk', {}); } : null });
  if (!opened) camHelp(function () { bulkCamera(true); });
}
function editBoxNo(d) {
  var v = d.boxNo;
  openSheet(function (sh) {
    var sv = h('div', { class: 'sv' }, v);
    sh.appendChild(h('h2', null, 'Box number badlo'));
    sh.appendChild(h('div', { class: 'stepper' }, h('div', { class: 'sl' }, 'Box'),
      h('button', { onclick: function () { v = Math.max(1, v - 1); sv.textContent = v; } }, '−'), sv,
      h('button', { onclick: function () { v++; sv.textContent = v; } }, '+')));
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      patchJob(d.id, { boxNo: v, label: 'BOX ' + v, filename: 'BOX-' + v }).then(refreshJobs).then(closeSheet);
    } }, 'Save'));
  });
}
function bulkAddFiles(files) {
  var doc = S.ui.doc;
  if (!doc) { toast('Pehle Doc Number dalo', true); return; }
  var existing = draftsOf('bulk', doc);
  var start = existing.length ? Math.max.apply(null, existing.map(function (d) { return d.boxNo; })) + 1 : bulkStartNo(doc);
  var party = partyOf(doc), arr = Array.prototype.slice.call(files), i = 0, ok = 0;
  busy('Photo 1/' + arr.length + ' save ho rahi hai…');
  (function next() {
    if (i >= arr.length) {
      unbusy(); refreshJobs();
      saveUI();
      toast('✅ ' + ok + ' photo ready' + (ok < arr.length ? ' · ' + (arr.length - ok) + ' fail' : ''), ok < arr.length);
      return;
    }
    $('busy-t').textContent = 'Photo ' + (i + 1) + '/' + arr.length + ' save ho rahi hai…';
    var n = start + ok;
    handleFile(arr[i], { mode: 'bulk', doc: doc, type: 'box', boxNo: n, label: 'BOX ' + n, filename: 'BOX-' + n, party: party })
      .then(function () { ok++; }, function () {}).then(function () { i++; setTimeout(next, 10); });
  })();
}
