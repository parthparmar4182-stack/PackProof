/* =====================================================================
 *  PRODUCT MASTER  (src/data/products.json, embedded at build time)
 *  sku · name · case size · ean   — image: assets/products/<SKU>.webp
 *  Extra / corrected EANs can also come from Admin settings (S.settings.eans).
 * ===================================================================== */
var PRODUCTS = (function () {
  var list = {{PRODUCTS_JSON}};
  var by = {};
  list.forEach(function (p) { by[p.sku.toUpperCase()] = p; });
  return { list: list, by: by };
})();
function product(sku) { return PRODUCTS.by[String(sku || '').toUpperCase()] || null; }
function prodImgSrc(sku) { return product(sku) ? 'assets/products/' + String(sku).toUpperCase() + '.webp' : ''; }
// EAN -> SKU (master file first, admin overrides win).
function eanMap() {
  var m = {}, extra = (S.settings && S.settings.eans) || {};
  PRODUCTS.list.forEach(function (p) { if (p.ean) m[String(p.ean)] = p.sku.toUpperCase(); });
  Object.keys(extra).forEach(function (sku) { m[String(extra[sku])] = sku.toUpperCase(); });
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
function caseText(sku, qty) {
  var p = product(sku), c = p && p.case;
  qty = Number(qty) || 0;
  if (!c || qty <= 0) return '';
  var full = Math.floor(qty / c), loose = qty - full * c;
  if (!full) return 'Loose ' + loose + ' pcs (1 case = ' + c + ')';
  return full + ' case' + (full > 1 ? 's' : '') + (loose ? ' + ' + loose + ' loose' : '') + ' (1 case = ' + c + ')';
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
