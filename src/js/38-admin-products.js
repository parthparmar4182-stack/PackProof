/* =====================================================================
 *  ADMIN > PRODUCTS  (master data: SKU, name, case sizes, dimension,
 *  weight, EAN, photo) + Excel / CSV import with a preview.
 *  Excel is read on the phone (tiny .xlsx reader, no library).
 * ===================================================================== */
SCR.products = {
  build: function (el) {
    el.appendChild(topbar('Products', 'Master data', 'admin',
      h('button', { class: 'ib', 'aria-label': 'Naya', onclick: function () { productEditSheet(null); } }, icon('plus'))));
    var q = h('input', { class: 'inp', id: 'pr-q', placeholder: 'SKU / naam dhoondho', autocomplete: 'off' });
    q.addEventListener('input', function () { drawProducts(); });
    var fi = h('input', { type: 'file', id: 'pr-file', accept: '.xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', style: { display: 'none' } });
    fi.addEventListener('change', function () { var f = fi.files && fi.files[0]; fi.value = ''; if (f) importProductsFile(f); });
    el.appendChild(h('div', { class: 'v5p' },
      h('div', { class: 'pr-acts' },
        h('button', { class: 'btn btn-p btn-sm', onclick: function () { fi.click(); } }, icon('file'), 'Excel / CSV import'),
        h('button', { class: 'btn btn-g btn-sm', onclick: downloadProductsCsv }, icon('download'), 'Template / export')),
      fi,
      h('div', { class: 'srch' }, icon('search', 'ico'), q),
      h('div', { class: 'chips', id: 'pr-f' }),
      h('div', { id: 'pr-list' })));
  },
  show: function () {
    if (!isAdmin()) { go('home'); return; }
    syncCatalog(true).then(function (ch) { if (ch && S.screen === 'products') drawProducts(); });
    drawProducts();
  }
};
var PR_FILTERS = [['all', 'Sab'], ['new', 'Packer ne add kiye'], ['noimg', 'Photo nahi'], ['noean', 'EAN nahi'], ['multi', '2+ case size'], ['nodim', 'Dimension nahi'], ['nocase', 'Case size nahi']];
function prMatch(p, f) {
  if (f === 'new') return !!p.isNew;
  if (f === 'noimg') return !prodImgSrc(p.sku);
  if (f === 'noean') return !eanOf(p.sku);
  if (f === 'multi') return (p.cases || []).length > 1 || (p.boxes || []).length > 1;
  if (f === 'nodim') return !(p.boxes && p.boxes.length);
  if (f === 'nocase') return !(p.cases && p.cases.length);
  return true;
}
function drawProducts() {
  var fw = clear($('pr-f')), w = clear($('pr-list'));
  var f = S.prFilter || 'all';
  PR_FILTERS.forEach(function (x) {
    var n = PRODUCTS.list.filter(function (p) { return prMatch(p, x[0]); }).length;
    if (x[0] !== 'all' && !n) return;
    fw.appendChild(h('button', { class: 'chip' + (f === x[0] ? ' on' : ''), onclick: function () { S.prFilter = x[0]; drawProducts(); } }, x[1] + ' ' + n));
  });
  var q = ($('pr-q') || {}).value || '';
  var list = (q.trim() ? searchProducts(q, 500) : PRODUCTS.list).filter(function (p) { return prMatch(p, f); });
  w.appendChild(h('div', { class: 'hint' }, list.length + ' products' + (CAT.ver && CAT.ver !== '0' ? ' · last change ' + new Date(+CAT.ver).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')));
  var l = h('div', { class: 'pr-rows' });
  list.slice(0, 300).forEach(function (p) {
    l.appendChild(h('button', { class: 'list-row pr-row', onclick: function () { productEditSheet(p); } }, prodThumb(p.sku, 46),
      h('div', { class: 'm' }, h('div', { class: 't' }, p.name), h('div', { class: 's mono' }, p.sku),
        h('div', { class: 'pr-tags' },
          (p.cases || []).length ? h('span', null, '📦 ' + p.cases.join(' / ')) : h('span', { class: 'w' }, 'case ?'),
          (p.boxes || []).length ? h('span', null, '📐 ' + p.boxes.length + ' box') : null,
          eanOf(p.sku) ? h('span', null, '▮▯ EAN') : null,
          p.isNew ? h('span', { class: 'n' }, 'NEW · ' + (p.by || '')) : null)),
      icon('chev', 'chev')));
  });
  w.appendChild(l);
}
// Add / edit one product. Saves to the server catalog (all phones get it).
function productEditSheet(p) {
  var isNew = !p, d = p ? JSON.parse(JSON.stringify({ sku: p.sku, name: p.name, ean: eanOf(p.sku), cases: p.cases || [], boxes: p.boxes || [] })) : { sku: '', name: '', ean: '', cases: [], boxes: [] };
  var img = null;
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, isNew ? 'Naya product' : d.sku));
    if (p && p.isNew) sh.appendChild(h('div', { class: 'banner warn' }, icon('alert', 'ico'), h('div', null, h('b', null, 'Packer ne add kiya: ' + (p.by || '')), h('div', null, 'Check karke Save karo — NEW tag hat jayega.'))));
    var pv = h('button', { class: 'ns-ph', onclick: function () { fi.click(); } }, p && prodImgSrc(p.sku) ? h('img', { src: prodImgSrc(p.sku) }) : icon('camera'), h('span', null, 'Photo badlo'));
    if (p && prodImgSrc(p.sku)) pv.classList.add('has');
    var fi = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    fi.addEventListener('change', function () { var f = fi.files && fi.files[0]; if (!f) return; smallImage(f, 256, 0.72).then(function (u) { img = u; clear(pv); pv.appendChild(h('img', { src: u })); pv.classList.add('has'); }, function (e) { toast(e.message, true); }); });
    var sku = h('input', { class: 'inp', value: d.sku, placeholder: 'SKU', autocapitalize: 'characters' }); if (!isNew) sku.readOnly = true;
    var nm = h('input', { class: 'inp', value: d.name, placeholder: 'Product naam' });
    var ean = h('input', { class: 'inp', value: d.ean, placeholder: 'EAN (13 digit)', inputmode: 'numeric' });
    var cs = h('input', { class: 'inp', value: d.cases.join(', '), placeholder: 'Case size — ek se zyada ho to comma: 72, 48', inputmode: 'numeric' });
    var bw = h('div', { class: 'pr-boxes' });
    function drawBoxes() {
      clear(bw);
      d.boxes.forEach(function (b, i) {
        function num(k, ph) { var x = h('input', { class: 'inp', value: b[k] || '', placeholder: ph, inputmode: 'decimal' }); x.addEventListener('input', function () { b[k] = x.value; }); return x; }
        bw.appendChild(h('div', { class: 'pr-box' }, h('span', { class: 'pr-bn' }, 'Box ' + (i + 1)), num('l', 'L cm'), num('b', 'B cm'), num('h', 'H cm'), num('kg', 'kg'), num('case', 'pcs'),
          h('button', { class: 'ib', onclick: function () { d.boxes.splice(i, 1); drawBoxes(); } }, icon('trash'))));
      });
      if (d.boxes.length < 8) bw.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { d.boxes.push({}); drawBoxes(); } }, icon('plus'), 'Box size add karo'));
    }
    drawBoxes();
    add(sh, [pv, fi, h('label', { class: 'lb' }, 'SKU'), sku, h('label', { class: 'lb' }, 'Naam'), nm, h('label', { class: 'lb' }, 'EAN'), ean,
      h('label', { class: 'lb' }, 'Case size'), cs, h('label', { class: 'lb' }, 'Dimension + weight (har case box ka)'), h('div', { class: 'hint' }, 'Ek SKU ke 2–4 box ho sakte hain. "pcs" = us box me kitne pcs aate hain.'), bw]);
    var save = h('button', { class: 'btn btn-p', onclick: function () {
      var row = { sku: sku.value.trim(), name: nm.value.trim(), ean: ean.value.replace(/\D/g, ''), cases: cs.value,
        boxes: d.boxes.map(function (b) { return { l: b.l, b: b.b, h: b.h, kg: b.kg, case: b.case }; }) };
      if (img) row.img = img;
      if (!/^[A-Za-z0-9][A-Za-z0-9_\-. ]{2,39}$/.test(row.sku)) { toast('SKU sahi likho', true); return; }
      if (row.ean && !/^\d{8,14}$/.test(row.ean)) { toast('EAN 8–14 digit', true); return; }
      save.disabled = true; save.textContent = 'Save ho raha hai…';
      api('adminSaveProducts', { upsert: [row] }).then(function (r) {
        save.disabled = false; save.textContent = 'Save karo';
        if (!r.ok) { toast(r.error, true); return; }
        setCatalog(r); S.settings.catVer = r.ver; closeSheet(); drawProducts(); toast('✅ ' + row.sku.toUpperCase() + ' save ho gaya');
      });
    } }, icon('check'), 'Save karo');
    sh.appendChild(save);
    if (!isNew) sh.appendChild(h('button', { class: 'btn btn-od btn-sm', onclick: function () {
      confirmBox(d.sku + ' hatayein?', 'Ye product list se hat jayega (purane orders par asar nahi).', 'Hatao', true).then(function (y) {
        if (!y) return;
        api('adminSaveProducts', { remove: [d.sku] }).then(function (r) { if (!r.ok) { toast(r.error, true); return; } setCatalog(r); S.settings.catVer = r.ver; drawProducts(); toast(d.sku + ' hata diya'); });
      });
    } }, icon('trash'), 'Product hatao'));
  });
}

