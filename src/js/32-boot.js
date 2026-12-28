/* =====================================================================
 *  BOOT
 * ===================================================================== */
function wire() {
  document.addEventListener('click', ripple, true);
  $('lightbox').addEventListener('click', function () { this.className = ''; });
  $('sheetbg').addEventListener('click', closeSheet);
  var nb = $('bnav').querySelectorAll('button'), ics = ['home', 'box', 'camera', 'cloud', 'clock', 'truck'];
  for (var i = 0; i < nb.length; i++) {
    nb[i].replaceChild(icon(ics[i]), nb[i].querySelector('svg'));
    nb[i].addEventListener('click', function () {
      vib(6); var me2 = this; me2.classList.remove('tap'); void me2.offsetWidth; me2.classList.add('tap');
      go(this.getAttribute('data-go'));
    });
  }
  wireCamera();
  ['fi-cam', 'fi-gal', 'fi-multi'].forEach(function (id) {
    $(id).addEventListener('change', function () { var f = Array.prototype.slice.call(this.files || []); this.value = ''; onFiles(f); });
  });
  window.addEventListener('online', function () { updateNet(); toast('🌐 Internet wapas — upload chalu'); Outbox.kick(); });
  window.addEventListener('offline', function () { updateNet(); onJobsChanged(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      if (S.sess) syncPackIndex(false).then(function () { if (S.screen === 'home') drawHomeOverview(); });   // fresh list as soon as the app is back
      // Coming back after screen-off / switching apps: anything that was
      // mid-upload when the OS froze us is simply retried (server de-dupes).
      S.jobs.forEach(function (j) {
        if (j.status === 'uploading' && j.startedAt && Date.now() - j.startedAt > 200000) { delete Outbox.inflight[j.id]; patchJob(j.id, { status: 'retry', nextAt: 0 }); }
      });
      refreshJobs().then(function () { Outbox.kick(300); });
      if (S.screen === 'home') loadHomeStats();
    }
  });
  window.addEventListener('pageshow', function () { Outbox.kick(500); });
  window.addEventListener('beforeunload', function (e) {
    if (Outbox.active()) { e.preventDefault(); e.returnValue = 'Upload chal raha hai'; return e.returnValue; }
  });
  setInterval(function () { if (S.sess) Outbox.pump(); }, 15000);
  setInterval(function () { if (S.screen === 'uploads') renderUploads(); }, 5000);
}
function splashMsg(t) { var m = $('sp-msg'); if (m) m.textContent = t || ''; }
function hideSplash() {
  var s = $('splash');
  s.classList.add('out');
  setTimeout(function () { s.remove(); }, 650);
}
function boot() {
  applyTheme(ls.get('pp3_theme', 'light'));
  i18nStart();
  wire();
  var t0 = Date.now(), minSplash = 1700, fired = false, ready = null;
  // Tap the splash to skip the logo animation (once the app is ready).
  $('splash').addEventListener('click', function () { minSplash = 0; if (ready) ready(); });
  var bootRes = null;
  var serverP = hasGAS() && online() ? gs('getBoot', [], 12000).then(function (r) { bootRes = r; }, function () {}) : Promise.resolve();
  DB.open().then(function (ok) {
    if (!ok) toast('Phone storage (IndexedDB) band hai — app khula rakho jab tak upload ho', true);
    return migrateOld();
  }).then(function () {
    return DB.all().then(function (all) {
      var now = Date.now();
      return Promise.all(all.map(function (j) {
        if (j.status === 'uploading') return patchJob(j.id, { status: 'retry', nextAt: 0 });
        if (j.status === 'done' && j.doneAt && now - j.doneAt > 3 * 864e5) return DB.del(j.id);
        return null;
      }));
    });
  }).then(refreshJobs).then(function () {
    return hasGAS() ? redeemFromUrl() : false;
  }).then(function () {
    return Promise.race([serverP, new Promise(function (r) { setTimeout(r, 6000); })]);
  }).then(function () {
    var wait = Math.max(0, minSplash - (Date.now() - t0));
    ready = function () {
      if (fired) return; fired = true;
      if (bootRes && bootRes.ok) {
        S.settings = Object.assign(S.settings, bootRes.settings); ls.set('pp3_settings', S.settings);
        if (bootRes.hasUsers) { S.users = bootRes.users; ls.set('pp3_users', S.users); }
      }
      if (!hasGAS()) go('connect');
      else if (S.sess && S.sess.token) enterApp(!S.justJoined);
      else if (bootRes && bootRes.ok && !bootRes.hasUsers) go('setup');
      else go('login');
      hideSplash();
    };
    setTimeout(ready, wait);
  }).catch(function (e) {
    splashMsg('Error: ' + (e && e.message));
    setTimeout(function () { go(S.sess ? 'home' : 'login'); hideSplash(); }, 1500);
  });
}
document.addEventListener('DOMContentLoaded', boot);
// Installable app (Netlify): offline app-shell cache.
if ('serviceWorker' in navigator && location.protocol === 'https:' && !inGAS()) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
