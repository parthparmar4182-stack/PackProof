/* =====================================================================
 *  COURIER LOGOS
 *  Official logos (downloaded from each courier's own website) live in
 *  assets/couriers/. Names in the sheet are messy ("BLUDART", "DELHIERVY
 *  B2B"), so courierKey() maps any spelling to one logo.
 * ===================================================================== */
var COURIER_INFO = {
  amazon: { name: 'Amazon Shipping', bg: '#FFF7E8' },
  delhivery: { name: 'Delhivery', bg: '#FFF1F1' },
  bluedart: { name: 'Blue Dart', bg: '#FFF9DB' },
  dtdc: { name: 'DTDC', bg: '#EEF2FF' },
  xpressbees: { name: 'XpressBees', bg: '#FFF4E8' },
  shadowfax: { name: 'Shadowfax', bg: '#EAFBF3' }
};
function courierKey(n) {
  var s = String(n || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!s) return '';
  if (/AMAZON|^ATS/.test(s)) return 'amazon';
  if (/^DEL|DELHI|DLV/.test(s)) return 'delhivery';
  if (/^BLU|BLUEDART|BDART|DART/.test(s)) return 'bluedart';
  if (/DTDC/.test(s)) return 'dtdc';
  if (/XPRESS|XPRES|^XB/.test(s)) return 'xpressbees';
  if (/SHADOW|^SFX/.test(s)) return 'shadowfax';
  return '';
}
function courierLogoSrc(n) { var k = courierKey(n); return k ? 'assets/couriers/' + k + '.webp' : ''; }
// Logo tile: real logo on a soft card, or a coloured monogram for local couriers (TRV, Porter, Manual…).
function courierLogoCustom(n) {
  var L = (CAT && CAT.logos) || {}, u = String(n || '').trim().toUpperCase();
  return L[u] || L[u.replace(/\s*B2B$/, '')] || '';
}
function courierMark(n, size) {
  var k = courierKey(n), b2b = /B2B/i.test(n), cls = 'cmark' + (size ? ' ' + size : '');
  var el, cu = courierLogoCustom(n);
  if (cu) {
    el = h('span', { class: cls + ' logo', style: { background: '#fff' }, title: n }, h('img', { src: cu, alt: n, draggable: 'false' }));
  } else if (k) {
    el = h('span', { class: cls + ' logo', style: { background: COURIER_INFO[k].bg }, title: n },
      h('img', { src: courierLogoSrc(n), alt: COURIER_INFO[k].name, loading: 'lazy', draggable: 'false' }));
  } else {
    var nm = String(n || '?').trim();
    el = h('span', { class: cls + ' mono', style: { background: courierColor(nm) }, title: nm }, /^manual$/i.test(nm) ? icon('box') : initials(nm));
  }
  if (b2b) el.appendChild(h('i', { class: 'cm-tag' }, 'B2B'));
  return el;
}
// Small inline chip: logo + name, used in lists and order cards.
function courierChip(n) {
  return h('span', { class: 'cchip' }, courierMark(n, 'xs'), h('span', null, prettyCourier(n)));
}
function prettyCourier(n) {
  var k = courierKey(n), s = String(n || '').trim();
  if (!k) return s.length <= 4 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return COURIER_INFO[k].name + (/B2B/i.test(s) ? ' B2B' : '');
}