/* ---------- Excel / CSV ---------- */
// Column names we understand (any order, any case). Missing columns = untouched.
var IMPORT_COLS = {
  sku: [/^SKU/], name: [/^PRODUCT ?NAME/, /^NAME$/, /^PRODUCT$/, /^DESCRIPTION/], cases: [/^CASE ?SIZE/, /^CASE/, /^PCS ?PER ?CASE/],
  ean: [/^EAN/, /^BARCODE/], l: [/^LENGTH/, /^L$/, /^LEN/], b: [/^BREADTH/, /^WIDTH/, /^B$/, /^W$/], h: [/^HEIGHT/, /^H$/],
  kg: [/^DEAD ?WEIGHT/, /^WEIGHT/, /^WT/, /^KG/]
};
function importProductsFile(f) {
  busy('File padh rahe hain…');
  var p = /\.csv$/i.test(f.name) || /csv/.test(f.type) ? f.text().then(parseCsv) : readXlsx(f);
  p.then(function (rows) { unbusy(); importPreview(planImport(rows), f.name); }, function (e) { unbusy(); toast('File nahi padh paye: ' + (e && e.message || e), true); });
}
function planImport(rows) {
  rows = (rows || []).filter(function (r) { return r && r.some(function (c) { return String(c == null ? '' : c).trim(); }); });
  if (rows.length < 2) throw new Error('File khali hai');
  var head = rows[0].map(function (x) { return String(x == null ? '' : x).toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim(); });
  var col = {};
  Object.keys(IMPORT_COLS).forEach(function (k) {
    for (var i = 0; i < head.length; i++) if (IMPORT_COLS[k].some(function (rx) { return rx.test(head[i]); }) && !Object.keys(col).some(function (o) { return col[o] === i; })) { col[k] = i; break; }
  });
  if (col.sku == null) throw new Error('"SKU" column nahi mila (pehli row me heading chahiye)');
  var hasDim = col.l != null || col.b != null || col.h != null || col.kg != null;
  var by = {}, order = [], bad = [];
  rows.slice(1).forEach(function (r, ri) {
    var raw = String(r[col.sku] == null ? '' : r[col.sku]).trim();
    if (!raw) return;
    var sku = raw.toUpperCase().replace(/\s+/g, '_');
    if (!/^[A-Z0-9][A-Z0-9_\-.]{2,39}$/.test(sku)) { bad.push('Row ' + (ri + 2) + ': ' + raw); return; }
    var o = by[sku];
    if (!o) { o = by[sku] = { sku: sku, boxes: [], cases: [] }; order.push(sku); }
    if (col.name != null && String(r[col.name] || '').trim()) o.name = String(r[col.name]).trim();
    if (col.ean != null && String(r[col.ean] || '').replace(/\D/g, '')) o.ean = String(r[col.ean]).replace(/\.0+$/, '').replace(/\D/g, '');
    var cc = col.cases != null ? String(r[col.cases] == null ? '' : r[col.cases]).split(/[^\d]+/).map(Number).filter(function (x) { return x > 0; }) : [];
    cc.forEach(function (x) { if (o.cases.indexOf(x) < 0) o.cases.push(x); });
    if (hasDim) {
      var n = function (k) { var v = col[k] != null ? parseFloat(r[col[k]]) : 0; return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0; };
      var b = { l: n('l'), b: n('b'), h: n('h'), kg: n('kg') };
      if (cc.length === 1) b.case = cc[0];
      if (b.l || b.b || b.h || b.kg) o.boxes.push(b);
    }
  });
  var plan = { add: [], change: [], same: 0, bad: bad, hasDim: hasDim, cols: Object.keys(col), cartons: [] };
  order.forEach(function (sku) {
    var o = by[sku], cur = product(sku), row = { sku: sku };
    if (/CART|^B\d_BOX$|_BOX$/.test(sku) && !cur) { plan.cartons.push(sku); return; } // empty cartons live in Box size, not in products
    if (o.name) row.name = o.name;
    if (o.ean) row.ean = o.ean;
    if (o.cases.length) row.cases = o.cases;
    if (hasDim && o.boxes.length) row.boxes = o.boxes;
    if (!cur) { plan.add.push(row); return; }
    var diff = [];
    if (row.name && row.name !== cur.name) diff.push('naam');
    if (row.ean && row.ean !== eanOf(sku)) diff.push('EAN');
    if (row.cases && row.cases.join(',') !== (cur.cases || []).join(',')) diff.push('case ' + (cur.cases || []).join('/') + ' → ' + row.cases.join('/'));
    if (row.boxes && JSON.stringify(row.boxes) !== JSON.stringify(cur.boxes || [])) diff.push((row.boxes.length) + ' box dimension');
    if (diff.length) { row._diff = diff; plan.change.push(row); } else plan.same++;
  });
  return plan;
}
function importPreview(plan, fname) {
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'Import preview'));
    sh.appendChild(h('div', { class: 'sh-sub' }, fname + ' · columns: ' + plan.cols.join(', ')));
    if (plan.cartons.length) sh.appendChild(h('div', { class: 'hint' }, 'Khali carton rows chhod di: ' + plan.cartons.join(', ')));
    sh.appendChild(h('div', { class: 'imp-k' },
      h('div', { class: 'ok' }, h('b', null, plan.add.length), h('small', null, 'naye')),
      h('div', { class: 'warn' }, h('b', null, plan.change.length), h('small', null, 'badlenge')),
      h('div', null, h('b', null, plan.same), h('small', null, 'same')),
      plan.bad.length ? h('div', { class: 'err' }, h('b', null, plan.bad.length), h('small', null, 'galat')) : null));
    var l = h('div', { class: 'imp-list' });
    plan.add.slice(0, 40).forEach(function (r) { l.appendChild(h('div', { class: 'imp-r add' }, h('b', null, '+ ' + r.sku), h('span', null, [r.name, r.cases ? 'case ' + r.cases.join('/') : '', r.boxes ? r.boxes.length + ' box' : ''].filter(String).join(' · ')))); });
    plan.change.slice(0, 60).forEach(function (r) { l.appendChild(h('div', { class: 'imp-r ch' }, h('b', null, '~ ' + r.sku), h('span', null, r._diff.join(' · ')))); });
    plan.bad.slice(0, 10).forEach(function (t) { l.appendChild(h('div', { class: 'imp-r bad' }, h('b', null, '✗'), h('span', null, t))); });
    sh.appendChild(l);
    var up = plan.add.concat(plan.change).map(function (r) { var x = Object.assign({}, r); delete x._diff; return x; });
    var tip = plan.add.some(function (r) { return !r.cases; }) ? h('div', { class: 'hint' }, 'Kuch naye SKU ka case size file me nahi hai — baad me Products me daal dena.') : null;
    if (tip) sh.appendChild(tip);
    var go2 = h('button', { class: 'btn btn-p', disabled: !up.length, onclick: function () {
      go2.disabled = true; busy('Save ho raha hai… 0 / ' + up.length);
      var i = 0, last = null;
      (function next() {
        var part = up.slice(i, i + 150);
        if (!part.length) { unbusy(); if (last) { setCatalog(last); S.settings.catVer = last.ver; } closeSheet(); drawProducts(); toast('✅ ' + up.length + ' products save ho gaye'); return; }
        api('adminSaveProducts', { upsert: part }).then(function (r) {
          if (!r.ok) { unbusy(); go2.disabled = false; toast(r.error, true); return; }
          last = r; i += part.length; busy('Save ho raha hai… ' + i + ' / ' + up.length); next();
        });
      })();
    } }, icon('check'), up.length ? up.length + ' products save karo' : 'Kuch naya nahi');
    sh.appendChild(go2);
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Cancel'));
  });
}
function csvCell(v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
// One row per box (same format the import reads back).
function downloadProductsCsv() {
  var out = [['SKU', 'PRODUCT NAME', 'CASE SIZE', 'EAN', 'LENGTH', 'BREADTH', 'HEIGHT', 'DEAD WEIGHT']];
  PRODUCTS.list.forEach(function (p) {
    var bx = p.boxes && p.boxes.length ? p.boxes : [{}];
    bx.forEach(function (b) { out.push([p.sku, p.name, b.case || (p.cases || []).join(', '), eanOf(p.sku), b.l || '', b.b || '', b.h || '', b.kg || '']); });
  });
  var blob = new Blob(['\ufeff' + out.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n')], { type: 'text/csv' });
  var a = h('a', { href: URL.createObjectURL(blob), download: 'packproof-products.csv' });
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function parseCsv(t) {
  t = String(t || '').replace(/^\ufeff/, '');
  var rows = [], row = [], cur = '', q = false;
  for (var i = 0; i < t.length; i++) {
    var c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
// Minimal .xlsx reader: unzip (DecompressionStream) + first sheet + shared strings.
function readXlsx(file) {
  if (!window.DecompressionStream) return Promise.reject(new Error('Ye browser Excel nahi padh sakta — CSV save karke do'));
  return file.arrayBuffer().then(function (buf) {
    var z = unzipIndex(new DataView(buf));
    var want = function (re) { var k = Object.keys(z).filter(function (n) { return re.test(n); }).sort()[0]; return k ? inflateEntry(buf, z[k]) : Promise.resolve(''); };
    return Promise.all([want(/^xl\/sharedStrings\.xml$/), want(/^xl\/workbook\.xml$/), want(/^xl\/_rels\/workbook\.xml\.rels$/)]).then(function (a) {
      var target = 'xl/worksheets/sheet1.xml';
      try {
        var wb = new DOMParser().parseFromString(a[1], 'application/xml'), rel = new DOMParser().parseFromString(a[2], 'application/xml');
        var s1 = wb.getElementsByTagName('sheet')[0], rid = s1 && (s1.getAttribute('r:id') || s1.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
        Array.prototype.forEach.call(rel.getElementsByTagName('Relationship'), function (r) { if (r.getAttribute('Id') === rid) { var t = r.getAttribute('Target').replace(/^\//, ''); target = /^xl\//.test(t) ? t : 'xl/' + t; } });
      } catch (e) {}
      if (!z[target]) target = Object.keys(z).filter(function (n) { return /^xl\/worksheets\/sheet\d+\.xml$/.test(n); }).sort()[0];
      if (!target) throw new Error('Sheet nahi mili');
      return inflateEntry(buf, z[target]).then(function (xml) { return sheetRows(xml, sharedStrings(a[0])); });
    });
  });
}
function unzipIndex(dv) {
  var n = dv.byteLength, eocd = -1;
  for (var i = n - 22; i >= Math.max(0, n - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Ye .xlsx file nahi lagti');
  var cnt = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true), out = {};
  var dec = new TextDecoder();
  for (var k = 0; k < cnt; k++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    var method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true), nlen = dv.getUint16(off + 28, true),
      xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true), loc = dv.getUint32(off + 42, true);
    var name = dec.decode(new Uint8Array(dv.buffer, off + 46, nlen));
    out[name] = { method: method, csize: csize, loc: loc };
    off += 46 + nlen + xlen + clen;
  }
  return out;
}
function inflateEntry(buf, e) {
  var dv = new DataView(buf), l = e.loc;
  var start = l + 30 + dv.getUint16(l + 26, true) + dv.getUint16(l + 28, true);
  var data = new Uint8Array(buf, start, e.csize);
  if (e.method === 0) return Promise.resolve(new TextDecoder().decode(data));
  var ds = new DecompressionStream('deflate-raw');
  var w = ds.writable.getWriter(); w.write(data); w.close();
  return new Response(ds.readable).arrayBuffer().then(function (b) { return new TextDecoder().decode(b); });
}
function sharedStrings(xml) {
  if (!xml) return [];
  var d = new DOMParser().parseFromString(xml, 'application/xml');
  return Array.prototype.map.call(d.getElementsByTagName('si'), function (si) {
    return Array.prototype.map.call(si.getElementsByTagName('t'), function (t) { return t.textContent; }).join('');
  });
}
function colIndex(ref) { var m = /^([A-Z]+)/.exec(ref || ''), n = 0; if (!m) return -1; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
function sheetRows(xml, ss) {
  var d = new DOMParser().parseFromString(xml, 'application/xml'), rows = [];
  Array.prototype.forEach.call(d.getElementsByTagName('row'), function (r) {
    var out = [], pos = 0;
    Array.prototype.forEach.call(r.getElementsByTagName('c'), function (c) {
      var ci = colIndex(c.getAttribute('r')); if (ci < 0) ci = pos; pos = ci + 1;
      var t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], val = v ? v.textContent : '';
      if (t === 's') val = ss[parseInt(val, 10)] || '';
      else if (t === 'inlineStr') { var is = c.getElementsByTagName('t')[0]; val = is ? is.textContent : ''; }
      else if (t === 'b') val = val === '1' ? 'TRUE' : 'FALSE';
      else if (val !== '' && !isNaN(val)) { var num = parseFloat(val); val = Math.abs(num) >= 1e11 ? BigIntSafe(val) : num; }
      out[ci] = val;
    });
    for (var i = 0; i < out.length; i++) if (out[i] === undefined) out[i] = '';
    rows.push(out);
  });
  return rows;
}
// EANs stored as numbers ("8.90123456789E12") -> plain digits.
function BigIntSafe(v) { var n = Number(v); return isFinite(n) ? n.toLocaleString('fullwide', { useGrouping: false }) : v; }
