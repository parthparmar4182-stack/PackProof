/* =====================================================================
 *  PREVIEW
 * ===================================================================== */
SCR.preview = {
  build: function (el) {
    el.appendChild(topbar('Preview', null, function () { go('capture', null, true); }));
    el.appendChild(h('div', { id: 'pv-body' }));
  },
  show: function (el, p) { S.pvId = p.id || S.pvId; renderPreview(); }
};
function renderPreview() {
  var b = clear($('pv-body'));
  DB.get(S.pvId).then(function (j) {
    if (!j || j.status !== 'draft') { go('capture'); return; }
    var img = h('img', { src: blobURL(j), alt: 'preview' });
    b.appendChild(h('div', { class: 'pv', onclick: function () { lightbox(blobURL(j)); } }, img,
      h('span', { class: 'tag badge b-brand' }, j.label + (j.layers > 1 ? ' · ' + j.layers + ' layers' : ''))));
    b.appendChild(h('div', { class: 'card' }, h('dl', { class: 'kv', style: { margin: 0 } },
      h('dt', null, 'Doc'), h('dd', null, j.doc), j.party ? h('dt', null, 'Party') : null, j.party ? h('dd', null, j.party) : null,
      h('dt', null, 'Label'), h('dd', null, j.label), h('dt', null, 'File'), h('dd', { class: 'mono', style: { fontSize: '12.5px' } }, j.filename))));
    b.appendChild(h('button', { class: 'btn btn-soft btn-sm', onclick: function () { shoot('cam', 'layer', { targetId: j.id, doc: j.doc, label: j.label, party: j.party }, { title: j.doc, sub: j.label + ' · layer ' + ((j.layers || 1) + 1) }); } },
      icon('layers'), j.layers > 1 ? 'Aur layer jodo (' + j.layers + ' abhi)' : 'Is box ki ek aur layer jodo (optional)'));
    b.appendChild(h('button', { class: 'btn btn-p', onclick: function () { queueUpload([j.id]).then(function () { go('done', { id: j.id }); }); } }, icon('cloud'), 'Upload karo'));
    b.appendChild(h('button', { class: 'btn btn-g', onclick: function () {
      confirmBox('Photo hata dein?', 'Ye photo delete ho jayegi aur nayi le sakte ho.', 'Haan, dobara lo', true).then(function (y) {
        if (!y) return; DB.del(j.id).then(refreshJobs).then(function () { go('capture', null, true); startCapture('cam'); });
      });
    } }, icon('refresh'), 'Dobara photo lo'));
  });
}
function queueUpload(ids) {
  var u = me() || {};
  return Promise.all(ids.map(function (id) {
    return patchJob(id, { status: 'queued', queuedAt: Date.now(), token: S.sess && S.sess.token, userId: u.id, userName: u.name, attempts: 0, nextAt: 0, error: null });
  })).then(refreshJobs).then(function () { Outbox.kick(); if (!online()) toast('Offline — internet aate hi upload hogi', true); });
}
