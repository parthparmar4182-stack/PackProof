/* =====================================================================
 *  PACK  —  DOC → every SKU verified (scan + qty) → box photos → Done
 *  Nothing can be marked Done until every SKU matches the DATA sheet
 *  exactly. The server checks the same thing again before writing.
 * ===================================================================== */
SCR.pack = {
  build: function (el) {
    el.appendChild(topbar('Pack', null, function () { go('home', null, true); },
      h('button', { class: 'ib', 'aria-label': 'Scan', onclick: function () { packScan(); } }, icon('qr'))));
    el.appendChild(h('div', { id: 'pk-body' }));
  },
  show: function (el, p) {
    if (p && p.doc) startPack(p.doc);
    else renderPack();
  },
  onJobs: function () { var p = pk(); if (!p) return; if (p.step === 'box') renderPackBox(); else if (p.step === 'done') renderPack(); }
};
function pk() { return S.ui.pk || null; }
function startPack(doc) {
  doc = canonDoc(doc);
  var cur = pk();
  if (cur && cur.doc === doc) { renderPack(); return; }
  if (cur && cur.doc && packTouched(cur) && cur.doc !== doc) {
    confirmBox(cur.doc + ' adhura hai', 'Uski counting chhod kar ' + doc + ' shuru karein? Purani counting mit jayegi.', 'Haan, naya DOC', true).then(function (y) {
      if (!y) { renderPack(); return; }
      S.ui.pk = null; saveUI(); startPack(doc);
    });
    return;
  }
  S.ui.pk = { doc: doc, counts: {}, boxes: 1, step: 'verify', startedAt: Date.now() };
  saveUI();
  renderPack();
}
function packTouched(p) { return Object.keys(p.counts || {}).length > 0 || p.step === 'box'; }

/* ---------- main render ---------- */
function renderPack() {
  var b = clear($('pk-body'));
  var p = pk();
  if (!p || !p.doc) { renderPackPicker(b); return; }
  if (p.step === 'done') { renderPackDone(b); return; }
  var found = pendingOrder(p.doc);
  if (found) { drawPackOrder(b, p, found.order); return; }
  b.appendChild(h('div', { class: 'pk-load' }, h('div', { class: 'spin' }), h('div', null, p.doc + ' dhoondh rahe hain…')));
  findPackDoc(p.doc).then(function (r) {
    if (!pk() || pk().doc !== p.doc || S.screen !== 'pack') return;
    clear(b);
    if (r.order) { drawPackOrder(b, p, r.order); return; }
    var msg = r.packed ? ['✅ ' + p.doc + ' pehle hi pack ho chuka hai', 'PI sheet me iska PACKING = Done hai. Dobara pack mat karo.', 'ok'] :
      r.offline ? ['Internet nahi hai', p.doc + ' phone ki list me nahi hai. Internet aate hi dobara try karo.', 'warn'] :
      r.error ? ['Error', r.error, 'err'] : ['❌ ' + p.doc + ' DATA sheet me nahi mila', 'Number dobara check karo. Galat DOC pack mat karo.', 'err'];
    b.appendChild(h('div', { class: 'pk-miss ' + msg[2] + ' pop' }, h('div', { class: 'pk-miss-t' }, msg[0]), h('div', null, msg[1])));
    if (!r.packed) { beep('err'); vib([60, 40, 60]); }
    b.appendChild(h('button', { class: 'btn btn-p', onclick: function () { S.ui.pk = null; saveUI(); renderPack(); } }, icon('search'), 'Doosra DOC'));
  });
}
function renderPackPicker(b) {
  var di = docInput(function (doc) { if (doc && pendingOrder(doc)) startPack(doc); });
  b.appendChild(h('div', { class: 'pk-pick pop' },
    h('div', { class: 'pk-pick-t' }, 'DOC number daalo'),
    h('div', { class: 'pk-pick-s' }, 'Ya DOC ka barcode scan karo — order turant khulega'),
    di.el,
    h('button', { class: 'btn btn-p', onclick: function () { var v = di.el.querySelector('input').value.trim(); if (!v) { toast('DOC number daalo', true); return; } startPack(/^\d+$/.test(v) ? S.settings.docPrefix + v : v); } }, icon('box'), 'Pack shuru karo')));
  var list = pendingList().slice(0, 8);
  if (list.length) {
    b.appendChild(h('div', { class: 'sec' }, 'Sabse purane pending'));
    var l = h('div', { class: 'stagger' });
    list.forEach(function (o) { l.appendChild(pendRow(o)); });
    b.appendChild(l);
  }
  setTimeout(function () { di.focus(); }, 250);
}

