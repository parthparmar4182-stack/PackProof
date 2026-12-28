/* =====================================================================
 *  NAVIGATION
 * ===================================================================== */
var NAV_SCREENS = { home: 'home', pack: 'pack', capture: 'capture', bulk: 'capture', uploads: 'uploads', history: 'history', manifest: 'home', overview: 'home', reship: 'capture', dispatch: 'dispatch', boxsize: 'home' };
var RESTORABLE = { pack: 1, capture: 1, bulk: 1, manifest: 1, uploads: 1, history: 1, overview: 1, reship: 1, dispatch: 1 };
var SCR = {};
var VT_OK = !!document.startViewTransition && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
if (VT_OK) document.documentElement.classList.add('vt');
function go(name, params, isBack) {
  // Smooth animated page change where the browser supports it. The real
  // switch is goNow(); it never starts another transition (no loop).
  if (VT_OK && S.screen && S.screen !== name && !document.hidden) {
    var done = false;
    var run = function () { if (done) return; done = true; goNow(name, params, isBack); };
    try { document.startViewTransition(run); } catch (e) { run(); }
    setTimeout(run, 400); // safety: if the transition is skipped, still switch
    return;
  }
  goNow(name, params, isBack);
}
function goNow(name, params, isBack) {
  if (typeof roleAllows === 'function' && !roleAllows(name)) name = 'home'; // dispatch role: Home + Dispatch only
  var prev = S.screen;
  S.screen = name;
  if (RESTORABLE[name] || name === 'home') { S.ui.screen = name; saveUI(); }
  var secs = document.querySelectorAll('.screen');
  for (var i = 0; i < secs.length; i++) secs[i].classList.remove('active', 'back');
  var el = $('scr-' + name);
  if (!el) return;
  if (isBack) el.classList.add('back');
  el.classList.add('active');
  var nav = $('bnav');
  if (NAV_SCREENS[name] && S.sess) {
    nav.className = 'show';
    var bs = nav.querySelectorAll('button:not(.nhide)');
    for (var k = 0; k < bs.length; k++) {
      var on = bs[k].getAttribute('data-go') === NAV_SCREENS[name];
      if (on && !bs[k].classList.contains('on')) { nav.style.setProperty('--ni', k); playIcon(bs[k].querySelector('svg')); }
      bs[k].classList.toggle('on', on);
    }
  } else nav.className = '';
  var s = SCR[name];
  if (s) {
    if (!el._built && s.build) { s.build(el); el._built = true; }
    if (s.show) s.show(el, params || {}, prev);
  }
  window.scrollTo(0, 0);
  setTimeout(function () { animateIcons(el); }, 30);
}
// Animated icons: every stroke icon "draws" itself, then does its own little
// move (home bounces, camera flashes, cloud lifts, clock ticks, truck drives…).
function playIcon(svg) {
  if (!svg || !svg.classList) return;
  svg.classList.remove('ia'); void svg.getBoundingClientRect(); svg.classList.add('ia');
}
function animateIcons(root) {
  if (!root || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var list = root.querySelectorAll('.top svg, .hm-act svg, .menu .mi svg, .hk-i svg, .ctile svg, .capbig svg, .banner svg, .act .ai svg');
  for (var i = 0; i < list.length && i < 40; i++) (function (s, d) { setTimeout(function () { playIcon(s); }, d); })(list[i], i * 35);
}
document.addEventListener('pointerdown', function (e) {
  var b = e.target.closest && e.target.closest('button');
  if (b) { var s = b.querySelector(':scope > svg, :scope > .ai > svg, :scope > .hk-i > svg'); if (s) playIcon(s); }
}, { passive: true });
window.addEventListener('scroll', function () {
  var t = document.querySelector('.screen.active .top');
  if (t) t.classList.toggle('scrolled', window.scrollY > 6);
}, { passive: true });
function topbar(title, sub, backTo, right) {
  var bar = h('div', { class: 'top' });
  if (backTo) bar.appendChild(h('button', { class: 'ib', 'aria-label': 'Back', onclick: function () { typeof backTo === 'function' ? backTo() : go(backTo, null, true); } }, icon('back')));
  var t = h('h1', null, title);
  if (sub) t.appendChild(h('span', { class: 'sub' }, sub));
  bar.appendChild(t);
  if (right) add(bar, right);
  return bar;
}
function onJobsChanged() {
  updateBadge();
  var s = SCR[S.screen];
  if (s && s.onJobs) s.onJobs($('scr-' + S.screen));
}
function updateBadge() {
  var pend = S.jobs.filter(function (j) { return mineJob(j) && (j.status === 'queued' || j.status === 'uploading' || j.status === 'retry' || j.status === 'blocked'); });
  var bad = pend.filter(function (j) { return j.status === 'blocked' || (j.status === 'retry' && (j.attempts || 0) >= 3); });
  var b = $('nav-badge');
  if (!pend.length) { b.className = 'nb hidden'; return; }
  b.textContent = pend.length;
  b.className = 'nb' + (bad.length ? '' : ' ok');
}
function jobsFor(filter) { return S.jobs.filter(filter); }
function draftsOf(group, doc) {
  return S.jobs.filter(function (j) { return j.status === 'draft' && mineJob(j) && j.group === group && (doc == null || j.doc === doc); });
}

/* ---------------------------------------------------------------------
 *  PHONE BACK BUTTON
 *  Back goes back inside the app (photo viewer → camera → sheet → screen's
 *  own Back → Home). Only on Home, a second Back within 2 s closes the app.
 *  One extra history entry is kept as a "guard"; after each Back it is put again.
 * ------------------------------------------------------------------- */
var BACK = { armed: false, exitAt: 0, t: null };
function backArm() {
  if (BACK.armed) return;
  try { history.pushState({ pp: 1 }, '', location.pathname + location.hash); BACK.armed = true; } catch (e) {}
}
function appBack() {
  var lb = $('lightbox'); if (lb && lb.classList.contains('show')) { lb.className = ''; return true; }
  if ($('cam') && $('cam').classList.contains('show')) { closeCamera(false); return true; }
  if ($('sheet') && $('sheet').classList.contains('show')) { closeSheet(); return true; }
  if ($('busy') && $('busy').className === 'show') return true;          // work in progress: stay
  var name = S.screen;
  if (!name || name === 'home' || name === 'login' || name === 'setup' || !S.sess) return false;
  var bb = document.querySelector('.screen.active .top .ib[aria-label="Back"]');
  if (bb) { bb.click(); return true; }
  go(NAV_SCREENS[name] && NAV_SCREENS[name] !== name ? NAV_SCREENS[name] : 'home', null, true);
  return true;
}
window.addEventListener('popstate', function () {
  BACK.armed = false;
  if (appBack()) { backArm(); return; }
  // Home (or login): ask for a second Back to close.
  if (Date.now() - BACK.exitAt < 2000) { try { history.back(); } catch (e) {} return; }
  BACK.exitAt = Date.now();
  toast('App band karne ke liye dobara Back dabao');
  clearTimeout(BACK.t); BACK.t = setTimeout(backArm, 2000);
});
// Arm on the first touch too (some phones ignore pushState before a user gesture).
document.addEventListener('pointerdown', function () { backArm(); }, { passive: true, capture: true });
