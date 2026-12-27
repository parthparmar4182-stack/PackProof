/* =====================================================================
 *  OUTBOX — background uploader working from IndexedDB
 *  status: draft → queued → uploading → done
 *                         ↘ retry (auto, with backoff) / blocked (storage full) / error
 * ===================================================================== */
// max 2 uploads at a time per phone: Apps Script allows ~30 requests at once in total,
// so 10–15 packers uploading together still stay under the limit.
var Outbox = {
  max: 2, inflight: {}, paused: false, timer: null,
  kick: function (delay) {
    clearTimeout(Outbox.timer);
    Outbox.timer = setTimeout(Outbox.pump, delay || 30);
  },
  active: function () { return Object.keys(Outbox.inflight).length; },
  pump: function () {
    if (!online() || !hasGAS()) return;
    var now = Date.now();
    var ready = S.jobs.filter(function (j) {
      var hasTok = (!j.tokenBad && j.token) || (S.sess && !Outbox.paused);
      return hasTok && (j.status === 'queued' || ((j.status === 'retry' || j.status === 'blocked') && (j.nextAt || 0) <= now)) && !Outbox.inflight[j.id];
    });
    while (Outbox.active() < Outbox.max && ready.length) Outbox.start(ready.shift());
    if (Outbox.active()) wakeOn(); else wakeOff();
    // check again later for backoff timers
    var next = S.jobs.filter(function (j) { return j.status === 'retry' || j.status === 'blocked'; }).map(function (j) { return j.nextAt || 0; });
    if (next.length) Outbox.kick(Math.max(1500, Math.min.apply(null, next) - now));
  },
  start: function (job) {
    var attemptId = uid();
    Outbox.inflight[job.id] = attemptId;
    patchJob(job.id, { status: 'uploading', attemptId: attemptId, startedAt: Date.now() }).then(function (j) {
      refreshJobs();
      if (j && j.kind === 'pack') {
        // Pack result: no photo, just the verified SKU counts for the sheet.
        var ptok = (!j.tokenBad && j.token) || (S.sess && S.sess.token);
        if (!ptok) throw new Error('Login chahiye');
        return gs('submitPack', [ptok, { jobId: j.id, doc: j.doc, lines: j.lines, boxes: j.boxes, photos: j.photos, mode: j.mode, checklist: j.checklist, secs: j.secs, fullBoxes: j.fullBoxes || 0 }], 90000)
          .then(function (r) { return { j: j, r: r || { ok: false, error: 'Khali jawab' } }; }, function (e) { return { j: j, r: { ok: false, error: e.message, net: true } }; });
      }
      if (!j || !j.blob) throw new Error('Photo data missing');
      return blobToB64(j.blob).then(function (b64) {
        var payload = { jobId: j.id, kind: j.kind, doc: j.doc, filename: j.filename, type: j.type, mime: 'image/jpeg', b64: b64,
          courier: j.courier, dateStr: j.dateStr, party: j.party || '', reshipId: j.reshipId || '' };
        // Use the token of the person who took the photo (so uploads keep going
        // even after they log out / hand the phone over); fall back to the
        // current login if that token is no longer valid.
        var token = (!j.tokenBad && j.token) || (S.sess && S.sess.token);
        if (!token) throw new Error('Login chahiye');
        return gs('uploadPhoto', [token, payload], 180000).then(function (r) { return { j: j, r: r || { ok: false, error: 'Khali jawab' } }; },
          function (e) { return { j: j, r: { ok: false, error: e.message, net: true } }; });
      });
    }).then(function (o) {
      if (Outbox.inflight[job.id] !== attemptId) return;
      var r = o.r, j = o.j;
      if (r.ok) return Outbox.success(j, r);
      if (r.code === 'AUTH' && j.token && !j.tokenBad && j.token !== (S.sess && S.sess.token)) {
        return patchJob(j.id, { status: 'queued', tokenBad: true }); // creator logged out: retry with current login
      }
      if (r.code === 'AUTH') { onAuthLost(r.error); return patchJob(j.id, { status: 'queued' }); }
      if (j.kind === 'pack' && (r.code === 'MISMATCH' || r.code === 'NODOC')) {
        // The sheet changed under us (or the count was wrong): never retry blindly.
        delete S.packDone[j.doc]; ls.set('pp4_packdone', S.packDone);
        notify('❌ ' + j.doc + ' Done nahi hua', r.error || '', { kind: 'err', go: 'uploads', system: true });
        beep('err');
        return patchJob(j.id, { status: 'error', error: r.error });
      }
      if (r.code === 'STORAGE_FULL') {
        if (!S.storageFull) notify('💾 Drive storage full!', isAdmin() ? 'Admin > Storage me nayi storage jodo' : 'Admin ko batao — photos phone me safe hain', { kind: 'err', go: 'uploads', system: true });
        S.storageFull = true; renderStorageBanner();
        return patchJob(j.id, { status: 'blocked', error: r.error, nextAt: Date.now() + 120000 });
      }
      return patchJob(j.id, function (x) {
        var n = (x.attempts || 0) + 1;
        if (n === 3) notify('⚠️ Upload atka: ' + (x.doc || x.courier || '') + ' · ' + (x.label || ''), (r.error || '') + ' — app khud dobara try karega', { kind: 'err', go: 'uploads', system: true });
        var wait = Math.min(300000, [4000, 10000, 25000, 60000, 120000][Math.min(n - 1, 4)]);
        return { status: 'retry', attempts: n, error: r.error || 'Upload fail', nextAt: Date.now() + wait };
      });
    }).catch(function (e) {
      return patchJob(job.id, { status: 'retry', error: (e && e.message) || 'Error', nextAt: Date.now() + 15000 });
    }).then(function () {
      if (Outbox.inflight[job.id] === attemptId) delete Outbox.inflight[job.id];
      refreshJobs().then(function () { Outbox.kick(50); });
    });
  },
  success: function (j, r) {
    if (j.kind === 'pack') {
      notify('✅ ' + j.doc + ' packed', (j.party ? j.party + ' · ' : '') + j.boxes + ' box · sheet me Done', { kind: 'ok', tag: 'pack-' + j.doc, toast: false, system: true });
      setTimeout(function () { syncPackIndex(true); }, 400);
      return patchJob(j.id, { status: 'done', error: null, doneAt: Date.now(), result: { already: r.already } });
    }
    S.storageFull = false;
    addHistory({ id: j.id, kind: j.kind, doc: r.doc || j.doc, party: j.party || '', label: j.label, type: j.type, boxNo: j.boxNo,
      filename: r.name || j.filename, url: r.url, fileId: r.id, folderUrl: r.folderUrl || '', targetId: r.targetId, storage: r.target || '',
      courier: j.courier || '', by: j.userName || (me() && me().name), uid: j.userId || (me() && me().id), at: Date.now() });
    if (j.kind === 'doc') { delete S.orderLive[r.doc || j.doc]; scheduleLogDoc(r.doc || j.doc, j.party); }
    if (j.kind === 'doc' && j.type !== 'summary' && j.group !== 'pack' && j.group !== 'packsum') scheduleDocSummary(r.doc || j.doc, j.party);
    if (j.kind === 'reship' && j.reshipId) scheduleReshipLog(j.reshipId);
    if (j.kind === 'manifest') setTimeout(function () { if (S.screen === 'manifest' && typeof loadMyManifests === 'function') loadMyManifests(); syncCouriers(); }, 800);
    return patchJob(j.id, { status: 'done', blob: null, error: null, doneAt: Date.now(),
      result: { url: r.url, id: r.id, targetId: r.targetId, storage: r.target, folderUrl: r.folderUrl, replaced: r.replaced } });
  },
  retryNow: function (ids) {
    return Promise.all(ids.map(function (id) { return patchJob(id, { status: 'queued', nextAt: 0, error: null }); }))
      .then(refreshJobs).then(function () { Outbox.paused = false; Outbox.kick(); });
  }
};
var logTimers = {};
function scheduleLogDoc(doc, party, tries) {
  tries = tries || 0;
  clearTimeout(logTimers[doc]);
  logTimers[doc] = setTimeout(function () {
    var stillBusy = S.jobs.some(function (j) { return j.doc === doc && (j.status === 'queued' || j.status === 'uploading'); });
    if (stillBusy) { scheduleLogDoc(doc, party, tries); return; }
    var mine = S.jobs.filter(function (j) { return j.doc === doc && j.status === 'done' && j.doneAt && Date.now() - j.doneAt < 15 * 60e3 && mineJob(j); });
    api('logDoc', doc, party || '').then(function (r) {
      // The log row is what marks the order COMPLETE in Overview — never drop it.
      if (!r.ok) { if (r.code !== 'AUTH' && tries < 10) { clearTimeout(logTimers[doc]); logTimers[doc] = setTimeout(function () { scheduleLogDoc(doc, party, tries + 1); }, 30000); } return; }
      if (r.checklist === false) {
        // Photos are safe in Drive, but the DOC is not complete until its checklist photo is there.
        markChecklist(doc, false);
        if (S.screen === 'done' && typeof renderDone === 'function') renderDone();
        // Give the packer 2 minutes to take it (they may still be on the last box), then remind.
        setTimeout(function () {
          if (docHasChecklist(doc)) return;
          notify('📋 ' + doc + ' — checklist photo baaki!', r.count + ' photo Drive me hain. Checklist ki photo lo, tabhi DOC complete hoga.', { kind: 'err', tag: 'ck-' + doc, system: true, toastBody: true, go: 'capture' });
        }, 120000);
      } else {
        if (r.checklist) markChecklist(doc, true);
        notify('✅ ' + doc + ' complete', (party ? party + ' · ' : '') + r.count + tr(' photo Drive me'), { kind: 'ok', tag: 'done-' + doc, toast: false, system: true });
      }
      if (S.screen === 'home') loadOverview(30, function (o) { if (o && $('home-ov')) overviewCard($('home-ov')); });
    });
    delete S.orderLive[doc];
  }, tries ? 0 : 3500);
}

/* ---------- HISTORY (lightweight, on this phone) ---------- */
function addHistory(rec) {
  S.hist = S.hist.filter(function (x) { return x.id !== rec.id; });
  S.hist.unshift(rec);
  if (S.hist.length > 1500) S.hist.length = 1500;
  ls.set('pp3_hist', S.hist);
}