/* ---------- the order: one card per SKU ---------- */
function packLines(order) {
  return order.l.map(function (x) { return { sku: String(x[0]).toUpperCase(), need: Number(x[1]) || 0, name: x[2] || '' }; });
}
function lineCount(p, sku) { return (p.counts[sku] && p.counts[sku].q) || 0; }
function packProgress(p, order) {
  var lines = packLines(order), doneL = 0, need = 0, got = 0;
  lines.forEach(function (l) { var c = lineCount(p, l.sku); need += l.need; got += Math.min(c, l.need); if (c === l.need) doneL++; });
  return { lines: lines.length, doneL: doneL, need: need, got: got, all: doneL === lines.length && lines.length > 0 };
}
function familyClash(order) {
  var fams = {};
  packLines(order).forEach(function (l) { var sp = skuParts(l.sku); (fams[sp.fam] = fams[sp.fam] || []).push(l.sku); });
  var out = {};
  Object.keys(fams).forEach(function (f) { if (fams[f].length > 1) fams[f].forEach(function (s) { out[s] = fams[f]; }); });
  return out;
}
function drawPackOrder(b, p, order) {
  var pr = packProgress(p, order);
  if (p.step === 'box' && !pr.all) { p.step = 'verify'; saveUI(); }
  var ring = progressRing();
  var hero = h('div', { class: 'pk-hero pop' },
    h('div', { class: 'pk-hero-l' },
      h('div', { class: 'pk-party' }, order.p || p.doc),
      h('div', { class: 'pk-doc' }, p.doc, order.d ? h('span', null, ' · ' + order.d + (order.t ? ' ' + order.t : '')) : null),
      h('div', { class: 'pk-chips' },
        h('span', { class: 'badge ' + ((order.a || 0) >= 2 ? 'b-err' : (order.a || 0) === 1 ? 'b-warn' : 'b-ok') }, (order.a || 0) === 0 ? 'Aaj ka' : order.a + ' din purana'),
        h('span', { class: 'badge b-mute' }, pr.lines + ' SKU · ' + fmtQty(pr.need) + ' pcs'))),
    h('div', { class: 'ringwrap sm' }, ring, h('div', { class: 'ring-c' }, h('b', null, pr.doneL + '/' + pr.lines), h('small', null, 'SKU'))));
  b.appendChild(hero);
  requestAnimationFrame(function () { setRing(ring, pr.lines ? pr.doneL / pr.lines : 0); });
  b.appendChild(h('div', { class: 'pk-bar' }, h('i', { style: { width: (pr.need ? Math.round(pr.got / pr.need * 100) : 0) + '%' } }),
    h('span', null, fmtQty(pr.got) + ' / ' + fmtQty(pr.need) + ' pcs')));
  if (p.step === 'box') { b.appendChild(h('div', { id: 'pk-box' })); renderPackBox(); return; }
  // scan bar: camera + field for USB / Bluetooth scanners
  var sin = h('input', { class: 'pk-scan-in', inputmode: 'numeric', placeholder: 'EAN scan / type karo', autocomplete: 'off', enterkeyhint: 'go' });
  sin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var v = sin.value.trim(); sin.value = ''; if (v) onPackCode(v); } });
  b.appendChild(h('div', { class: 'pk-scan' },
    h('button', { class: 'pk-scan-btn', onclick: function () { packScan(); } }, icon('qr'), h('b', null, 'Scan karo')), sin));
  var clash = familyClash(order);
  if (Object.keys(clash).length) {
    var sizes = {};
    Object.keys(clash).forEach(function (s) { var sp = skuParts(s); (sizes[sp.fam] = sizes[sp.fam] || []).push(sp.size); });
    b.appendChild(h('div', { class: 'banner warn pk-clash' }, icon('alert', 'ico'), h('div', null, h('b', null, 'Dhyan do: ek hi product ke alag size'),
      h('div', null, Object.keys(sizes).map(function (f) { return sizes[f].join(' / '); }).join(' · ') + ' — size zaroor match karo'))));
  }
  var lines = packLines(order);
  var pend = lines.filter(function (l) { return lineCount(p, l.sku) !== l.need; }), done = lines.filter(function (l) { return lineCount(p, l.sku) === l.need; });
  var wrap = h('div', { class: 'pk-lines stagger' });
  pend.concat(done).forEach(function (l) { wrap.appendChild(lineCard(p, order, l, clash)); });
  b.appendChild(wrap);
  b.appendChild(h('button', { class: 'btn ' + (pr.all ? 'btn-p glow' : 'btn-g'), disabled: !pr.all, onclick: function () {
    if (!packProgress(pk(), order).all) return;
    pk().step = 'box'; saveUI(); beep('done'); vib([15, 40, 15]); renderPack();
  } }, icon('check'), pr.all ? 'Sab SKU sahi — Box photo par chalo' : (pr.lines - pr.doneL) + ' SKU baaki hain'));
  b.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () {
    confirmBox('Counting reset?', p.doc + ' ki saari counting mit jayegi.', 'Reset', true).then(function (y) { if (y) { pk().counts = {}; saveUI(); renderPack(); } });
  } }, icon('refresh'), 'Counting reset'));
}
function lineCard(p, order, l, clash) {
  var c = lineCount(p, l.sku), st = c === l.need ? 'ok' : c > l.need ? 'over' : c > 0 ? 'part' : 'todo';
  var sp = skuParts(l.sku), prod = product(l.sku);
  var name = (prod && prod.name) || l.name || l.sku;
  var card = h('button', { class: 'pk-line ' + st + (clash[l.sku] ? ' clash' : ''), 'data-sku': l.sku, onclick: function () { tapLine(l.sku); } },
    prodThumb(l.sku, 58),
    h('div', { class: 'pk-l-m' },
      h('div', { class: 'pk-l-n' }, name),
      h('div', { class: 'pk-l-s' }, h('span', { class: 'mono' }, sp.fam.replace(/_/g, ' ')), sp.size ? h('b', { class: 'size' }, sp.size) : null),
      caseText(l.sku, l.need) ? h('div', { class: 'pk-l-c' }, caseText(l.sku, l.need)) : null,
      !prod ? h('div', { class: 'pk-l-w' }, '⚠ Product master me nahi hai') : null,
      h('div', { class: 'pk-l-bar' }, h('i', { style: { width: Math.min(100, l.need ? c / l.need * 100 : 0) + '%' } }))),
    h('div', { class: 'pk-l-q' }, st === 'ok' ? h('div', { class: 'pk-tick' }, icon('check')) : null,
      h('b', null, fmtQty(c)), h('small', null, '/ ' + fmtQty(l.need))));
  return card;
}

