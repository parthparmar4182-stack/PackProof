/* =====================================================================
 *  ADMIN: ORDER LOOKUP + PDF
 * ===================================================================== */
SCR.lookup = {
  build: function (el) {
    el.appendChild(topbar('Order Lookup', 'Photos + PDF proof', 'admin'));
    var di = docInput(function (doc) { if (doc && doc.replace(/\D/g, '').length >= 3) doLookup(doc); });
    el._di = di;
    el.appendChild(di.el);
    el.appendChild(h('div', { id: 'lk-body' }));
  },
  show: function (el) {
    el._di.set(S.lookupDoc || '');
    if (S.lookupDoc) doLookup(S.lookupDoc); else lookupRecent();
  }
};
function lookupRecent() {
  var b = clear($('lk-body'));
  b.appendChild(h('div', { class: 'sec' }, 'Recent Orders'));
  var w = h('div'); b.appendChild(w);
  w.appendChild(h('div', { class: 'sk', style: { height: '60px' } }));
  api('listRecentOrders', 20, true).then(function (r) {
    clear(w);
    if (!r.ok || !r.orders.length) { w.appendChild(h('div', { class: 'empty' }, (r && r.error) || 'Abhi koi order nahi')); return; }
    r.orders.forEach(function (o) {
      w.appendChild(h('button', { class: 'list-row', style: { width: '100%', textAlign: 'left' }, onclick: function () { $('scr-lookup')._di.set(o.doc); doLookup(o.doc); } },
        h('div', { class: 'ri' }, icon('box')), h('div', { class: 'm' }, h('div', { class: 't' }, o.doc + (o.party ? ' · ' + o.party : '')), h('div', { class: 's' }, o.packer + ' · ' + o.date)),
        h('span', { class: 'badge b-brand' }, o.photos + ' 📷')));
    });
  });
}
function doLookup(doc) {
  S.lookupDoc = doc;
  var b = clear($('lk-body'));
  b.appendChild(h('div', { class: 'sk', style: { height: '100px', marginBottom: '10px' } }));
  b.appendChild(h('div', { class: 'thgrid' }, [1, 2, 3].map(function () { return h('div', { class: 'sk', style: { aspectRatio: '1' } }); })));
  api('lookupOrder', doc).then(function (r) {
    clear(b);
    if (!r.ok) { b.appendChild(h('div', { class: 'empty' }, r.error)); return; }
    if (!r.found) { b.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '🔍'), (r.docNo || doc) + ' ka koi record nahi mila')); return; }
    var w = h('div'); b.appendChild(w);
    drawOrder(w, r.docNo, { found: true, party: r.party, items: r.items, totalQty: r.totalQty, status: r.status, uploaded: { count: r.count, boxes: [] } }, false);
    b.appendChild(h('div', { class: 'card flat' }, h('dl', { class: 'kv', style: { margin: 0 } },
      h('dt', null, 'Photos'), h('dd', null, r.count), h('dt', null, 'Last by'), h('dd', null, r.packer || '—'), h('dt', null, 'Last at'), h('dd', null, r.date || '—'),
      h('dt', null, 'Storage'), h('dd', null, r.storage || '—'))));
    b.appendChild(h('button', { class: 'btn btn-p', onclick: function () { makePdf(r.docNo, this); } }, icon('file'), 'PDF Proof banao'));
    b.appendChild(h('div', { class: 'row', style: { marginBottom: '14px' } },
      r.folderUrl ? h('button', { class: 'btn btn-g btn-sm', onclick: function () { openUrl(r.folderUrl); } }, icon('folder'), 'Drive folder') : null,
      h('button', { class: 'btn btn-g btn-sm', onclick: function () { qrSticker(r.docNo); } }, icon('qr'), 'QR')));
    var g = h('div', { class: 'thgrid' });
    r.photos.forEach(function (p) {
      g.appendChild(h('button', { class: 'thb', onclick: function () { openUrl(p.url); } }, h('img', { src: p.thumb, loading: 'lazy', referrerpolicy: 'no-referrer' }), h('span', null, p.name)));
    });
    b.appendChild(g);
  });
}
function makePdf(doc, btn) {
  btn.disabled = true; var old = btn.innerHTML; btn.textContent = 'PDF ban raha hai…';
  Promise.all([loadScript('https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'), api('getOrderImagesForPdf', doc)]).then(function (a) {
    var r = a[1];
    if (!r.ok) throw new Error(r.error);
    var pdf = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
    var W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), m = 36;
    pdf.setFillColor(31, 163, 138); pdf.rect(0, 0, W, 8, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(22); pdf.setTextColor(35, 31, 28); pdf.text('Packing Proof Report', m, m + 30);
    pdf.setFontSize(14); pdf.setTextColor(31, 163, 138); pdf.text(r.docNo + (r.party ? '  ·  ' + r.party : ''), m, m + 56);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(11); pdf.setTextColor(90, 100, 97);
    pdf.text('Photos: ' + r.images.length + '    Generated: ' + new Date().toLocaleString('en-IN') + '    By: ' + me().name, m, m + 76);
    var y = m + 100;
    if (r.items && r.items.length) {
      pdf.setFont('helvetica', 'bold'); pdf.setTextColor(35, 31, 28); pdf.text('Order Items', m, y); y += 16;
      pdf.setFontSize(9.5);
      r.items.forEach(function (it) {
        if (y > H - m) { pdf.addPage(); y = m; }
        pdf.setFont('helvetica', 'normal'); pdf.setTextColor(35, 31, 28);
        pdf.text(pdf.splitTextToSize(String(it.product || it.sku), W - m * 2 - 170)[0], m, y);
        pdf.setTextColor(120, 130, 127); pdf.text(String(it.sku || ''), W - m - 150, y);
        pdf.setFont('helvetica', 'bold'); pdf.setTextColor(31, 163, 138); pdf.text(String(it.qty), W - m, y, { align: 'right' });
        y += 14;
      });
    }
    r.images.forEach(function (im, i) {
      pdf.addPage();
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(35, 31, 28);
      pdf.text(r.docNo + '  —  ' + im.name + '   (' + (i + 1) + '/' + r.images.length + ')', m, m);
      var pr = null; try { pr = pdf.getImageProperties(im.dataUrl); } catch (e) {}
      var iw = (pr && pr.width) || 1000, ih = (pr && pr.height) || 750, sc = Math.min((W - m * 2) / iw, (H - m * 2 - 20) / ih);
      try { pdf.addImage(im.dataUrl, (pr && pr.fileType) || 'JPEG', m, m + 14, iw * sc, ih * sc, undefined, 'FAST'); } catch (e) {}
    });
    pdf.save('PackProof_' + r.docNo + '.pdf');
    toast('✅ PDF download ho gaya');
  }).catch(function (e) { toast(e.message || 'PDF fail', true); }).then(function () { btn.disabled = false; btn.innerHTML = old; });
}
