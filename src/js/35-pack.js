/* =====================================================================
 *  PACK  —  DOC → every SKU verified (scan / tap + one-tap confirm, or
 *  swipe mode) → box checklist + photos → Done (+ summary image in Drive)
 *  Nothing can be marked Done until every SKU matches the DATA sheet
 *  exactly. The server checks the same thing again before writing.
 * ===================================================================== */
SCR.pack = {
  build: function (el) {
    el.appendChild(topbar('Pack', null, function () {
      // Back from the box step goes to the SKU list of the same DOC; otherwise Home. Nothing is lost (saved in S.ui).
      var p = pk(); if (p && p.step === 'box') { p.step = 'verify'; saveUI(); renderPack(); window.scrollTo(0, 0); return; }
      go('home', null, true);
    },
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
  if (deferRender(renderPack)) return;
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
  if (swipeOn() && pend.length) {
    b.appendChild(h('div', { class: 'pk-viewsw' },
      h('button', { class: p.view !== 'list' ? 'on' : '', onclick: function () { p.view = 'swipe'; saveUI(); renderPack(); } }, '🃏 Swipe'),
      h('button', { class: p.view === 'list' ? 'on' : '', onclick: function () { p.view = 'list'; saveUI(); renderPack(); } }, '☰ List')));
  }
  if (swipeOn() && p.view !== 'list' && pend.length) {
    b.appendChild(swipeDeck(p, order, pend, clash));
    if (done.length) b.appendChild(h('div', { class: 'sec' }, h('span', null, 'Box me daal diye'), h('span', { class: 'sec-n' }, done.length + '')));
    var dw = h('div', { class: 'pk-lines' });
    done.forEach(function (l) { dw.appendChild(lineCard(p, order, l, clash)); });
    b.appendChild(dw);
  } else {
    var wrap = h('div', { class: 'pk-lines stagger' });
    pend.concat(done).forEach(function (l) { wrap.appendChild(lineCard(p, order, l, clash)); });
    b.appendChild(wrap);
  }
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
      caseLine(l.sku, l.need),
      !prod ? h('div', { class: 'pk-l-w' }, '⚠ Product master me nahi hai — ', h('u', { onclick: function (e) { e.stopPropagation(); newSkuSheet({ sku: l.sku, name: l.name }); } }, 'photo / EAN add karo')) : null,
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
  if (lineCount(p, sku) >= l.need) { undoLine(sku, l); return; }
  if (S.settings.requireScan && eanOf(sku) && !isAdmin()) { packErr('Pehle product scan karo', 'Is SKU ka barcode scan karna zaroori hai.'); return; }
  var clash = familyClash(o.order)[sku];
  if (clash) sizeCheck(sku, clash, function () { confirmLine(sku, l, false); });
  else confirmLine(sku, l, false);
}
function onPackCode(code) {
  code = String(code || '').replace(/\s+/g, '');
  var p = pk();
  // A DOC barcode / number scanned on the picker opens that DOC.
  if (!p || !p.doc || /[A-Za-z]/.test(code) && /PI|DOC/i.test(code)) { startPack(code); return; }
  var o = pendingOrder(p.doc); if (!o) return;
  var sku = eanMap()[code.replace(/\D/g, '')] || (product(code) ? code.toUpperCase() : '');
  if (!sku) {
    var digits = code.replace(/\D/g, '');
    packErr('Barcode nahi pehchana', code + ' kisi product ka EAN nahi hai.', null,
      /^\d{8,14}$/.test(digits) ? ['Naya product add karo', function () { newSkuSheet({ ean: digits }); }] : null);
    return;
  }
  var l = packLines(o.order).filter(function (x) { return x.sku === sku; })[0];
  if (!l) { packErr('GALAT PRODUCT!', ((product(sku) || {}).name || sku) + ' is DOC me nahi hai. Box me mat daalo.', sku); return; }
  if (lineCount(p, sku) >= l.need) { packErr('Ye SKU poora ho chuka', l.sku + ' ke ' + fmtQty(l.need) + ' pcs ho gaye. Extra mat daalo.', sku); return; }
  beep('ok'); vib(20);
  if (swipeOn() && p.view !== 'list') { markLine(sku, l, true); return; } // swipe mode: the scan is the swipe
  flashLine(sku);
  confirmLine(sku, l, true);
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
// One tap: the sheet already knows the qty. Packer only confirms it is in the box.
function confirmLine(sku, l, scanned) {
  var p = pk(), prod = product(sku), sp = skuParts(sku), left = l.need - lineCount(p, sku);
  if (left <= 0) return;
  openSheet(function (sh) {
    var sh0 = sh; sh = h('div', { class: 'pk-conf' }); sh0.appendChild(sh);
    sh.appendChild(h('div', { class: 'pc-img' }, prodThumb(sku, 150), sp.size ? h('b', { class: 'size big' }, sp.size) : null));
    sh.appendChild(h('div', { class: 'pc-n' }, (prod && prod.name) || l.name || sku));
    sh.appendChild(h('div', { class: 'pc-s' }, sku.replace(/_/g, ' '),
      scanned ? h('span', { class: 'badge b-ok' }, '✔ Scan match') : null));
    sh.appendChild(h('div', { class: 'pc-q' }, h('b', null, fmtQty(left)), h('span', null, 'pcs box me daalo')));
    var cl = caseLine(sku, left, true); if (cl) sh.appendChild(cl);
    var ok = h('button', { class: 'btn btn-p glow pc-ok', onclick: function () { closeSheet(); markLine(sku, l, scanned); } }, icon('check'), fmtQty(left) + ' pcs pack kiye');
    sh.appendChild(ok);
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Abhi nahi'));
    setTimeout(function () { try { ok.focus(); } catch (e) {} }, 60); // a scanner gun's Enter confirms
  });
}
function markLine(sku, l, scanned) {
  var p = pk(); if (!p) return;
  var c = p.counts[sku] || { q: 0, scans: 0, manual: false };
  c.q = l.need; if (scanned) c.scans++; else c.manual = true;
  p.counts[sku] = c; saveUI();
  beep('ok'); vib(15);
  var sp = skuParts(sku);
  toast('✅ ' + (sp.size ? sp.size + ' · ' : '') + fmtQty(l.need) + ' pcs');
  renderPack(); setTimeout(function () { flashLine(sku); }, 80);
  var o = pendingOrder(p.doc);
  if (o && packProgress(p, o.order).all) { beep('done'); confetti(); }
}
function undoLine(sku, l) {
  openSheet(function (sh) {
    sh.appendChild(h('div', { class: 'np-head' }, prodThumb(sku, 70), h('div', null, h('div', { class: 'np-n' }, ((product(sku) || {}).name) || l.name || sku),
      h('div', { class: 'np-s' }, '✅ ' + fmtQty(l.need) + ' pcs pack ho gaye'))));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Galti se tick ho gaya? Isse wapas "baaki" kar do aur dobara check karo.'));
    sh.appendChild(h('button', { class: 'btn btn-g', onclick: function () { closeSheet(); var p = pk(); delete p.counts[sku]; saveUI(); renderPack(); } }, icon('refresh'), 'Wapas baaki karo'));
    sh.appendChild(h('button', { class: 'btn btn-p btn-sm', onclick: closeSheet }, 'Theek hai'));
  });
}
// "📦 2 case × 72  FULL CASE"  (+ which case to use when a SKU has two sizes)
function caseLine(sku, qty, big) {
  var pl = casePlan(sku, qty); if (!pl) return null;
  var cs = casesOf(sku), tip = null;
  if (pl.multi) tip = h('div', { class: 'cl-tip' }, cs.length + ' case size hain (' + cs.join(' / ') + ') — ' + (pl.n2 ? pl.c + ' aur ' + pl.c2 + ' dono' : pl.c + ' wala') + ' case use karo');
  return h('div', { class: 'cl' + (big ? ' big' : '') + (pl.full ? ' full' : '') },
    h('div', { class: 'cl-r' }, h('span', null, '📦 ' + caseText(sku, qty)), pl.full ? h('b', { class: 'cl-badge' }, 'FULL CASE') : null), tip);
}
function packErr(title, sub, sku, action) {
  beep('err'); vib([90, 50, 90]);
  var close = function () { ov.classList.add('out'); setTimeout(function () { ov.remove(); }, 250); };
  var ov = h('div', { class: 'pk-err' }, h('div', { class: 'pk-err-c' }, sku ? prodThumb(sku, 96) : h('div', { class: 'pk-err-i' }, '✋'),
    h('div', { class: 'pk-err-t' }, title), h('div', { class: 'pk-err-s' }, sub),
    action ? h('button', { class: 'btn btn-p', onclick: function () { close(); action[1](); } }, icon('plus'), action[0]) : null,
    h('button', { class: 'btn', onclick: close }, 'Samajh gaya')));
  document.body.appendChild(ov);
}

/* ---------- camera barcode scanner ---------- */
var SCAN = { stream: null, det: null, raf: 0, zx: null, last: '', lastAt: 0, on: null };
function packScan(handler) {
  SCAN.on = typeof handler === 'function' ? handler : null;
  if (!camSupported()) { toast('Camera nahi mila — EAN type karo', true); return; }
  var ov = h('div', { class: 'scan-ov', id: 'scan-ov' },
    h('video', { id: 'scan-v', playsinline: true, autoplay: true, muted: true }),
    h('div', { class: 'scan-frame' }, h('i', { class: 'scan-laser' })),
    h('div', { class: 'scan-top' }, h('button', { class: 'cam-b', onclick: closeScan }, icon('x')), h('div', { class: 'cam-tt' }, h('b', null, SCAN.on ? 'DOC scan' : pk() && pk().doc ? pk().doc : 'DOC / product scan'), h('small', null, 'Barcode ko frame ke beech rakho'))),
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
      loadScript('assets/vendor/zxing-library-0.21.3.min.js').then(function () {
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
  (SCAN.on || onPackCode)(code);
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
    if (S.screen !== 'pack' && S.screen !== 'dispatch') return;
    var a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    var now = Date.now();
    if (now - t0 > 80) buf = '';
    t0 = now;
    if (e.key === 'Enter') { if (buf.length >= 6) { e.preventDefault(); (S.screen === 'dispatch' ? onDispatchCode : onPackCode)(buf); } buf = ''; return; }
    if (e.key && e.key.length === 1) buf += e.key;
  });
})();

/* ---------- step 2: boxes + photos ---------- */
function packPhotos(p) {
  return S.jobs.filter(function (j) { return j.kind === 'doc' && j.group === 'pack' && j.doc === p.doc && j.createdAt >= (p.startedAt || 0); })
    .sort(function (a, b) { return (a.boxNo || 0) - (b.boxNo || 0); });
}
// Box step: how many boxes (type any number or −/+), then every box is
// either photographed OR, for a sealed full-case carton, swiped as
// "Full box — photo nahi" (optional). Checklist must be ticked.
function boxPhoto(p, n) { var l = packPhotos(p).filter(function (x) { return x.boxNo === n && x.type !== 'checklist'; }); return l[l.length - 1] || null; }
// Checklist photo (required before "Packing Complete").
function packChecklistPhoto(p) { var l = packPhotos(p).filter(function (x) { return x.type === 'checklist'; }); return l[l.length - 1] || null; }
function boxDone(p, n) { return !!(boxPhoto(p, n) || (p.full && p.full[n])); }
function nextPendingBox(p) { var need = p.boxes || 1; for (var i = 1; i <= need; i++) if (!boxDone(p, i)) return i; return need + 1; }
function setBoxes(p, n) {
  n = Math.max(1, Math.min(300, parseInt(n, 10) || 1));
  var maxPh = packPhotos(p).reduce(function (m, x) { return Math.max(m, x.boxNo || 0); }, 0);
  if (n < maxPh) { toast('BOX ' + maxPh + ' ki photo li ja chuki hai — kam se kam ' + maxPh + ' box', true); n = maxPh; }
  p.boxes = n;
  if (p.full) Object.keys(p.full).forEach(function (k) { if (+k > n) delete p.full[k]; });
  saveUI();
}
function renderPackBox() {
  var w = $('pk-box'); if (!w) return;
  if (deferRender(renderPackBox)) return;   // finger is on a slide: refresh after it
  var p = pk(); clear(w);
  p.full = p.full || {};
  var need = p.boxes || 1;
  w.appendChild(h('div', { class: 'pk-step pop' }, h('div', { class: 'pk-step-t' }, '✅ Saare SKU verify ho gaye'),
    h('div', { class: 'pk-step-s' }, 'Box seal karo. Har box ki photo lo — full case box ho to photo ki jagah swipe kar sakte ho')));
  // box count: type a number or use − / +
  var num = h('input', { class: 'bx-num', type: 'number', inputmode: 'numeric', min: '1', max: '300', value: String(need), 'aria-label': 'Kitne box' });
  num.addEventListener('focus', function () { num.select(); });
  num.addEventListener('change', function () { setBoxes(p, num.value); renderPackBox(); });
  num.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); num.blur(); } });
  w.appendChild(h('div', { class: 'stepper' },
    h('div', { class: 'sl' }, 'Kitne box?', h('small', null, 'Number type karo ya − / +')),
    h('button', { 'aria-label': 'Kam', onclick: function () { setBoxes(p, need - 1); renderPackBox(); } }, '−'), num,
    h('button', { 'aria-label': 'Zyada', onclick: function () { setBoxes(p, need + 1); renderPackBox(); } }, '+')));
  // Summary first (always on top, so it never goes down below a long list of boxes).
  var nPh = 0, nFull = 0, pending = [], fullList = [], phList = [];
  for (var i = 1; i <= need; i++) {
    var bj = boxPhoto(p, i);
    if (bj) { nPh++; phList.push({ n: i, j: bj }); } else if (p.full[i]) { nFull++; fullList.push(i); } else pending.push(i);
  }
  var pct = Math.round((nPh + nFull) / need * 100);
  w.appendChild(h('div', { class: 'bx-sum' + (pending.length ? '' : ' ok'), id: 'bx-sum' },
    h('div', { class: 'bx-sum-h' }, h('b', null, pending.length ? (nPh + nFull) + ' / ' + need + ' box ho gaye' : '✅ Saare ' + need + ' box ho gaye'),
      h('span', null, pending.length ? pending.length + ' baaki' : 'Ab checklist photo')),
    h('div', { class: 'bx-bar' }, h('i', { style: 'width:' + pct + '%' })),
    h('div', { class: 'bx-sum-c' },
      h('span', null, '📷 ' + nPh + ' photo'), h('span', null, '✓ ' + nFull + ' full box'), h('span', null, '⏳ ' + pending.length + ' baaki'))));
  var list = h('div', { class: 'bxl' });
  // Boxes with a photo: small thumbnails in one line.
  if (phList.length) {
    var strip = h('div', { class: 'bx-ph' });
    phList.forEach(function (x) {
      strip.appendChild(h('div', { class: 'bx-pt' }, h('img', { src: thumbURL(x.j), alt: '' }), h('b', null, 'BOX ' + x.n), h('small', null, x.j.status === 'done' ? '☁' : '⏳')));
    });
    list.appendChild(strip);
  }
  // Full boxes: one compact line (a big order can have 50+), tap to see / undo / pick product.
  if (fullList.length) {
    list.appendChild(h('button', { class: 'bxr full bx-fl', onclick: function () { fullBoxSheet(p); } },
      h('span', { class: 'bxr-th ic' }, icon('check')),
      h('div', { class: 'bxr-m' }, h('b', null, fullList.length + ' full box (photo nahi)'), h('small', null, boxRanges(fullList) + ' · tap: badlo / product')),
      h('span', { class: 'bxr-undo' }, '›')));
  }
  // Pending boxes: one row + slide each. Big order: only the next few, the rest in one slide.
  var SHOW = 6;
  pending.slice(0, SHOW).forEach(function (n) {
    list.appendChild(h('div', { class: 'bxr todo', id: 'bxr-' + n }, h('span', { class: 'bxr-th ic' }, icon('box')),
      h('div', { class: 'bxr-m' }, h('b', null, 'BOX ' + n), h('small', null, 'Photo lo ya full box ho to swipe karo'))));
    list.appendChild(slideBar('BOX ' + n + ' full hai → swipe', function () { markFull(p, [n]); }));
  });
  if (pending.length > SHOW) list.appendChild(h('div', { class: 'bx-more' }, '+ ' + (pending.length - SHOW) + ' aur box (' + boxRanges(pending.slice(SHOW)) + ')'));
  w.appendChild(list);
  if (pending.length > 1) w.appendChild(slideBar('Baaki saare ' + pending.length + ' box full hain → ek swipe', function () { markFull(p, pending.slice()); }, 'all'));
  var nxt = nextPendingBox(p);
  w.appendChild(h('button', { class: 'capbig', onclick: function () { packShoot(); } }, h('div', { class: 'cc' }, icon('camera')),
    h('b', null, nxt <= need ? 'BOX ' + nxt + ' ki photo lo' : 'Aur box ki photo'), h('small', null, nPh + ' photo · ' + nFull + ' full box · ' + need + ' total')));
  // Box checklist (points set by the admin): every point must be ticked.
  var items = packChecklist(), ck = p.ck || (p.ck = {}), left = items.filter(function (t, k) { return !ck[k]; }).length;
  if (items.length) {
    var cl = h('div', { class: 'pk-ck' }, h('div', { class: 'pk-ck-h' }, h('b', null, '☑ Box checklist'), h('span', null, (items.length - left) + ' / ' + items.length)));
    items.forEach(function (t, k) {
      cl.appendChild(h('button', { class: 'pk-ck-i' + (ck[k] ? ' on' : ''), onclick: function () { ck[k] = !ck[k]; vib(8); saveUI(); renderPackBox(); } },
        h('span', { class: 'cb' }, ck[k] ? icon('check') : null), h('span', null, t)));
    });
    w.appendChild(cl);
  }
  // Checklist photo — required. Packers used to forget it, so Complete stays locked until it is taken.
  var ckj = packChecklistPhoto(p);
  if (ckj) {
    w.appendChild(h('div', { class: 'bxr ph ck-row' }, h('img', { class: 'bxr-th', src: thumbURL(ckj), alt: '' }),
      h('div', { class: 'bxr-m' }, h('b', null, 'CHECKLIST'), h('small', null, ckj.status === 'done' ? '☁ Checklist upload ho gayi' : '📷 Checklist · upload ho rahi hai')),
      h('button', { class: 'bxr-undo', 'aria-label': 'Dobara lo', onclick: function () { packChecklistShoot(); } }, icon('camera'))));
  } else {
    w.appendChild(h('button', { class: 'ck-need ck-btn' + (!pending.length ? ' pop' : ''), onclick: function () { packChecklistShoot(); } },
      h('div', { class: 'ck-i' }, icon('clip')),
      h('div', null, h('b', null, 'Checklist ki photo lo (zaroori)'), h('small', null, 'Iske bina ' + p.doc + ' complete nahi hoga'))));
  }
  var ready = !pending.length && !left && !!ckj;
  w.appendChild(h('button', { class: 'btn ' + (ready ? 'btn-p glow' : 'btn-g'), disabled: !ready, onclick: finishPack }, icon('check'),
    ready ? p.doc + ' — Packing Complete' : pending.length ? pending.length + ' box baaki (photo ya swipe)' : !ckj ? 'Checklist photo baaki' : left + ' checklist point baaki'));
  w.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { p.step = 'verify'; saveUI(); renderPack(); } }, icon('back'), 'SKU list par wapas'));
}
// Slide-to-confirm bar (drag the knob to the right end).
// While a finger is on it, screen refreshes (upload status etc.) wait — they used to
// rebuild the list mid-slide and the slide "jumped back".
S.sliding = 0;
function slideBar(label, onDone, cls) {
  var knob = h('span', { class: 'sb-k' }, '»'), fill = h('i', { class: 'sb-f' });
  var bar = h('div', { class: 'sb' + (cls ? ' ' + cls : ''), role: 'button', 'aria-label': label }, fill, h('span', { class: 'sb-t' }, label), knob);
  var x0 = 0, dx = 0, max = 0, on = false, id = null, fired = false;
  var start = function (e) {
    if (on || fired || (e.button != null && e.button > 0)) return;
    on = true; id = e.pointerId; x0 = e.clientX; max = Math.max(40, bar.clientWidth - knob.offsetWidth - 8); dx = 0;
    S.sliding++; S.slideAt = Date.now(); bar.classList.add('drag'); try { bar.setPointerCapture(id); } catch (er) {} e.preventDefault();
  };
  knob.addEventListener('pointerdown', start);
  bar.addEventListener('pointerdown', function (e) { if (e.target !== knob) start(e); });
  bar.addEventListener('pointermove', function (e) {
    if (!on || e.pointerId !== id) return;
    dx = Math.max(0, Math.min(max, e.clientX - x0));
    knob.style.transform = 'translateX(' + dx + 'px)'; fill.style.width = (dx + knob.offsetWidth) + 'px';
    if (dx >= max) end(e);   // reached the end: done, even before the finger lifts
  });
  var end = function (e) {
    if (!on || (e && e.pointerId != null && e.pointerId !== id)) return;
    on = false; S.sliding = Math.max(0, S.sliding - 1); bar.classList.remove('drag');
    try { bar.releasePointerCapture(id); } catch (er) {}
    // A cancelled touch (phone took the gesture) still counts if it was mostly across.
    var need = e && e.type === 'pointercancel' ? 0.6 : 0.75;
    if (dx >= max * need) { fired = true; bar.classList.add('ok'); knob.style.transform = 'translateX(' + max + 'px)'; vib(12); setTimeout(function () { onDone(); flushDeferredRender(); }, 140); }
    else { knob.style.transform = ''; fill.style.width = ''; flushDeferredRender(); }
    dx = 0;
  };
  bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
  bar.addEventListener('lostpointercapture', function (e) { if (on) end(e); });
  return bar;
}
var deferredRender = null;
function deferRender(fn) {
  if (S.sliding > 0 && Date.now() - (S.slideAt || 0) > 15000) S.sliding = 0;   // safety: never block refresh for long
  if (S.sliding > 0) { deferredRender = fn; clearTimeout(deferRender.t); deferRender.t = setTimeout(function () { S.sliding = 0; flushDeferredRender(); }, 15000); return true; }
  return false;
}
function flushDeferredRender() { if (S.sliding > 0 || !deferredRender) return; var f = deferredRender; deferredRender = null; f(); }
// "1-3, 5, 8-12"
function boxRanges(l) {
  var out = [], a = null, b = null;
  l.forEach(function (n) { if (a == null) { a = b = n; } else if (n === b + 1) b = n; else { out.push(a === b ? a : a + '-' + b); a = b = n; } });
  if (a != null) out.push(a === b ? a : a + '-' + b);
  var t = out.join(', '); return t.length > 40 ? t.slice(0, 38) + '…' : t;
}
// Swipe = box added straight away (no question). Product of a full box is optional (tap the full box line).
function markFull(p, boxes) {
  var o = pendingOrder(p.doc), lines = o ? packLines(o.order) : [];
  var guess = lines.length === 1 ? lines[0].sku : 1;
  boxes.forEach(function (n) { if (!p.full[n] && !boxPhoto(p, n)) p.full[n] = guess; });
  saveUI(); vib(15); beep('ok');
  toast(boxes.length > 1 ? boxes.length + ' full box jud gaye' : 'BOX ' + boxes[0] + ' full box jud gaya');
  renderPackBox();
  // Keep the eye on what is next: the next pending box, else the summary + checklist.
  requestAnimationFrame(function () {
    var nx = nextPendingBox(p), el = $('bxr-' + nx) || $('bx-sum');
    if (el) el.scrollIntoView({ block: el.id === 'bx-sum' ? 'start' : 'center', behavior: 'smooth' });
  });
}
function fullBoxSheet(p) {
  var o = pendingOrder(p.doc), lines = o ? packLines(o.order) : [];
  openSheet(function (sh) {
    var l = Object.keys(p.full).map(Number).filter(function (n) { return p.full[n] && n <= (p.boxes || 1); }).sort(function (a, b) { return a - b; });
    sh.appendChild(h('h2', null, l.length + ' full box'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Galti se swipe hua ho to ↩ dabao. Product chunna zaroori nahi.'));
    if (lines.length > 1) sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { closeSheet(); pickFullBoxSku(p, l); } }, icon('boxes'), 'Saare full box ka product chuno'));
    var w = h('div', { class: 'fb-list' });
    l.forEach(function (n) {
      var f = p.full[n];
      w.appendChild(h('div', { class: 'list-row' },
        f !== 1 && prodImgSrc(f) ? prodThumb(f, 40) : h('div', { class: 'ri' }, icon('check')),
        h('div', { class: 'm' }, h('div', { class: 't' }, 'BOX ' + n), h('div', { class: 's' }, f !== 1 ? ((product(f) || {}).name || f) : 'Full box')),
        lines.length > 1 ? h('button', { class: 'ib', 'aria-label': 'Product', onclick: function () { closeSheet(); pickFullBoxSku(p, [n]); } }, icon('boxes')) : null,
        h('button', { class: 'ib', 'aria-label': 'Hatao', onclick: function () { delete p.full[n]; saveUI(); closeSheet(); renderPackBox(); if (Object.keys(p.full).length) fullBoxSheet(p); } }, '↩')));
    });
    sh.appendChild(w);
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: closeSheet }, 'Theek hai'));
  });
}
function packShoot() {
  var p = pk(), o = pendingOrder(p.doc), party = o ? o.order.p : '';
  var opened = openCamera({ mode: 'multi', title: p.doc, sub: 'BOX ' + nextPendingBox(p) + (party ? ' · ' + party : ''),
    onShot: function (blob) {
      var n = nextPendingBox(p);
      if (n > (p.boxes || 1)) { p.boxes = n; saveUI(); }
      return handleFile(blob, { mode: 'packbox', doc: p.doc, type: 'box', label: 'BOX ' + n, boxNo: n, filename: 'BOX-' + n, party: party })
        .then(function (job) {
          if (job) { patchJob(job.id, { status: 'queued' }).then(refreshJobs).then(function () { Outbox.kick(); }); }
          var nx = nextPendingBox(p); // after this photo: straight to the next box
          return { tag: 'BOX ' + n, sub: nx <= (p.boxes || 1) ? 'Ab BOX ' + nx + ' (ya Done dabao)' : 'Sab box ho gaye — Done dabao' };
        });
    },
    onDone: function () { renderPack(); },
    fallback: function () { camHelp(packShoot); } });
  if (!opened) camHelp(packShoot);
}
function packChecklistShoot() {
  var p = pk(), o = pendingOrder(p.doc), party = o ? o.order.p : '';
  var opened = openCamera({ mode: 'multi', title: p.doc, sub: 'CHECKLIST' + (party ? ' · ' + party : ''),
    onShot: function (blob) {
      return handleFile(blob, { mode: 'packbox', doc: p.doc, type: 'checklist', label: 'CHECKLIST', boxNo: 0, filename: 'CHECKLIST', party: party })
        .then(function (job) {
          if (job) { patchJob(job.id, { status: 'queued' }).then(refreshJobs).then(function () { Outbox.kick(); }); markChecklist(p.doc, true); }
          return { tag: 'CHECKLIST', sub: 'Checklist ho gayi — Done dabao (dusra page ho to ek aur lo)' };
        });
    },
    onDone: function () { renderPack(); },
    fallback: function () { camHelp(packChecklistShoot); } });
  if (!opened) camHelp(packChecklistShoot);
}
function finishPack() {
  var p = pk(), o = pendingOrder(p.doc);
  if (!packChecklistPhoto(p)) { toast('Pehle checklist ki photo lo — iske bina DOC complete nahi hoga', true); renderPack(); return; }
  if (!o) { toast('Order list me nahi mila — refresh karo', true); return; }
  if (!packProgress(p, o.order).all) { p.step = 'verify'; saveUI(); renderPack(); return; }
  var need = p.boxes || 1, ph = 0, fullN = 0, boxList = [];
  for (var bi = 1; bi <= need; bi++) {
    if (boxPhoto(p, bi)) { ph++; boxList.push({ n: bi, t: 'photo' }); }
    else if (p.full && p.full[bi]) { fullN++; boxList.push({ n: bi, t: 'full', sku: p.full[bi] !== 1 ? p.full[bi] : '' }); }
    else { toast('BOX ' + bi + ' ki photo lo ya full box swipe karo', true); return; }
  }
  var items = packChecklist(), ck = p.ck || {};
  if (items.some(function (t, i) { return !ck[i]; })) { toast('Pehle box checklist poori karo', true); return; }
  var u = me() || {};
  var lines = packLines(o.order).map(function (l) { var c = p.counts[l.sku] || {}; return { sku: l.sku, qty: c.q || 0, scans: c.scans || 0, manual: !!c.manual }; });
  var mode = swipeOn() && p.view !== 'list' ? 'swipe' : 'normal', secs = Math.round((Date.now() - (p.startedAt || Date.now())) / 1000);
  var job = { id: 'p' + uid(), kind: 'pack', group: 'pack', status: 'queued', doc: p.doc, party: o.order.p || '', label: 'PACK ✓', lines: lines,
    boxes: need, photos: ph, fullBoxes: fullN, boxList: boxList, mode: mode, checklist: items, secs: secs, userId: u.id, userName: u.name, token: S.sess && S.sess.token, createdAt: Date.now() };
  // A summary picture of the whole pack goes into the DOC's Drive folder too.
  packSummaryJob(p, o.order, lines, job).catch(function () {});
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

/* ---------- swipe mode (optional, each packer turns it on in Profile) ----------
 * One big product card at a time. Right = "box me daal diya" (full qty),
 * left = "baad me" (goes to the back of the pile). Scanning = swipe right. */
function swipeOn() { return !!ls.get('pp5_swipe', false); }
function swipeDeck(p, order, pend, clash) {
  var later = p.later || [];
  var lines = pend.slice().sort(function (a, b) { return later.indexOf(a.sku) - later.indexOf(b.sku); });
  var deck = h('div', { class: 'sw-deck' });
  var stack = h('div', { class: 'sw-stack' });
  lines.slice(0, 3).reverse().forEach(function (l, i, arr) {
    var top = i === arr.length - 1;
    var c = swipeCard(l, clash, top);
    c.style.setProperty('--d', arr.length - 1 - i);
    stack.appendChild(c);
    if (top) bindSwipe(c, l, clash);
  });
  deck.appendChild(stack);
  var l0 = lines[0];
  deck.appendChild(h('div', { class: 'sw-btns' },
    h('button', { class: 'sw-no', 'aria-label': 'Baad me', onclick: function () { flingTop(-1, l0, clash); } }, icon('x'), h('small', null, 'Baad me')),
    h('div', { class: 'sw-left' }, h('b', null, lines.length), h('small', null, 'baaki')),
    h('button', { class: 'sw-yes', 'aria-label': 'Box me daala', onclick: function () { flingTop(1, l0, clash); } }, icon('check'), h('small', null, 'Daal diya'))));
  deck.appendChild(h('div', { class: 'sw-hint' }, '👉 Right swipe = box me daal diya · 👈 Left = baad me'));
  return deck;
}
function swipeCard(l, clash, top) {
  var prod = product(l.sku), sp = skuParts(l.sku);
  return h('div', { class: 'sw-card' + (top ? ' top' : '') + (clash[l.sku] ? ' clash' : ''), 'data-sku': l.sku },
    h('i', { class: 'sw-stamp yes' }, 'PACKED'), h('i', { class: 'sw-stamp no' }, 'BAAD ME'),
    h('div', { class: 'sw-img' }, prodThumb(l.sku, 190), sp.size ? h('b', { class: 'size big' }, sp.size) : null),
    h('div', { class: 'sw-n' }, (prod && prod.name) || l.name || l.sku),
    h('div', { class: 'sw-s' }, l.sku.replace(/_/g, ' ')),
    h('div', { class: 'sw-q' }, h('b', null, fmtQty(l.need)), h('span', null, 'pcs')),
    caseLine(l.sku, l.need, true),
    clash[l.sku] ? h('div', { class: 'sw-warn' }, '⚠ Is DOC me iska doosra size bhi hai — size dhyan se dekho') : null);
}
function bindSwipe(card, l, clash) {
  var x0 = 0, y0 = 0, dx = 0, drag = false, id = null;
  card.addEventListener('pointerdown', function (e) { drag = true; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; card.classList.add('drag'); try { card.setPointerCapture(id); } catch (er) {} });
  card.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== id) return;
    dx = e.clientX - x0; var dy = e.clientY - y0;
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dx) < 20) return; // let the page scroll
    card.style.transform = 'translateX(' + dx + 'px) rotate(' + (dx / 18) + 'deg)';
    card.style.setProperty('--yes', Math.max(0, Math.min(1, dx / 110)));
    card.style.setProperty('--no', Math.max(0, Math.min(1, -dx / 110)));
  });
  var end = function () {
    if (!drag) return; drag = false; card.classList.remove('drag');
    if (dx > 100) flingTop(1, l, clash);
    else if (dx < -100) flingTop(-1, l, clash);
    else { card.style.transform = ''; card.style.setProperty('--yes', 0); card.style.setProperty('--no', 0); }
  };
  card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
}
function flingTop(dir, l, clash) {
  var p = pk(); if (!p || !l) return;
  var card = document.querySelector('.sw-card.top');
  var go2 = function () {
    if (card) { card.classList.add('fly'); card.style.transform = 'translateX(' + (dir * 140) + '%) rotate(' + (dir * 24) + 'deg)'; }
    setTimeout(function () {
      if (dir > 0) markLine(l.sku, l, false);
      else { p.later = (p.later || []).filter(function (s) { return s !== l.sku; }).concat([l.sku]); saveUI(); vib(8); renderPack(); }
    }, 230);
  };
  if (dir > 0 && S.settings.requireScan && eanOf(l.sku) && !isAdmin()) { packErr('Pehle product scan karo', 'Is SKU ka barcode scan karna zaroori hai.', l.sku); renderPack(); return; }
  if (dir > 0 && clash[l.sku]) { sizeCheck(l.sku, clash[l.sku], go2); return; }
  go2();
}