/* ---------- tap a SKU / scan a barcode ---------- */
function tapLine(sku) {
  var p = pk(); if (!p) return;
  var o = pendingOrder(p.doc); if (!o) return;
  var l = packLines(o.order).filter(function (x) { return x.sku === sku; })[0]; if (!l) return;
  if (lineCount(p, sku) >= l.need) { packErr('Ye SKU poora ho chuka', sku + ' — ' + fmtQty(l.need) + ' pcs already count ho gaye. Zyada mat daalo.'); return; }
  if (S.settings.requireScan && eanOf(sku) && !isAdmin()) { packErr('Pehle product scan karo', 'Is SKU ka barcode scan karna zaroori hai.'); return; }
  var clash = familyClash(o.order)[sku];
  if (clash) sizeCheck(sku, clash, function () { qtySheet(sku, l, false); });
  else qtySheet(sku, l, false);
}
function onPackCode(code) {
  code = String(code || '').replace(/\s+/g, '');
  var p = pk();
  // A DOC barcode / number scanned on the picker opens that DOC.
  if (!p || !p.doc || /[A-Za-z]/.test(code) && /PI|DOC/i.test(code)) { startPack(code); return; }
  var o = pendingOrder(p.doc); if (!o) return;
  var sku = eanMap()[code.replace(/\D/g, '')] || (product(code) ? code.toUpperCase() : '');
  if (!sku) { packErr('Barcode nahi pehchana', code + ' kisi product ka EAN nahi hai. Admin ko batao.'); return; }
  var l = packLines(o.order).filter(function (x) { return x.sku === sku; })[0];
  if (!l) { packErr('GALAT PRODUCT!', ((product(sku) || {}).name || sku) + ' is DOC me nahi hai. Box me mat daalo.', sku); return; }
  if (lineCount(p, sku) >= l.need) { packErr('Ye SKU poora ho chuka', l.sku + ' ke ' + fmtQty(l.need) + ' pcs ho gaye. Extra mat daalo.', sku); return; }
  beep('ok'); vib(20);
  flashLine(sku);
  qtySheet(sku, l, true);
}
function flashLine(sku) {
  var el = document.querySelector('.pk-line[data-sku="' + sku + '"]');
  if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
}
// Two sizes of the same product in one DOC: packer must pick the size in hand.
function sizeCheck(sku, fam, then) {
  var right = skuParts(sku).size;
  var opts = fam.map(function (s) { return skuParts(s).size; }).sort(function () { return Math.random() - .5; });
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'Haath me kaunsa size hai?'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Is DOC me ' + opts.join(' aur ') + ' dono hain. Pack pe likha size dekh kar chuno.'));
    var row = h('div', { class: 'pk-sizes' });
    opts.forEach(function (sz) {
      row.appendChild(h('button', { class: 'pk-size', onclick: function () {
        if (sz === right) { closeSheet(); vib(12); setTimeout(then, 180); }
        else { closeSheet(); packErr('Size galat!', 'Aapne ' + sz + ' chuna, ye card ' + right + ' ka hai. Sahi product uthao.', sku); }
      } }, sz));
    });
    sh.appendChild(row);
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Cancel'));
  });
}
function qtySheet(sku, l, scanned) {
  var p = pk(), have = lineCount(p, sku), left = l.need - have, prod = product(sku), sp = skuParts(sku);
  var val = '';
  openSheet(function (sh) {
    var disp = h('div', { class: 'np-v' }, '0');
    var msg = h('div', { class: 'np-msg' }, left === l.need ? 'Pura ' + fmtQty(l.need) + ' pcs ek saath ya thoda-thoda' : fmtQty(left) + ' pcs baaki');
    function upd() { disp.textContent = val || '0'; disp.classList.toggle('over', (parseInt(val, 10) || 0) > left); }
    function key(k) {
      vib(6);
      if (k === '⌫') val = val.slice(0, -1);
      else if (k === 'C') val = '';
      else if (val.length < 5) val = (val + k).replace(/^0+/, '');
      upd();
    }
    sh.appendChild(h('div', { class: 'np-head' }, prodThumb(sku, 86),
      h('div', null, h('div', { class: 'np-n' }, (prod && prod.name) || l.name || sku), h('div', { class: 'np-s' }, sku.replace(/_/g, ' '), sp.size ? h('b', { class: 'size big' }, sp.size) : null),
        h('div', { class: 'np-tags' }, scanned ? h('span', { class: 'badge b-ok' }, '✔ Scan match') : h('span', { class: 'badge b-warn' }, 'Manual'),
          h('span', { class: 'badge b-mute' }, 'Chahiye ' + fmtQty(l.need)), have ? h('span', { class: 'badge b-brand' }, 'Ho gaye ' + fmtQty(have)) : null))));
    if (caseText(sku, left)) sh.appendChild(h('div', { class: 'np-case' }, '📦 ' + caseText(sku, left)));
    sh.appendChild(disp); sh.appendChild(msg);
    var pad = h('div', { class: 'np' });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].forEach(function (k) { pad.appendChild(h('button', { onclick: function () { key(k); } }, k)); });
    sh.appendChild(pad);
    var cs = prod && prod.case;
    var quick = h('div', { class: 'np-quick' });
    if (cs && cs <= left) quick.appendChild(h('button', { class: 'chip', onclick: function () { val = String((parseInt(val, 10) || 0) + cs); upd(); } }, '+1 case (' + cs + ')'));
    sh.appendChild(quick);
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      var n = parseInt(val, 10) || 0;
      if (n <= 0) { disp.classList.remove('shake'); void disp.offsetWidth; disp.classList.add('shake'); beep('err'); return; }
      if (n > left) { msg.textContent = '❌ Zyada! Sirf ' + fmtQty(left) + ' pcs chahiye. Dobara gino.'; msg.className = 'np-msg err'; disp.classList.remove('shake'); void disp.offsetWidth; disp.classList.add('shake'); beep('err'); vib([60, 40, 60]); return; }
      var c = p.counts[sku] || { q: 0, scans: 0, manual: false };
      c.q += n; if (scanned) c.scans++; else c.manual = true;
      p.counts[sku] = c; saveUI();
      closeSheet();
      var full = c.q === l.need;
      beep(full ? 'done' : 'ok'); vib(full ? [12, 30, 12] : 15);
      toast(full ? '✅ ' + (sp.size || sku) + ' poora — ' + fmtQty(l.need) + ' pcs' : fmtQty(l.need - c.q) + ' pcs aur chahiye');
      renderPack(); if (full) setTimeout(function () { flashLine(sku); }, 80);
      var o = pendingOrder(p.doc); if (o && packProgress(p, o.order).all) { confetti(); }
    } }, icon('check'), 'Add karo'));
  });
}
function packErr(title, sub, sku) {
  beep('err'); vib([90, 50, 90]);
  var ov = h('div', { class: 'pk-err' }, h('div', { class: 'pk-err-c' }, sku ? prodThumb(sku, 96) : h('div', { class: 'pk-err-i' }, '✋'),
    h('div', { class: 'pk-err-t' }, title), h('div', { class: 'pk-err-s' }, sub), h('button', { class: 'btn', onclick: function () { ov.classList.add('out'); setTimeout(function () { ov.remove(); }, 250); } }, 'Samajh gaya')));
  document.body.appendChild(ov);
}

