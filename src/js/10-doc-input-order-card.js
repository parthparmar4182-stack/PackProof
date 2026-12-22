/* =====================================================================
 *  DOC INPUT + ORDER CARD
 * ===================================================================== */
S.orderLive = {};
function setDoc(doc) {
  doc = canonDoc(doc);
  if (S.ui.doc !== doc) {
    S.ui.doc = doc;
    S.ui._boxTouched = false; S.ui._bulkTouched = '';
    S.ui.boxNo = nextBox(doc);
    S.ui.bulkStart = S.ui.boxNo;
  }
  saveUI();
}
function docDigits(doc) {
  var p = S.settings.docPrefix || 'DOC-PI-';
  return doc && doc.indexOf(p) === 0 ? doc.slice(p.length) : (doc || '');
}
function nextBox(doc) {
  if (!doc) return 1;
  var mx = 0;
  S.jobs.forEach(function (j) { if (j.kind === 'doc' && j.doc === doc && j.type === 'box' && j.boxNo > mx) mx = j.boxNo; });
  S.hist.forEach(function (r) { if (r.kind === 'doc' && r.doc === doc && r.type === 'box' && r.boxNo > mx) mx = r.boxNo; });
  var live = S.orderLive[doc];
  if (live && live.info && live.info.uploaded) (live.info.uploaded.boxes || []).forEach(function (b) { if (b > mx) mx = b; });
  return mx + 1;
}
// Doc field: fixed prefix + numbers only (kills the "DOC-PI8138" bug — the
// prefix can't be edited or half-deleted any more).
function docInput(onChange) {
  var free = false;
  var pf = h('span', { class: 'pf' }, S.settings.docPrefix);
  var inp = h('input', { inputmode: 'numeric', autocomplete: 'off', placeholder: '1234', enterkeyhint: 'done' });
  var sug = h('div', { class: 'sugg hidden' });
  var mode = h('button', { class: 'mode', title: 'Doosra format', onclick: function () { free = !free; sync(); inp.focus(); } }, 'ABC');
  var x = h('button', { class: 'x', onclick: function () { inp.value = ''; changed(); inp.focus(); } }, icon('x', 'ico'));
  var box = h('div', { class: 'docbox' }, pf, inp, x, mode);
  var t = null;
  function sync() {
    pf.style.display = free ? 'none' : '';
    inp.inputMode = free ? 'text' : 'numeric';
    inp.placeholder = free ? 'Pura doc number' : '1234';
    mode.textContent = free ? '123' : 'ABC';
  }
  function value() {
    var v = inp.value.trim();
    if (!v) return '';
    return canonDoc(free ? v : S.settings.docPrefix + v.replace(/\D/g, ''));
  }
  function changed() {
    if (!free) {
      var raw = inp.value;
      if (/[A-Za-z]/.test(raw)) { // pasted a full doc number
        var c = canonDoc(raw);
        if (c.indexOf(S.settings.docPrefix) === 0) inp.value = c.slice(S.settings.docPrefix.length);
        else { free = true; sync(); inp.value = c; }
      } else if (/\D/.test(raw)) inp.value = raw.replace(/\D/g, '');
    } else inp.value = inp.value.toUpperCase();
    showSug();
    clearTimeout(t);
    t = setTimeout(function () { onChange(value()); }, localOrderInfo(value()) ? 60 : 300);
  }
  function showSug() {
    clear(sug);
    var digits = inp.value.replace(/\D/g, '');
    if (!digits || document.activeElement !== inp) { sug.classList.add('hidden'); return; }
    var full = value();
    var list = docCandidates().filter(function (o) { return o.d.replace(/\D/g, '').indexOf(digits) !== -1 && o.d !== full; }).slice(0, 5);
    if (!list.length) { sug.classList.add('hidden'); return; }
    list.forEach(function (o) {
      sug.appendChild(h('button', { onmousedown: function (e) { e.preventDefault(); }, onclick: function () {
        if (o.d.indexOf(S.settings.docPrefix) === 0) { free = false; inp.value = o.d.slice(S.settings.docPrefix.length); }
        else { free = true; inp.value = o.d; }
        sync(); sug.classList.add('hidden'); clearTimeout(t); onChange(value()); inp.blur();
      } }, h('b', null, o.d), h('span', null, o.p || ''), h('small', { style: { color: 'var(--muted)', fontSize: '11px' } }, o.t || '')));
    });
    sug.classList.remove('hidden');
  }
  inp.addEventListener('input', changed);
  inp.addEventListener('focus', showSug);
  inp.addEventListener('blur', function () { setTimeout(function () { sug.classList.add('hidden'); }, 150); });
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); sug.classList.add('hidden'); inp.blur(); onChange(value()); } });
  sync();
  return {
    el: h('div', null, box, sug),
    set: function (doc) {
      pf.textContent = S.settings.docPrefix;
      if (!doc) inp.value = '';
      else if (doc.indexOf(S.settings.docPrefix) === 0) { free = false; inp.value = doc.slice(S.settings.docPrefix.length); }
      else { free = true; inp.value = doc; }
      sync();
    },
    focus: function () { inp.focus(); }
  };
}
// Instant (no network) order details from the phone's copy of the sheet index.
function localOrderInfo(doc) {
  var o = doc && S.pidx && S.pidx.docs && S.pidx.docs[doc];
  if (!o) return null;
  var items = o.l.map(function (x) { var pr = typeof product === 'function' ? product(x[0]) : null; return { sku: x[0], qty: x[1], product: x[2] || (pr && pr.name) || '' }; });
  var tq = 0; items.forEach(function (i) { tq += i.qty; });
  return { found: true, doc: doc, party: o.p, date: o.d, time: o.t, items: items, totalQty: tq, status: null, local: true };
}
function docCandidates() {
  var seen = {}, out = [];
  if (S.pidx && S.pidx.docs) Object.keys(S.pidx.docs).forEach(function (d) { var o = S.pidx.docs[d]; seen[d] = 1; out.push({ d: d, p: o.p, t: o.d }); });
  (S.oidx || []).forEach(function (o) { if (!seen[o.d]) out.push(o); });
  return out;
}
function loadOrder(doc, force) {
  var live = S.orderLive[doc];
  if (!force && live && Date.now() - live.at < 45000) return Promise.resolve(live.info);
  if (!online()) return Promise.resolve(null);
  return api('getOrderInfo', doc).then(function (r) {
    if (!r.ok) return null;
    S.orderLive[doc] = { info: r.info, at: Date.now() };
    if (r.info.found) {
      var c = S.orderCache; c[doc] = Object.assign({}, r.info, { cachedAt: Date.now() });
      var keys = Object.keys(c).sort(function (a, b) { return (c[b].cachedAt || 0) - (c[a].cachedAt || 0); });
      keys.slice(40).forEach(function (k) { delete c[k]; });
      ls.set('pp3_orders', c);
    }
    return r.info;
  });
}
function loadOrderIndex() {
  if (!online()) return;
  api('getOrderIndex').then(function (r) { if (r.ok && r.list) { S.oidx = r.list; ls.set('pp3_oidx', r.list); } });
}
function partyOf(doc) {
  var l = S.orderLive[doc];
  if (l && l.info && l.info.party) return l.info.party;
  if (S.orderCache[doc] && S.orderCache[doc].party) return S.orderCache[doc].party;
  var o = S.oidx.filter(function (x) { return x.d === doc; })[0];
  return o ? o.p : '';
}
function ticks(doc) { var t = ls.get('pp3_ticks', {}); return t[doc] || {}; }
function setTick(doc, i, v) {
  var t = ls.get('pp3_ticks', {}); t[doc] = t[doc] || {}; if (v) t[doc][i] = 1; else delete t[doc][i];
  var ks = Object.keys(t); if (ks.length > 60) delete t[ks[0]];
  ls.set('pp3_ticks', t);
}
// Renders the party / items card for a doc into `wrap`. cb(info) after fresh load.
function orderCard(wrap, doc, cb) {
  clear(wrap);
  wrap._doc = doc;
  if (!doc) return;
  var loc = localOrderInfo(doc);
  var cached = (S.orderLive[doc] && S.orderLive[doc].info) || loc || S.orderCache[doc];
  if (cached) drawOrder(wrap, doc, cached, !S.orderLive[doc] && !loc);
  else wrap.appendChild(h('div', { class: 'oc' }, h('div', { class: 'oc-h' }, h('div', { class: 'sk', style: { height: '20px', width: '60%' } }),
    h('div', { class: 'sk', style: { height: '12px', width: '40%', marginTop: '8px' } })),
    h('div', { style: { padding: '12px 16px' } }, h('div', { class: 'sk', style: { height: '36px', marginBottom: '8px' } }), h('div', { class: 'sk', style: { height: '36px' } }))));
  loadOrder(doc).then(function (info) {
    if (wrap._doc !== doc) return;
    if (info) drawOrder(wrap, doc, info, false);
    else if (!cached) { clear(wrap); if (!online()) wrap.appendChild(h('div', { class: 'banner warn' }, icon('wifioff', 'ico'), h('div', null, 'Offline — order details nahi dikh rahe, photo fir bhi le sakte ho.'))); }
    if (cb) cb(info);
  });
}
function drawOrder(wrap, doc, info, stale) {
  clear(wrap);
  if (!info.found) {
    wrap.appendChild(h('div', { class: 'banner warn' }, icon('alert', 'ico'), h('div', null, h('b', null, doc + ' sheet me nahi mila.'),
      h('div', null, info.noSheet ? 'Order sheet connect nahi hai (Admin > Order Sheet).' : 'Number check karo — photo fir bhi upload ho sakti hai.'),
      info.uploaded && info.uploaded.count ? h('div', null, '📷 Is doc ki ' + info.uploaded.count + ' photo pehle se Drive me hai.') : null)));
    return;
  }
  var tk = ticks(doc), items = info.items || [], showAll = items.length <= 5;
  var chips = h('div', { class: 'oc-chips' });
  if (info.status && info.status.boxes) chips.appendChild(h('span', { class: 'badge b-brand' }, '📦 ' + info.status.boxes + ' box'));
  if (info.status && info.status.dispatch && !/not found/i.test(info.status.dispatch)) chips.appendChild(courierChip(info.status.dispatch));
  if (info.status && info.status.packing) chips.appendChild(h('span', { class: 'badge ' + (/done/i.test(info.status.packing) ? 'b-ok' : 'b-warn') }, 'Packing: ' + info.status.packing));
  var up = info.uploaded || { count: 0, boxes: [] };
  chips.appendChild(h('span', { class: 'badge ' + (up.count ? 'b-ok' : 'b-mute') }, '📷 ' + up.count + ' uploaded' + (up.boxes && up.boxes.length ? ' (Box ' + compactNums(up.boxes) + ')' : '')));
  if (stale) chips.appendChild(h('span', { class: 'badge b-warn' }, 'offline copy'));
  var list = h('div', { class: 'oc-items' });
  function drawItems() {
    clear(list);
    list.appendChild(h('div', { class: 'it hd' }, h('div', { class: 'pm' }, 'SKU  ·  ' + tr('Product')), h('div', null, 'Qty')));
    items.forEach(function (it, i) {
      if (!showAll && i >= 4) return;
      var row = h('div', { class: 'it' },
        h('div', { class: 'pm' }, h('div', { class: 'pn sku' }, it.sku || it.product), it.sku && it.product ? h('div', { class: 'sk2' }, it.product) : null),
        h('div', { class: 'q' }, fmtQty(it.qty)));
      list.appendChild(row);
    });
  }
  drawItems();
  var foot = h('div', { class: 'oc-f' }, h('span', null, items.length + ' SKU · Total ' + fmtQty(info.totalQty) + ' pcs'),
    items.length > 5 ? h('button', { onclick: function () { showAll = !showAll; drawItems(); this.textContent = showAll ? 'Kam dikhao' : 'Sab ' + items.length + ' dikhao'; } }, 'Sab ' + items.length + ' dikhao') : null);
  wrap.appendChild(h('div', { class: 'oc' },
    h('div', { class: 'oc-h' }, h('div', { class: 'oc-party' }, info.party || doc), h('div', { class: 'oc-meta' }, doc + (info.date ? ' · ' + info.date + (info.time ? ' ' + info.time : '') : '')), chips),
    items.length ? list : null, items.length ? foot : null));
}
function fmtQty(q) { q = Number(q) || 0; return Math.round(q) === q ? String(q) : q.toFixed(2); }
function compactNums(arr) {
  var a = arr.slice().sort(function (x, y) { return x - y; }), out = [], s = null, p = null;
  a.forEach(function (n) { if (s === null) { s = p = n; } else if (n === p + 1) p = n; else { out.push(s === p ? s : s + '-' + p); s = p = n; } });
  if (s !== null) out.push(s === p ? s : s + '-' + p);
  return out.join(',');
}
