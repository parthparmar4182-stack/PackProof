/* =====================================================================
 *  INDEXEDDB  — jobs store (photos + metadata)
 * ===================================================================== */
var DB = {
  db: null, mem: {},
  open: function () {
    return new Promise(function (res) {
      try {
        var r = indexedDB.open('packproof3', 1);
        r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains('jobs')) r.result.createObjectStore('jobs', { keyPath: 'id' }); };
        r.onsuccess = function () { DB.db = r.result; res(true); };
        r.onerror = r.onblocked = function () { res(false); };
      } catch (e) { res(false); }
    });
  },
  _tx: function (mode, fn) {
    return new Promise(function (res, rej) {
      if (!DB.db) { res(fn(null)); return; }
      try {
        var tx = DB.db.transaction('jobs', mode), st = tx.objectStore('jobs'), out = fn(st);
        tx.oncomplete = function () { res((typeof IDBRequest !== 'undefined' && out instanceof IDBRequest) ? out.result : out); };
        tx.onerror = function () { rej(tx.error); };
        tx.onabort = function () { rej(tx.error || new Error('Storage full on phone')); };
      } catch (e) { rej(e); }
    });
  },
  put: function (job) {
    job.updatedAt = Date.now();
    if (!DB.db) { DB.mem[job.id] = job; return Promise.resolve(job); }
    return DB._tx('readwrite', function (st) { st.put(job); }).then(function () { return job; });
  },
  get: function (id) {
    if (!DB.db) return Promise.resolve(DB.mem[id] || null);
    return DB._tx('readonly', function (st) { return st.get(id); }).then(function (r) { return r || null; });
  },
  del: function (id) {
    if (!DB.db) { delete DB.mem[id]; return Promise.resolve(); }
    return DB._tx('readwrite', function (st) { st.delete(id); });
  },
  all: function () {
    if (!DB.db) return Promise.resolve(Object.keys(DB.mem).map(function (k) { return DB.mem[k]; }));
    return DB._tx('readonly', function (st) { return st.getAll(); }).then(function (r) { return r || []; });
  }
};
// Patch helper: read-modify-write so concurrent workers never clobber each other.
function patchJob(id, patch) {
  return DB.get(id).then(function (j) {
    if (!j) return null;
    Object.assign(j, typeof patch === 'function' ? patch(j) || {} : patch);
    return DB.put(j);
  });
}
var refreshT = null;
function refreshJobs() {
  return DB.all().then(function (all) {
    S.jobs = all.filter(function (j) { return j.kind !== 'raw'; }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    clearTimeout(refreshT);
    refreshT = setTimeout(onJobsChanged, 60);
    return S.jobs;
  });
}
var thumbURLs = {};
function thumbURL(job) {
  if (!job) return '';
  var b = job.thumb || job.blob;
  if (!b) return job.result && job.result.thumb || '';
  var key = job.id + ':' + (job.ver || 0);
  if (!thumbURLs[key]) {
    Object.keys(thumbURLs).forEach(function (k) { if (k.indexOf(job.id + ':') === 0) { URL.revokeObjectURL(thumbURLs[k]); delete thumbURLs[k]; } });
    thumbURLs[key] = URL.createObjectURL(b);
  }
  return thumbURLs[key];
}
var fullURL = { id: '', url: '' };
function blobURL(job) {
  if (!job || !job.blob) return '';
  var key = job.id + ':' + (job.ver || 0);
  if (fullURL.id !== key) { if (fullURL.url) URL.revokeObjectURL(fullURL.url); fullURL = { id: key, url: URL.createObjectURL(job.blob) }; }
  return fullURL.url;
}
