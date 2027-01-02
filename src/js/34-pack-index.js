/* =====================================================================
 *  PACK INDEX — pending DOCs kept on the phone
 *  The server sends the whole pending list once (and only "same" after
 *  that), so a DOC number shows its SKUs instantly, even offline.
 * ===================================================================== */
S.pidx = ls.get('pp4_pidx', null);           // {ver, at, docs:{DOC:{p,d,t,a,l:[[sku,qty,name]]}}, stats, today:[]}
S.packDone = ls.get('pp4_packdone', {});      // DOC -> {at, by} packed from THIS phone (until the server agrees)
var PIDX = { busy: null, last: 0, listeners: [] };
function onPackIndex(fn) { PIDX.listeners.push(fn); }
// force: full list (after login). fresh: "Sync" button — server reads the sheet now.
function syncPackIndex(force, fresh) {
  if (!online() || !hasGAS() || !S.sess) return Promise.resolve(S.pidx);
  if (PIDX.busy) return PIDX.busy;
  if (!force && !fresh && Date.now() - PIDX.last < 12000) return Promise.resolve(S.pidx);
  // Chat messages ride along in the same request (one call instead of two).
  var msgSince = S.msgs ? (S.msgs.since || 0) : '';
  PIDX.busy = api('getPackIndex', S.pidx && !force ? S.pidx.ver : '', !!fresh, msgSince).then(function (r) {
    PIDX.busy = null; PIDX.last = Date.now();
    if (r.ok) PIDX.msgOk = Array.isArray(r.msgs);   // an older server doesn't send them: the chat loop polls instead
    if (r.ok && r.msgs && typeof takeMessages === 'function') { try { takeMessages(r.msgs); updateMsgBadge(); } catch (e) {} }
    if (!r.ok) {
      // Sheet problem must never block photos: say it once in a while, keep everything else working.
      if (!r.net && r.code !== 'AUTH' && Date.now() - (PIDX.warnedAt || 0) > 10 * 60e3) {
        PIDX.warnedAt = Date.now();
        toast('Order sheet se list nahi aayi — photo upload chalta rahega. (' + r.error + ')', true);
      } else if (r.code === 'AUTH') toast(r.error, true);
      return S.pidx;
    }
    if (r.same && S.pidx) { S.pidx.stats = r.stats; S.pidx.at = r.at; S.pidx.syncedAt = Date.now(); }
    else S.pidx = { ver: r.ver, at: r.at, docs: r.docs || {}, stats: r.stats || {}, today: r.today || [], syncedAt: Date.now() };
    if (r.nophoto) S.pidx.nophoto = r.nophoto;   // packed DOCs with no photo (v5.4)
    // The server now knows these as packed: forget the local marks.
    Object.keys(S.packDone).forEach(function (d) { if (!S.pidx.docs[d] || Date.now() - S.packDone[d].at > 864e5) delete S.packDone[d]; });
    ls.set('pp4_packdone', S.packDone);
    ls.set('pp4_pidx', S.pidx);
    PIDX.listeners.forEach(function (f) { try { f(S.pidx); } catch (e) {} });
    return S.pidx;
  });
  return PIDX.busy;
}
// Local lookup — no network. Returns {doc, order} or null.
function pendingOrder(doc) {
  doc = canonDoc(doc);
  if (!doc || !S.pidx || S.packDone[doc]) return null;
  var o = S.pidx.docs[doc];
  return o ? { doc: doc, order: o } : null;
}
function pendingList() {
  if (!S.pidx) return [];
  return Object.keys(S.pidx.docs).filter(function (d) { return !S.packDone[d]; }).map(function (d) {
    var o = S.pidx.docs[d], q = 0; o.l.forEach(function (x) { q += x[1]; });
    return { doc: d, party: o.p, date: o.d, time: o.t, age: o.a || 0, lines: o.l.length, qty: q };
  }).sort(function (a, b) { return (b.age - a.age) || a.doc.localeCompare(b.doc, undefined, { numeric: true }); });
}
// Stats with this phone's unsynced packs already applied.
function packStats() {
  var s = Object.assign({ pendingDocs: 0, pendingQty: 0, packedTodayDocs: 0, packedTodayQty: 0 }, (S.pidx && S.pidx.stats) || {});
  Object.keys(S.packDone).forEach(function (d) {
    var o = S.pidx && S.pidx.docs[d]; if (!o) return;
    var q = 0; o.l.forEach(function (x) { q += x[1]; });
    s.pendingDocs--; s.pendingQty -= q; s.packedTodayDocs++; s.packedTodayQty += q;
  });
  return s;
}
// Finds a DOC: local first, then the server (new order added a minute ago).
function findPackDoc(doc) {
  doc = canonDoc(doc);
  var loc = pendingOrder(doc);
  if (loc) return Promise.resolve(loc);
  if (S.packDone[doc]) return Promise.resolve({ doc: doc, packed: true, local: true });
  if (!online()) return Promise.resolve({ doc: doc, offline: true });
  return api('getPackDoc', doc).then(function (r) {
    if (!r.ok) return { doc: doc, error: r.error };
    if (r.order && S.pidx) { S.pidx.docs[r.doc] = r.order; ls.set('pp4_pidx', S.pidx); }
    return { doc: r.doc, order: r.order, packed: r.packed };
  });
}
