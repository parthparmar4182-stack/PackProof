/* =====================================================================
 *  HISTORY
 * ===================================================================== */
SCR.history = {
  build: function (el) {
    el.appendChild(topbar('History', null, 'home'));
    var tab = 'local';
    var seg = h('div', { class: 'seg' });
    var bl = h('button', { class: 'on', onclick: function () { tab = 'local'; bl.className = 'on'; bs.className = ''; draw(); } }, 'Is phone se');
    var bs = h('button', { onclick: function () { tab = 'server'; bs.className = 'on'; bl.className = ''; draw(); } }, isAdmin() ? 'Poori team' : 'Mere sab orders');
    seg.appendChild(bl); seg.appendChild(bs);
    var q = h('input', { class: 'inp', placeholder: 'Doc number, party ya naam se dhundo…' });
    var body = h('div');
    el.appendChild(seg); el.appendChild(q); el.appendChild(body);
    q.addEventListener('input', function () { draw(); });
    function draw() { tab === 'local' ? drawLocalHistory(body, q.value) : drawServerHistory(body, q.value); }
    el._draw = draw;
  },
  show: function (el) { el._draw(); if (online() && S.sess && dispStale()) loadDispatch(); }
};
function drawLocalHistory(body, q) {
  clear(body);
  q = (q || '').toLowerCase().trim();
  var groups = [], gi = {};
  S.hist.forEach(function (r) {
    if (!mineHist(r)) return;
    var key = r.kind === 'manifest' ? 'M:' + (r.courier || '') + ':' + new Date(r.at).toDateString() : r.kind === 'reship' ? 'R:' + r.doc : r.doc;
    if (q && [r.doc, r.party, r.by, r.courier].join(' ').toLowerCase().indexOf(q) < 0) return;
    if (gi[key] == null) { gi[key] = groups.length; groups.push({ key: key, doc: r.doc, party: r.party, courier: r.courier, kind: r.kind, items: [] }); }
    groups[gi[key]].items.push(r);
  });
  if (!groups.length) { body.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '🕘'), q ? 'Kuch nahi mila' : 'Abhi tak koi upload nahi')); return; }
  groups.slice(0, 120).forEach(function (g) {
    var head = h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' } },
      h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { style: { fontWeight: 800 } }, g.kind === 'manifest' ? '📋 ' + g.courier + ' Manifest' : g.kind === 'reship' ? '🔁 Reship · ' + g.doc : g.doc),
        h('div', { style: { fontSize: '12px', color: 'var(--muted)' } }, (g.party ? g.party + ' · ' : '') + g.items.length + ' photo'),
        g.kind === 'doc' ? dispChip(g.doc) : null));
    if (g.kind === 'doc') {
      head.appendChild(h('button', { class: 'ib', onclick: function () { qrSticker(g.doc); } }, icon('qr')));
      head.appendChild(h('button', { class: 'ib', onclick: function () { waShare(g.doc, g.party, g.items.map(function (x) { return { label: x.label, url: x.url }; })); } }, icon('msg')));
      head.appendChild(h('button', { class: 'ib', onclick: function () { setDoc(g.doc); go('capture'); } }, icon('camera')));
    }
    var card = h('div', { class: 'card', style: { padding: '12px' } }, head);
    g.items.slice(0, 30).forEach(function (r) {
      card.appendChild(h('div', { class: 'list-row', style: { margin: '0 0 6px', boxShadow: 'none' } },
        h('div', { class: 'ri' }, icon(r.kind === 'manifest' ? 'truck' : r.kind === 'reship' ? 'refresh' : r.type === 'box' ? 'box' : 'clip')),
        h('div', { class: 'm' }, h('div', { class: 't' }, r.label || r.filename), h('div', { class: 's' }, (r.by || '') + ' · ' + fmtTime(r.at) + (r.storage ? ' · ' + r.storage : ''))),
        r.url ? h('button', { class: 'ib', onclick: function () { openUrl(r.url); } }, icon('link')) : null));
    });
    body.appendChild(card);
  });
  body.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: exportHistCSV }, icon('download'), 'CSV export'));
}
function drawServerHistory(body, q) {
  clear(body);
  if (!online()) { body.appendChild(h('div', { class: 'empty' }, 'Server history ke liye internet chahiye')); return; }
  body.appendChild(h('div', { class: 'sk', style: { height: '60px', marginBottom: '8px' } }));
  body.appendChild(h('div', { class: 'sk', style: { height: '60px' } }));
  api('listRecentOrders', 80, isAdmin()).then(function (r) {
    clear(body);
    if (!r.ok) { body.appendChild(h('div', { class: 'empty' }, r.error)); return; }
    q = (q || '').toLowerCase().trim();
    var list = r.orders.filter(function (o) { return !q || [o.doc, o.party, o.packer].join(' ').toLowerCase().indexOf(q) >= 0; });
    if (!list.length) { body.appendChild(h('div', { class: 'empty' }, 'Kuch nahi mila')); return; }
    list.forEach(function (o) {
      body.appendChild(h('button', { class: 'list-row', style: { width: '100%', textAlign: 'left' }, onclick: function () { serverOrderSheet(o); } },
        h('div', { class: 'ri' }, icon('box')),
        h('div', { class: 'm' }, h('div', { class: 't' }, o.doc + (o.party ? ' · ' + o.party : '')), h('div', { class: 's' }, o.packer + ' · ' + o.date)),
        h('span', { class: 'badge b-brand' }, o.photos + ' 📷')));
    });
  });
}
function serverOrderSheet(o) {
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, o.doc));
    sh.appendChild(h('div', { class: 'sh-sub' }, [o.party, o.packer, o.date, o.photos + ' photos'].filter(Boolean).join(' · ')));
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      closeSheet(); busy('Folder khul raha hai…');
      api('getDocFolderUrl', o.doc).then(function (r) { unbusy(); if (r.ok) openUrl(r.url); else toast(r.error, true); });
    } }, icon('folder'), 'Drive folder kholo'));
    sh.appendChild(h('button', { class: 'btn btn-g', onclick: function () { closeSheet(); qrSticker(o.doc); } }, icon('qr'), 'QR Sticker'));
    sh.appendChild(h('button', { class: 'btn btn-g', onclick: function () { closeSheet(); setDoc(o.doc); go('capture'); } }, icon('camera'), 'Is order me photo jodo'));
    if (isAdmin()) sh.appendChild(h('button', { class: 'btn btn-soft', onclick: function () { closeSheet(); S.lookupDoc = o.doc; go('lookup'); } }, icon('search'), 'Lookup & PDF'));
  });
}
function exportHistCSV() {
  var rows = [['Doc', 'Party', 'Label', 'File', 'By', 'Time', 'Storage', 'Link']];
  S.hist.forEach(function (r) { rows.push([r.doc || r.courier, r.party, r.label, r.filename, r.by, new Date(r.at).toLocaleString(), r.storage, r.url]); });
  var csv = rows.map(function (r) { return r.map(function (c) { var s = String(c == null ? '' : c); return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
  downloadBlob(new Blob([csv], { type: 'text/csv' }), 'PackProof_History_' + todayISO() + '.csv');
}