/* ---------- box checklist + pack summary ---------- */
var DEFAULT_CHECKLIST = []; // off unless the admin adds points
function packChecklist() { var c = S.settings && S.settings.checklist; return Array.isArray(c) ? c : DEFAULT_CHECKLIST; }
function fmtSecs(s) { s = Math.max(0, s | 0); var m = Math.floor(s / 60); return m ? m + ' min ' + (s % 60) + ' sec' : s + ' sec'; }
// Draws a clean A4-ish summary (DOC, party, every SKU with qty + case, boxes,
// checklist, who / when / how long) and queues it like a photo of that DOC.
function loadImg(src) {
  return new Promise(function (res) { if (!src) { res(null); return; } var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src; setTimeout(function () { res(null); }, 4000); });
}
function packSummaryJob(p, order, lines, pj) {
  var skus = {}; (pj.boxList || []).forEach(function (b) { if (b.sku) skus[b.sku] = 1; });
  var ks = Object.keys(skus);
  return Promise.all(ks.map(function (k) { return loadImg(prodImgSrc(k)); })).then(function (ims) {
    var map = {}; ks.forEach(function (k, i) { map[k] = ims[i]; });
    return drawPackSummary(p, order, lines, pj, map);
  });
}
function drawPackSummary(p, order, lines, pj, imgs) {
  var W = 1080, rowH = 74, top = 380, n = lines.length, items = pj.checklist || [];
  var bl = pj.boxList || [], blRows = Math.ceil(bl.length / 3);
  var H = top + n * rowH + 60 + 120 + items.length * 46 + 150 + (bl.length ? 70 + blRows * 92 : 0);
  var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  var c = cv.getContext('2d');
  var css = getComputedStyle(document.body), brand = (css.getPropertyValue('--brand') || '#0F766E').trim() || '#0F766E';
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  var g = c.createLinearGradient(0, 0, W, 260); g.addColorStop(0, brand); g.addColorStop(1, '#0B1110');
  c.fillStyle = g; c.fillRect(0, 0, W, 260);
  c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '700 30px Arial'; c.fillText('PACKPROOF · PACK SUMMARY', 56, 70);
  c.fillStyle = '#fff'; c.font = '900 68px Arial'; c.fillText(p.doc, 56, 150);
  c.font = '700 34px Arial'; c.fillText(String(order.p || '').slice(0, 44), 56, 205);
  c.textAlign = 'right'; c.font = '700 28px Arial'; c.fillStyle = 'rgba(255,255,255,.85)';
  c.fillText(nowStamp(), W - 56, 70); c.fillText('Packer: ' + (pj.userName || ''), W - 56, 112);
  c.textAlign = 'left';
  // info strip
  var info = [['SKU', String(n)], ['PCS', fmtQty(lines.reduce(function (a, l) { return a + l.qty; }, 0))], ['BOX', String(pj.boxes)], ['TIME', fmtSecs(pj.secs)], ['MODE', pj.mode === 'swipe' ? 'Swipe' : 'Normal']];
  info.forEach(function (x, i) {
    var x0 = 56 + i * 196;
    c.fillStyle = '#F2F5F4'; roundRect(c, x0, 284, 180, 74, 14); c.fill();
    c.fillStyle = '#6B7A77'; c.font = '700 20px Arial'; c.fillText(x[0], x0 + 16, 312);
    c.fillStyle = '#0B1110'; c.font = '900 28px Arial'; c.fillText(x[1], x0 + 16, 346);
  });
  // table
  var y = top + 30;
  c.fillStyle = '#6B7A77'; c.font = '800 22px Arial';
  c.fillText('SKU / PRODUCT', 56, y); c.textAlign = 'right'; c.fillText('QTY', W - 56, y); c.textAlign = 'left';
  y += 18;
  lines.forEach(function (l, i) {
    var pr = product(l.sku);
    if (i % 2 === 0) { c.fillStyle = '#F7F9F8'; c.fillRect(40, y, W - 80, rowH); }
    c.fillStyle = '#0B1110'; c.font = '800 27px Arial'; c.fillText(l.sku.slice(0, 34), 56, y + 32);
    c.fillStyle = '#6B7A77'; c.font = '500 21px Arial'; c.fillText(((pr && pr.name) || '').slice(0, 40) + (caseText(l.sku, l.qty) ? '  ·  ' + caseText(l.sku, l.qty) : ''), 56, y + 60);
    c.textAlign = 'right'; c.fillStyle = brand; c.font = '900 34px Arial'; c.fillText(fmtQty(l.qty), W - 56, y + 46); c.textAlign = 'left';
    c.fillStyle = '#16A34A'; c.font = '900 26px Arial'; c.fillText('✓', W - 200, y + 44);
    y += rowH;
  });
  y += 50;
  if (bl.length) {
    c.fillStyle = '#0B1110'; c.font = '900 28px Arial'; c.fillText('Boxes  (' + (pj.photos || 0) + ' photo · ' + (pj.fullBoxes || 0) + ' full box)', 56, y); y += 22;
    bl.forEach(function (b, i) {
      var x0 = 56 + (i % 3) * 328, y0 = y + Math.floor(i / 3) * 92;
      c.fillStyle = b.t === 'photo' ? '#E8F1FF' : '#E7F7EE'; roundRect(c, x0, y0, 312, 80, 14); c.fill();
      var im = b.sku && imgs[b.sku], tx = x0 + 16;
      if (im) { c.fillStyle = '#fff'; roundRect(c, x0 + 8, y0 + 8, 64, 64, 10); c.fill(); var sc = Math.min(60 / im.width, 60 / im.height); c.drawImage(im, x0 + 40 - im.width * sc / 2, y0 + 40 - im.height * sc / 2, im.width * sc, im.height * sc); tx = x0 + 84; }
      c.fillStyle = b.t === 'photo' ? '#1D4ED8' : '#15803D'; c.font = '900 24px Arial';
      c.fillText('BOX ' + b.n, tx, y0 + 34);
      c.font = '700 19px Arial';
      c.fillText(b.t === 'photo' ? '📷 Photo' : '✓ Full' + (b.sku ? ' · ' + (skuParts(b.sku).size || b.sku).slice(0, 14) : ' · mixed'), tx, y0 + 62);
    });
    y += blRows * 92 + 48;
  }
  if (items.length) {
    c.fillStyle = '#0B1110'; c.font = '900 28px Arial'; c.fillText('Box checklist', 56, y); y += 44;
    items.forEach(function (t) { c.fillStyle = '#16A34A'; c.font = '900 26px Arial'; c.fillText('☑', 56, y); c.fillStyle = '#26302E'; c.font = '600 25px Arial'; c.fillText(String(t).slice(0, 60), 96, y); y += 46; });
  }
  y += 30;
  c.fillStyle = '#16A34A'; roundRect(c, 56, y, W - 112, 76, 18); c.fill();
  c.fillStyle = '#fff'; c.font = '900 32px Arial'; c.textAlign = 'center'; c.fillText('✓ SAB SKU VERIFIED · ' + pj.boxes + ' BOX' + (pj.fullBoxes ? ' (' + pj.fullBoxes + ' FULL)' : ''), W / 2, y + 50); c.textAlign = 'left';
  return finishCanvas(cv).then(function (img) {
    var job = { id: 'j' + uid(), kind: 'doc', group: 'packsum', status: 'queued', blob: img.blob, thumb: img.thumb, layers: 1, ver: 1, createdAt: Date.now(),
      doc: p.doc, party: order.p || '', type: 'summary', label: 'Pack Summary', filename: 'PACK-SUMMARY', userId: pj.userId, userName: pj.userName, token: pj.token };
    return DB.put(job).then(refreshJobs).then(function () { Outbox.kick(); });
  });
}
function roundRect(c, x, y, w, hh, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

/* ---------- new SKU (not in the master): photo + SKU + EAN together ---------- */
function newSkuSheet(pre) {
  pre = pre || {};
  var img = '';
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'Naya product add karo'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Master list me nahi hai? Photo, SKU aur EAN ek saath daal do. Admin baad me check karega.'));
    var pv = h('button', { class: 'ns-ph', onclick: function () { fi.click(); } }, icon('camera'), h('span', null, 'Product photo'));
    var fi = h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });
    fi.addEventListener('change', function () {
      var f = fi.files && fi.files[0]; if (!f) return;
      smallImage(f, 256, 0.72).then(function (d) { img = d; clear(pv); pv.appendChild(h('img', { src: d })); pv.classList.add('has'); }, function (e) { toast(e.message, true); });
    });
    var sku = h('input', { class: 'inp', placeholder: 'SKU (jaise DT_SUN_VITC_30G)', value: pre.sku || '', autocapitalize: 'characters', autocomplete: 'off' });
    var ean = h('input', { class: 'inp', placeholder: 'EAN barcode (13 digit)', inputmode: 'numeric', value: pre.ean || '', autocomplete: 'off' });
    var nm = h('input', { class: 'inp', placeholder: 'Product ka naam (optional)', value: pre.name || '', autocomplete: 'off' });
    var cs = h('input', { class: 'inp', placeholder: 'Case size (optional, jaise 72 ya 72, 48)', inputmode: 'numeric', autocomplete: 'off' });
    add(sh, [pv, fi, h('label', { class: 'lb' }, 'SKU'), sku, h('label', { class: 'lb' }, 'EAN'), ean, h('label', { class: 'lb' }, 'Naam'), nm, h('label', { class: 'lb' }, 'Case size'), cs]);
    var save = h('button', { class: 'btn btn-p', onclick: function () {
      var d = { sku: sku.value.trim(), ean: ean.value.replace(/\D/g, ''), name: nm.value.trim(), img: img, cases: cs.value };
      if (!/^[A-Za-z0-9][A-Za-z0-9_\-. ]{2,39}$/.test(d.sku)) { toast('SKU sahi likho', true); sku.focus(); return; }
      if (d.ean && !/^\d{8,14}$/.test(d.ean)) { toast('EAN 8–14 digit ka hota hai', true); ean.focus(); return; }
      if (!d.img && !d.ean) { toast('Photo ya EAN me se kuch to do', true); return; }
      if (!online()) { toast('Internet chahiye', true); return; }
      save.disabled = true; save.textContent = 'Save ho raha hai…';
      api(isAdmin() ? 'adminSaveProducts' : 'addNewSku', isAdmin() ? { upsert: [d] } : d).then(function (r) {
        save.disabled = false; save.textContent = 'Save karo';
        if (!r.ok) { toast(r.error, true); return; }
        closeSheet(); toast('✅ ' + d.sku.toUpperCase() + ' add ho gaya');
        S.settings.catVer = r.ver; syncCatalog(true).then(function () { if (S.screen === 'pack') renderPack(); });
      });
    } }, icon('check'), 'Save karo');
    sh.appendChild(save);
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Cancel'));
  });
}
// Any picked image -> small square-ish data URL (for product photos / courier logos).
function smallImage(file, side, q, mime) {
  return decode(file).then(function (bmp) {
    var src = bmp._img || bmp, sc = Math.min(1, side / Math.max(bmp.width, bmp.height));
    var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(bmp.width * sc)); cv.height = Math.max(1, Math.round(bmp.height * sc));
    var ctx = cv.getContext('2d');
    if ((mime || 'image/webp') === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.drawImage(src, 0, 0, cv.width, cv.height);
    try { bmp.close && bmp.close(); } catch (e) {}
    var d = cv.toDataURL(mime || 'image/webp', q || 0.8);
    if (!/^data:image\/(webp|png|jpeg)/.test(d)) d = cv.toDataURL('image/png');
    if (d.length > 58000) d = cv.toDataURL('image/jpeg', 0.6);
    if (d.length > 58000) throw new Error('Photo bahut badi hai');
    return d;
  });
}

