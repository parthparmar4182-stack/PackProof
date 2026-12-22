/* =====================================================================
 *  THEME
 * ===================================================================== */
function applyTheme(t) {
  document.body.setAttribute('data-theme', t);
  ls.set('pp3_theme', t);
  try { document.querySelector('meta[name=theme-color]').setAttribute('content', t === 'dark' ? '#0B0B17' : '#5B4BF5'); } catch (e) {}
}
function toggleTheme() { applyTheme(document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); }
