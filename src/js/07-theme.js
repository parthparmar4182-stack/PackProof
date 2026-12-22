/* =====================================================================
 *  THEME — light/dark + colour palette (v5: emerald, sunset, midnight, ocean)
 * ===================================================================== */
var PALETTES = [
  { id: 'emerald', name: 'Emerald', sub: 'Hara + amber', a: '#14B8A6', b: '#0F766E', c: '#F59E0B', bar: '#0F766E' },
  { id: 'sunset', name: 'Sunset', sub: 'Coral + plum', a: '#FF9248', b: '#E8590C', c: '#8E2C4E', bar: '#E8590C' },
  { id: 'midnight', name: 'Midnight Gold', sub: 'Charcoal + gold', a: '#4B5563', b: '#1F2937', c: '#D4A017', bar: '#1F2937' },
  { id: 'ocean', name: 'Ocean', sub: 'Teal + mint', a: '#22D3EE', b: '#0E7490', c: '#10B981', bar: '#0E7490' }
];
function curPalette() { var p = ls.get('pp5_palette', 'emerald'); return PALETTES.some(function (x) { return x.id === p; }) ? p : 'emerald'; }
function paletteInfo(id) { return PALETTES.filter(function (x) { return x.id === id; })[0] || PALETTES[0]; }
function applyTheme(t) {
  document.body.setAttribute('data-theme', t);
  document.body.setAttribute('data-palette', curPalette());
  ls.set('pp3_theme', t);
  try { document.querySelector('meta[name=theme-color]').setAttribute('content', t === 'dark' ? '#0B1110' : paletteInfo(curPalette()).bar); } catch (e) {}
}
function applyPalette(id) { ls.set('pp5_palette', id); applyTheme(document.body.getAttribute('data-theme') || 'light'); }
function toggleTheme() { applyTheme(document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); }
function palettePicker() {
  var w = h('div', { class: 'pal' });
  function draw() {
    clear(w);
    PALETTES.forEach(function (p) {
      w.appendChild(h('button', { class: curPalette() === p.id ? 'on' : '', onclick: function () { vib(8); applyPalette(p.id); draw(); } },
        h('div', { class: 'sw2', style: { background: 'linear-gradient(135deg,' + p.a + ',' + p.b + ')' } }, h('i', { style: { background: p.c } })),
        h('b', null, p.name), h('small', null, p.sub)));
    });
  }
  draw();
  return w;
}