// Full box (no photo): packer taps which product is in it — its image shows
// on the box row and in the pack summary. "Mixed" = more than one product.
function pickFullBoxSku(p, boxes) {
  var o = pendingOrder(p.doc), lines = o ? packLines(o.order) : [];
  var done = function (sku) { boxes.forEach(function (n) { p.full[n] = sku || 1; }); saveUI(); vib(15); beep('ok'); closeSheet(); renderPackBox(); };
  if (lines.length === 1) { done(lines[0].sku); return; }
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, (boxes.length > 1 ? boxes.length + ' full box' : 'BOX ' + boxes[0]) + ' me kaunsa product hai?'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Photo nahi li ja rahi — product chuno taaki record me image rahe.'));
    var g = h('div', { class: 'fb-grid' });
    lines.forEach(function (l) {
      var pr = product(l.sku), cs = casesOf(l.sku);
      g.appendChild(h('button', { class: 'fb-t', onclick: function () { done(l.sku); } }, prodThumb(l.sku, 84),
        h('b', null, (skuParts(l.sku).size || l.sku)), h('small', null, ((pr && pr.name) || l.name || l.sku).slice(0, 40)),
        cs.length ? h('span', { class: 'badge b-brand' }, '1 case = ' + cs.join(' / ')) : null));
    });
    sh.appendChild(g);
    sh.appendChild(h('button', { class: 'btn btn-g', onclick: function () { done(1); } }, icon('boxes'), 'Mixed / alag-alag product'));
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { closeSheet(); renderPackBox(); } }, 'Cancel'));
  });
}