/* ---------- camera barcode scanner ---------- */
var SCAN = { stream: null, det: null, raf: 0, zx: null, last: '', lastAt: 0 };
function packScan() {
  if (!camSupported()) { toast('Camera nahi mila — EAN type karo', true); return; }
  var ov = h('div', { class: 'scan-ov', id: 'scan-ov' },
    h('video', { id: 'scan-v', playsinline: true, autoplay: true, muted: true }),
    h('div', { class: 'scan-frame' }, h('i', { class: 'scan-laser' })),
    h('div', { class: 'scan-top' }, h('button', { class: 'cam-b', onclick: closeScan }, icon('x')), h('div', { class: 'cam-tt' }, h('b', null, pk() && pk().doc ? pk().doc : 'DOC / product scan'), h('small', null, 'Barcode ko frame ke beech rakho'))),
    h('div', { class: 'scan-msg', id: 'scan-msg' }, ''));
  document.body.appendChild(ov);
  var v = $('scan-v');
  navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } }).then(function (st) {
    SCAN.stream = st; v.srcObject = st; return v.play().catch(function () {});
  }).then(function () {
    if ('BarcodeDetector' in window) {
      SCAN.det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'] });
      var tick = function () {
        if (!SCAN.stream) return;
        SCAN.det.detect(v).then(function (codes) { if (codes && codes.length) gotScan(codes[0].rawValue); }).catch(function () {}).then(function () { SCAN.raf = setTimeout(tick, 120); });
      };
      tick();
    } else {
      loadScript('https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js').then(function () {
        if (!SCAN.stream || !window.ZXing) return;
        var r = SCAN.zx = new window.ZXing.BrowserMultiFormatReader();
        r.decodeFromStream(SCAN.stream, v, function (res) { if (res) gotScan(res.getText()); });
      }).catch(function (e) { $('scan-msg').textContent = e.message; });
    }
  }).catch(function () { closeScan(); toast('Camera allow nahi hua — EAN type karo', true); });
}
function gotScan(code) {
  if (code === SCAN.last && Date.now() - SCAN.lastAt < 2500) return; // same barcode still in view
  SCAN.last = code; SCAN.lastAt = Date.now();
  closeScan();
  onPackCode(code);
}
function closeScan() {
  clearTimeout(SCAN.raf);
  try { if (SCAN.zx) SCAN.zx.reset(); } catch (e) {}
  SCAN.zx = null;
  if (SCAN.stream) { SCAN.stream.getTracks().forEach(function (t) { t.stop(); }); SCAN.stream = null; }
  var ov = $('scan-ov'); if (ov) ov.remove();
}
// USB / Bluetooth barcode guns type digits very fast and press Enter.
(function () {
  var buf = '', t0 = 0;
  document.addEventListener('keydown', function (e) {
    if (S.screen !== 'pack') return;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    var now = Date.now();
    if (now - t0 > 80) buf = '';
    t0 = now;
    if (e.key === 'Enter') { if (buf.length >= 6) { e.preventDefault(); onPackCode(buf); } buf = ''; return; }
    if (e.key && e.key.length === 1) buf += e.key;
  });
})();

