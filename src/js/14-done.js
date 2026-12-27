/* =====================================================================
 *  DONE (after a single upload — upload continues in background)
 * ===================================================================== */
SCR.done = {
  build: function (el) {
    el.appendChild(topbar('Upload', null, 'home'));
    el.appendChild(h('div', { id: 'dn-body' }));
  },
  show: function (el, p) { S.dnId = p.id || S.dnId; S.dnCeleb = false; renderDone(); },
  onJobs: function () { renderDoneStatus(); }
};
function renderDone() {
  var b = clear($('dn-body'));
  var j = S.jobs.filter(function (x) { return x.id === S.dnId; })[0];
  if (!j) { go('capture'); return; }
  b.appendChild(h('div', { id: 'dn-status' }));
  b.appendChild(h('div', { class: 'card' }, h('dl', { class: 'kv', style: { margin: 0 } },
    h('dt', null, 'Doc'), h('dd', null, j.doc), j.party ? h('dt', null, 'Party') : null, j.party ? h('dd', null, j.party) : null,
    h('dt', null, 'Label'), h('dd', null, j.label))));
  var needCk = j.type === 'box' && !docHasChecklist(j.doc);
  if (needCk) {
    b.appendChild(h('div', { class: 'ck-need pop' }, h('div', { class: 'ck-i' }, icon('clip')),
      h('div', null, h('b', null, 'Checklist photo abhi baaki hai'), h('small', null, 'Saare box ke baad checklist ki photo zaroor lo — iske bina ' + j.doc + ' complete nahi hoga.'))));
    b.appendChild(h('button', { class: 'btn btn-p glow', onclick: function () { setDoc(j.doc); S.ui.type = 'checklist'; S.ui.customLbl = 'Checklist'; saveUI(); go('capture'); startCapture('cam'); } }, icon('clip'), 'Checklist photo lo (zaroori)'));
  }
  if (j.type === 'box') {
    b.appendChild(h('button', { class: 'btn ' + (needCk ? 'btn-g' : 'btn-p'), onclick: function () {
      setDoc(j.doc); S.ui.type = 'box'; S.ui.boxNo = Math.max(nextBox(j.doc), (j.boxNo || 0) + 1); saveUI(); go('capture'); startCapture('cam');
    } }, icon('camera'), 'Agla Box (BOX ' + Math.max(nextBox(j.doc), (j.boxNo || 0) + 1) + ')'));
  } else {
    b.appendChild(h('button', { class: 'btn btn-p', onclick: function () { setDoc(j.doc); S.ui.type = 'checklist'; saveUI(); go('capture'); startCapture('cam'); } }, icon('camera'), 'Ek aur photo (' + j.label + ')'));
  }
  b.appendChild(h('div', { class: 'row', style: { marginBottom: '10px' } },
    h('button', { class: 'btn btn-g btn-sm', onclick: function () { setDoc(j.doc); S.ui.type = 'checklist'; S.ui.customLbl = 'Checklist'; saveUI(); go('capture'); startCapture('cam'); } }, icon('clip'), 'Checklist'),
    h('button', { class: 'btn btn-g btn-sm', onclick: function () { qrSticker(j.doc); } }, icon('qr'), 'QR Sticker')));
  b.appendChild(h('div', { class: 'row', style: { marginBottom: '10px' } },
    h('button', { class: 'btn btn-g btn-sm', id: 'dn-share', onclick: function () {
      var jj = S.jobs.filter(function (x) { return x.id === S.dnId; })[0];
      if (!jj || !jj.result) { toast('Upload hone do, fir share karo', true); return; }
      waShare(jj.doc, jj.party, [{ label: jj.label, url: jj.result.url }]);
    } }, icon('msg'), 'WhatsApp'),
    h('button', { class: 'btn btn-g btn-sm', onclick: function () { setDoc(''); S.ui.type = 'box'; S.ui.boxNo = 1; S.ui._boxTouched = false; saveUI(); go('capture'); } }, icon('plus'), 'Naya Order')));
  b.appendChild(h('div', { id: 'dn-cancel', style: { textAlign: 'center', marginTop: '8px' } }));
  renderDoneStatus();
}
function renderDoneStatus() {
  var w = $('dn-status'); if (!w) return;
  var j = S.jobs.filter(function (x) { return x.id === S.dnId; })[0];
  if (!j) return;
  var st = j.status, cls = st === 'done' ? '' : (st === 'error' || st === 'blocked' || (st === 'retry' && j.attempts >= 3)) ? 'bad' : 'wait';
  if (w._st === st + cls) return;
  w._st = st + cls;
  clear(w);
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 112 112'); svg.setAttribute('class', 'okc ' + cls);
  svg.innerHTML = '<circle cx="56" cy="56" r="52"/>' + (cls === 'bad' ? '<path d="M40 40l32 32M72 40L40 72"/>' : '<path d="M36 58l14 14 27-30"/>');
  var title = st === 'done' ? 'Upload ho gaya!' : st === 'uploading' ? 'Upload ho raha hai…' : st === 'queued' ? (online() ? 'Upload shuru…' : 'Queue me hai (offline)') :
    st === 'blocked' ? 'Storage full' : 'Retry hoga';
  var sub = st === 'done' ? (j.result && j.result.storage ? 'Drive: ' + j.result.storage : 'Drive me safe hai') :
    st === 'blocked' ? (j.error || 'Admin ko nayi storage add karni hai') + ' — photo phone me safe hai.' :
    st === 'retry' ? (j.error || '') + ' — apne-aap dobara try hoga.' : 'Aap agla photo le sakte ho, ye background me upload hota rahega.';
  w.appendChild(h('div', { class: 'okwrap' }, svg, h('div', { class: 'okt' }, title), h('div', { class: 'oks' }, sub)));
  if (st === 'done' && !S.dnCeleb) { S.dnCeleb = true; confetti(); vib([12, 40, 12]); }
  var cw = $('dn-cancel');
  if (cw) {
    clear(cw);
    if (st === 'done' && j.result) cw.appendChild(h('div', null,
      h('button', { class: 'chip', onclick: function () { openUrl(j.result.url); } }, '🔗 Drive me dekho'), ' ',
      h('button', { class: 'chip', style: { color: 'var(--err)' }, onclick: function () { cancelUploaded(j); } }, '🗑 Galat photo? Hatao')));
  }
}
function cancelUploaded(j) {
  confirmBox('Drive se delete karein?', 'Ye photo Google Drive se hata di jayegi.', 'Delete', true).then(function (y) {
    if (!y) return;
    busy('Delete ho raha hai…');
    api('deleteFile', j.result.id, j.result.targetId).then(function (r) {
      unbusy();
      if (!r.ok) { toast(r.error, true); return; }
      S.hist = S.hist.filter(function (x) { return x.id !== j.id; }); ls.set('pp3_hist', S.hist);
      DB.del(j.id).then(refreshJobs);
      delete S.orderLive[j.doc];
      toast('Photo hata di'); go('capture');
    });
  });
}
