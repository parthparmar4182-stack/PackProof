/* =====================================================================
 *  PRODUCT MASTER
 *  Built-in: src/data/products.json (embedded at build time)
 *     {products:[{sku,name,case,cases,ean,boxes:[{l,b,h,kg,case}],img}], cartons:[..]}
 *  On top: the admin's catalog from the server (Admin > Products, Excel
 *  import, new SKUs added by packers). Stored on the phone ('pp5_cat'),
 *  downloaded again only when its version changes.
 * ===================================================================== */
var PRODUCT_BASE = (function () {
  var raw = {{PRODUCTS_JSON}};
  return Array.isArray(raw) ? { products: raw, cartons: [] } : raw;
})();
var CAT = ls.get('pp5_cat', null) || { ver: '0', products: {}, logos: {} };
var PRODUCTS = { list: [], by: {}, cartons: PRODUCT_BASE.cartons || [] };
function uniqNums(a) { var o = []; (a || []).forEach(function (x) { x = parseInt(x, 10); if (x > 0 && o.indexOf(x) < 0) o.push(x); }); return o; }
function rebuildProducts() {
  var by = {}, list = [];
  PRODUCT_BASE.products.forEach(function (p) {
    var q = Object.assign({}, p); q.sku = p.sku.toUpperCase();
    q.cases = uniqNums(p.cases && p.cases.length ? p.cases : [p.case]); q.base = true;
    by[q.sku] = q;
  });
  var ov = (CAT && CAT.products) || {};
  Object.keys(ov).forEach(function (k) {
    var o = ov[k], sku = k.toUpperCase();
    if (o.del) { delete by[sku]; return; }
    var q = by[sku] ? Object.assign({}, by[sku]) : { sku: sku, name: '', cases: [] };
    ['name', 'ean', 'boxes', 'isNew', 'by', 'at'].forEach(function (f) { if (o[f] != null && o[f] !== '') q[f] = o[f]; });
    if (o.cases && o.cases.length) q.cases = uniqNums(o.cases);
    if (o.img) q.imgData = o.img;
    q.edited = true;
    by[sku] = q;
  });
  Object.keys(by).forEach(function (k) {
    var q = by[k]; q.case = q.cases[0] || 0;
    if (!q.name) q.name = k.replace(/_/g, ' ');
    list.push(q);
  });
  list.sort(function (a, b) { return a.sku.localeCompare(b.sku); });
  PRODUCTS.list = list; PRODUCTS.by = by; PRODUCTS.eans = null;
}
rebuildProducts();
function setCatalog(r) {
  CAT = { ver: r.ver, products: r.products || {}, logos: r.logos || {} };
  ls.set('pp5_cat', CAT); rebuildProducts();
}
var CATSYNC = { busy: null };
// Called after login / settings refresh: downloads the catalog only when it changed.
function syncCatalog(force) {
  if (!online() || !hasGAS() || !S.sess) return Promise.resolve(false);
  var want = S.settings && S.settings.catVer;
  if (!force && want != null && String(want) === String(CAT.ver)) return Promise.resolve(false);
  if (CATSYNC.busy) return CATSYNC.busy;
  CATSYNC.busy = api('getCatalog', force ? '' : CAT.ver).then(function (r) {
    CATSYNC.busy = null;
    if (!r.ok || r.same) return false;
    setCatalog(r);
    if (S.screen === 'pack' && typeof renderPack === 'function') renderPack();
    return true;
  }, function () { CATSYNC.busy = null; return false; });
  return CATSYNC.busy;
}
function product(sku) { return PRODUCTS.by[String(sku || '').toUpperCase()] || null; }
function prodImgSrc(sku) {
  var p = product(sku); if (!p) return '';
  if (p.imgData) return p.imgData;
  return p.img ? 'assets/products/' + p.sku + '.webp' : '';
}
// EAN -> SKU (master file, then catalog, admin EAN overrides win).
function eanMap() {
  if (PRODUCTS.eans && PRODUCTS.eansFor === S.settings.eans) return PRODUCTS.eans;
  var m = {}, extra = (S.settings && S.settings.eans) || {};
  PRODUCTS.list.forEach(function (p) { if (p.ean) m[String(p.ean)] = p.sku; });
  Object.keys(extra).forEach(function (sku) { m[String(extra[sku])] = sku.toUpperCase(); });
  PRODUCTS.eans = m; PRODUCTS.eansFor = S.settings.eans;
  return m;
}
function eanOf(sku) {
  sku = String(sku || '').toUpperCase();
  var extra = (S.settings && S.settings.eans) || {};
  if (extra[sku]) return String(extra[sku]);
  var p = product(sku); return p && p.ean ? String(p.ean) : '';
}
// "DTDG_FCW_BEST_70G" -> family "DTDG_FCW_BEST", size "70G". Used to warn
// when one DOC has two sizes of the same product (the #1 packing mistake).
function skuParts(sku) {
  sku = String(sku || '').toUpperCase();
  var m = sku.match(/^(.*)_(\d+(?:\.\d+)?\s*(?:G|GM|ML|L|KG|PCS?)?)$/);
  return m ? { fam: m[1], size: m[2].replace(/GM$/, 'G') } : { fam: sku, size: '' };
}
function casesOf(sku) { var p = product(sku); return p ? p.cases.slice() : []; }
// Best way to pack qty with the case sizes this SKU comes in.
// 144 with cases [72,48] -> {full:true, n:2, c:72}  ("2 case × 72")
// 100 with [48]          -> {full:false, n:2, c:48, loose:4}
function casePlan(sku, qty) {
  qty = Number(qty) || 0;
  var cs = casesOf(sku).sort(function (a, b) { return b - a; });
  if (!cs.length || qty <= 0) return null;
  for (var i = 0; i < cs.length; i++) if (qty % cs[i] === 0) return { full: true, n: qty / cs[i], c: cs[i], loose: 0, multi: cs.length > 1 };
  // Two case sizes together (e.g. 1×72 + 1×48 = 120).
  if (cs.length > 1) {
    for (var a = 0; a < cs.length; a++) for (var b = a + 1; b < cs.length; b++)
      for (var na = Math.floor(qty / cs[a]); na >= 1; na--) {
        var rest = qty - na * cs[a];
        if (rest > 0 && rest % cs[b] === 0) return { full: true, n: na, c: cs[a], n2: rest / cs[b], c2: cs[b], loose: 0, multi: true };
      }
  }
  var c = cs[cs.length - 1];
  for (var j = 0; j < cs.length; j++) if (qty >= cs[j]) { c = cs[j]; break; }
  var n = Math.floor(qty / c);
  return { full: false, n: n, c: c, loose: qty - n * c, multi: cs.length > 1 };
}
function caseText(sku, qty) {
  var pl = casePlan(sku, qty);
  if (!pl) return '';
  var t;
  if (pl.n2) t = pl.n + ' case × ' + pl.c + ' + ' + pl.n2 + ' case × ' + pl.c2;
  else if (!pl.n) t = 'Loose ' + pl.loose + ' pcs (1 case = ' + pl.c + ')';
  else t = pl.n + ' case × ' + pl.c + (pl.loose ? ' + ' + pl.loose + ' loose' : '');
  return t;
}
function boxesOf(sku) { var p = product(sku); return p && p.boxes ? p.boxes : []; }
function dimText(b) { return [b.l, b.b, b.h].map(function (x) { return x || '–'; }).join(' × ') + ' cm' + (b.kg ? ' · ' + b.kg + ' kg' : ''); }
// "best 30" -> every product whose SKU or name has all the words.
function searchProducts(q, max) {
  var words = String(q || '').toUpperCase().replace(/[_\-]/g, ' ').split(/\s+/).filter(String);
  if (!words.length) return [];
  var out = PRODUCTS.list.filter(function (p) {
    var hay = (p.sku.replace(/_/g, ' ') + ' ' + p.name).toUpperCase().replace(/(\d)\s+(G|ML|GM)\b/g, '$1$2');
    return words.every(function (w) { return hay.indexOf(w) >= 0; });
  });
  return out.slice(0, max || 60);
}
function prodThumb(sku, size) {
  var src = prodImgSrc(sku);
  var w = h('div', { class: 'pth', style: { width: size + 'px', height: size + 'px' } });
  if (src) { var im = h('img', { src: src, alt: '', loading: 'lazy' }); im.onerror = function () { im.remove(); w.classList.add('noimg'); w.textContent = '📦'; }; w.appendChild(im); }
  else { w.classList.add('noimg'); w.textContent = '📦'; }
  return w;
}

/* ---------- feedback sounds (no files: WebAudio) ---------- */
var SND = { ctx: null };
function beep(kind) {
  try {
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    var ctx = SND.ctx || (SND.ctx = new C());
    if (ctx.state === 'suspended') ctx.resume();
    var seq = kind === 'err' ? [[220, .16], [160, .22]] : kind === 'done' ? [[660, .09], [880, .09], [1320, .16]] : [[1046, .08]];
    var t = ctx.currentTime;
    seq.forEach(function (s) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = kind === 'err' ? 'square' : 'sine'; o.frequency.value = s[0];
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'err' ? .25 : .3, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + s[1]);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + s[1] + .02); t += s[1] + .02;
    });
  } catch (e) {}
}