/* ---------- step 2: boxes + photos ---------- */
function packPhotos(p) {
  return S.jobs.filter(function (j) { return j.kind === 'doc' && j.group === 'pack' && j.doc === p.doc && j.createdAt >= (p.startedAt || 0); })
    .sort(function (a, b) { return (a.boxNo || 0) - (b.boxNo || 0); });
}
function renderPackBox() {
  var w = $('pk-box'); if (!w) return;
  var p = pk(); clear(w);
  var ph = packPhotos(p), need = p.boxes || 1;
  var sv = h('div', { class: 'sv' }, pad2(need));
  w.appendChild(h('div', { class: 'pk-step pop' }, h('div', { class: 'pk-step-t' }, '✅ Saare SKU verify ho gaye'), h('div', { class: 'pk-step-s' }, 'Ab box seal karo aur har box ki photo lo')));
  w.appendChild(h('div', { class: 'stepper' },
    h('div', { class: 'sl' }, 'Kitne box?', h('small', null, 'Har box ki 1 photo chahiye')),
    h('button', { onclick: function () { p.boxes = Math.max(1, need - 1); saveUI(); renderPackBox(); } }, '−'), sv,
    h('button', { onclick: function () { p.boxes = need + 1; saveUI(); renderPackBox(); } }, '+')));
  var grid = h('div', { class: 'pk-photos' });
  for (var i = 1; i <= Math.max(need, ph.length); i++) {
    var j = ph.filter(function (x) { return x.boxNo === i; })[0];
    grid.appendChild(j ? h('div', { class: 'pk-ph ' + (j.status === 'done' ? 'up' : '') }, h('img', { src: thumbURL(j) }), h('span', null, 'BOX ' + i), j.status === 'done' ? h('i', null, '☁') : null)
      : h('div', { class: 'pk-ph empty' }, h('span', null, 'BOX ' + i)));
  }
  w.appendChild(grid);
  var have = ph.length;
  w.appendChild(h('button', { class: 'capbig', onclick: function () { packShoot(); } }, h('div', { class: 'cc' }, icon('camera')),
    h('b', null, have < need ? 'BOX ' + (have + 1) + ' ki photo lo' : 'Aur photo'), h('small', null, have + ' / ' + need + ' photo')));
  w.appendChild(h('button', { class: 'btn ' + (have >= need ? 'btn-p glow' : 'btn-g'), disabled: have < need, onclick: finishPack }, icon('check'),
    have >= need ? p.doc + ' — Packing Complete' : (need - have) + ' photo baaki'));
  w.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { p.step = 'verify'; saveUI(); renderPack(); } }, icon('back'), 'SKU list par wapas'));
}
function packShoot() {
  var p = pk(), o = pendingOrder(p.doc), party = o ? o.order.p : '';
  var next = function () { return packPhotos(p).length + 1; };
  var opened = openCamera({ mode: 'multi', title: p.doc, sub: 'BOX ' + next() + (party ? ' · ' + party : ''),
    onShot: function (blob) {
      var n = next();
      return handleFile(blob, { mode: 'packbox', doc: p.doc, type: 'box', label: 'BOX ' + n, boxNo: n, filename: 'BOX-' + n, party: party })
        .then(function (job) { if (job) { patchJob(job.id, { status: 'queued' }).then(refreshJobs).then(function () { Outbox.kick(); }); } return { tag: 'BOX ' + n, sub: 'BOX ' + (n + 1) + ' (ya Done dabao)' }; });
    },
    onDone: function () { if (packPhotos(p).length > p.boxes) { p.boxes = packPhotos(p).length; saveUI(); } renderPack(); },
    fallback: function () { camHelp(packShoot); } });
  if (!opened) camHelp(packShoot);
}
function finishPack() {
  var p = pk(), o = pendingOrder(p.doc);
  if (!o) { toast('Order list me nahi mila — refresh karo', true); return; }
  if (!packProgress(p, o.order).all) { p.step = 'verify'; saveUI(); renderPack(); return; }
  var ph = packPhotos(p).length;
  if (ph < (p.boxes || 1)) { toast('Har box ki photo lo', true); return; }
  var u = me() || {};
  var lines = packLines(o.order).map(function (l) { var c = p.counts[l.sku] || {}; return { sku: l.sku, qty: c.q || 0, scans: c.scans || 0, manual: !!c.manual }; });
  var job = { id: 'p' + uid(), kind: 'pack', group: 'pack', status: 'queued', doc: p.doc, party: o.order.p || '', label: 'PACK ✓', lines: lines,
    boxes: p.boxes || 1, photos: ph, userId: u.id, userName: u.name, token: S.sess && S.sess.token, createdAt: Date.now() };
  DB.put(job).then(refreshJobs).then(function () {
    Outbox.kick();
    S.packDone[p.doc] = { at: Date.now(), by: u.name }; ls.set('pp4_packdone', S.packDone);
    p.step = 'done'; p.doneAt = Date.now(); saveUI();
    beep('done'); vib([20, 50, 20, 50, 40]); confetti(true);
    renderPack();
  });
}
function renderPackDone(b) {
  var p = pk();
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 112 112'); svg.setAttribute('class', 'okc');
  svg.innerHTML = '<circle cx="56" cy="56" r="52"/><path d="M36 58l14 14 27-30"/>';
  var j = S.jobs.filter(function (x) { return x.kind === 'pack' && x.doc === p.doc; }).pop();
  var st = !j ? 'Sync ho raha hai…' : j.status === 'done' ? 'PI sheet me Done likh diya ✓' : j.status === 'error' ? '❌ ' + (j.error || 'Server ne mana kiya') : online() ? 'Sheet me likh rahe hain…' : 'Internet aate hi sheet me likhega';
  b.appendChild(h('div', { class: 'okwrap pop' }, svg, h('div', { class: 'okt' }, p.doc + ' packed!'), h('div', { class: 'oks' }, st)));
  var s = packStats();
  b.appendChild(h('div', { class: 'pk-after' }, h('div', null, h('b', null, s.pendingDocs), h('small', null, 'DOC pending')), h('div', null, h('b', null, fmtQty(s.pendingQty)), h('small', null, 'pcs pending')),
    h('div', null, h('b', null, s.packedTodayDocs), h('small', null, 'aaj packed'))));
  b.appendChild(h('button', { class: 'btn btn-p', onclick: function () { S.ui.pk = null; saveUI(); renderPack(); } }, icon('box'), 'Agla DOC'));
  b.appendChild(h('button', { class: 'btn btn-g', onclick: function () { S.ui.pk = null; saveUI(); go('home'); } }, icon('home'), 'Home'));
}
