/* =====================================================================
 *  MIGRATION from the old app (v2: pp11_* keys + packproof_safety DB)
 *  Old pending uploads are moved into the new outbox so nothing is lost.
 * ===================================================================== */
function b64ToBlob(b64, type) {
  var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
  for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: type || 'image/jpeg' });
}
function migrateOld() {
  if (ls.raw('pp3_migrated')) return Promise.resolve();
  var tasks = [];
  try {
    var oldH = ls.get('pp11_h', []);
    if (oldH.length && !S.hist.length) {
      S.hist = oldH.filter(function (r) { return r.url; }).map(function (r) {
        var p = (r.dt || '').match(/(\d+)\/(\d+)\/(\d+)\s+(\d+):(\d+)(am|pm)/i), at = Date.now();
        if (p) { var hr = (+p[4] % 12) + (/pm/i.test(p[6]) ? 12 : 0); at = new Date(2000 + (+p[3] % 100), +p[2] - 1, +p[1], hr, +p[5]).getTime(); }
        return { id: r.localId || uid(), kind: 'doc', doc: canonDoc(r.doc), label: r.label, type: r.type, boxNo: r.boxNo, filename: r.filename, url: r.url, fileId: r.fileId, by: r.packer, at: at };
      });
      ls.set('pp3_hist', S.hist);
    }
    var q = ls.get('pp11_q', []);
    q.forEach(function (it) {
      if (!it.b64) return;
      tasks.push(DB.put({ id: 'm' + uid(), kind: 'doc', group: 'single', status: 'queued', doc: canonDoc(it.doc), type: it.type || 'box', label: it.label, boxNo: it.boxNo,
        filename: it.filename, blob: b64ToBlob(it.b64), thumb: null, layers: 1, ver: 1, userName: it.packer, createdAt: Date.now() }));
    });
  } catch (e) {}
  tasks.push(new Promise(function (res) {
    try {
      var r = indexedDB.open('packproof_safety', 1);
      r.onupgradeneeded = function () { try { r.transaction.abort(); } catch (e) {} res(); };
      r.onerror = function () { res(); };
      r.onsuccess = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('pending')) { db.close(); res(); return; }
        var g = db.transaction('pending', 'readonly').objectStore('pending').getAll();
        g.onsuccess = function () {
          var list = (g.result || []).filter(function (e) { return e.b64 && (!e.savedAt || Date.now() - e.savedAt < 7 * 864e5); });
          Promise.all(list.map(function (e) {
            var job = { id: 'm' + uid(), status: e.key === 'single:current' || e.key === 'manifest:current' ? 'draft' : 'queued', blob: b64ToBlob(e.b64), layers: 1, ver: 1, userName: e.packer, createdAt: e.savedAt || Date.now() };
            if (e.kind === 'manifest') Object.assign(job, { kind: 'manifest', group: 'manifest', courier: e.courier, dateStr: e.dateStr, label: 'Manifest', filename: 'Manifest-' + hhmmss() });
            else Object.assign(job, { kind: 'doc', group: job.status === 'draft' ? 'single' : 'bulk', doc: canonDoc(e.doc), type: e.type || 'box', label: e.label || ('BOX ' + (e.boxNo || 1)), boxNo: e.boxNo || 1, filename: e.filename || ('BOX-' + (e.boxNo || 1)) });
            if (job.status === 'queued' && job.group === 'bulk') job.status = 'queued';
            return DB.put(job);
          })).then(function () {
            db.close();
            try { indexedDB.deleteDatabase('packproof_safety'); } catch (x) {}
            res();
          }, function () { db.close(); res(); });
        };
        g.onerror = function () { db.close(); res(); };
      };
    } catch (e) { res(); }
  }));
  return Promise.all(tasks).catch(function () {}).then(function () {
    try { localStorage.setItem('pp3_migrated', '1'); localStorage.removeItem('pp11_q'); localStorage.removeItem('pp11_bq'); } catch (e) {}
  });
}
