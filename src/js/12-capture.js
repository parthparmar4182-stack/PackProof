/* =====================================================================
 *  CAPTURE (Box / Checklist)
 * ===================================================================== */
var CHECK_LABELS = ['Checklist']; // only Checklist (Bill / Invoice / Picklist removed)
SCR.capture = {
  build: function (el) {
    el.appendChild(topbar('Box Photo', null, 'home', h('button', { class: 'ib', onclick: function () { go('uploads'); } }, icon('cloud'))));
    var di = docInput(function (doc) { setDoc(doc); refreshCapture(true); });
    el._di = di;
    el.appendChild(h('div', { class: 'step' }, h('span', { class: 'sn' }, '1'), 'Doc Number'));
    el.appendChild(di.el);
    el.appendChild(h('div', { id: 'cap-order' }));
    el.appendChild(h('div', { id: 'cap-draft' }));
    el.appendChild(h('div', { class: 'step' }, h('span', { class: 'sn' }, '2'), 'Kya photo le rahe ho?'));
    var seg = h('div', { class: 'seg big three', id: 'cap-seg' });
    [['box', 'box', 'Box'], ['checklist', 'clip', 'Checklist'], ['reship', 'refresh', 'Reship']].forEach(function (t) {
      seg.appendChild(h('button', { 'data-t': t[0], onclick: function () {
        vib(6);
        if (t[0] === 'reship') { var r = rs(); if (!rsDrafts().length && S.ui.doc) { r.doc = S.ui.doc; saveUI(); } go('reship'); return; }
        S.ui.type = t[0]; if (t[0] === 'checklist') S.ui.customLbl = 'Checklist'; saveUI(); refreshCapture();
      } }, icon(t[1]), t[2]));
    });
    seg.appendChild(h('i', { class: 'seg-pill' }));
    el.appendChild(seg);
    el.appendChild(h('div', { id: 'cap-opts' }));
    el.appendChild(h('div', { class: 'step' }, h('span', { class: 'sn' }, '3'), 'Photo lo'));
    el.appendChild(h('button', { class: 'capbig', id: 'cap-btn', onclick: function () { startCapture('cam'); } },
      h('div', { class: 'cc' }, icon('camera')), h('b', { id: 'cap-btn-t' }, 'Photo lo'), h('small', null, 'Camera app ke andar hi khulega')));
    el.appendChild(h('button', { class: 'btn btn-g', id: 'cap-gal', onclick: function () { startCapture('gal'); } }, icon('image'), 'Gallery se chuno'));
    el.appendChild(h('div', { class: 'hint center' }, '🔒 Photo sirf app ke andar li jaati hai — phone ki Gallery me save nahi hoti.'));
  },
  show: function (el) {
    $('cap-gal').classList.toggle('hidden', !galleryAllowed());
    if (S.ui.type !== 'box' && S.ui.type !== 'checklist') S.ui.type = 'box';
    el._di.set(S.ui.doc);
    refreshCapture(true);
    if (!S.ui.doc) setTimeout(function () { el._di.focus(); }, 300);
  },
  onJobs: function () { renderCapDraft(); }
};
function refreshCapture(reloadOrder) {
  var doc = S.ui.doc;
  if (reloadOrder) orderCard($('cap-order'), doc, function (info) {
    if (info && info.uploaded && S.ui.doc === doc) {
      var nb = nextBox(doc);
      if (S.ui.type === 'box' && S.ui.boxNo < nb && !S.ui._boxTouched) { S.ui.boxNo = nb; saveUI(); refreshCapture(); }
    }
  });
  var seg = $('cap-seg');
  Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b, i) {
    var on = b.getAttribute('data-t') === S.ui.type; b.classList.toggle('on', on);
    if (on) seg.querySelector('.seg-pill').style.transform = 'translateX(calc(' + (i * 100) + '% + ' + (i * 4) + 'px))';
  });
  var o = clear($('cap-opts'));
  if (S.ui.type === 'box') {
    var already = boxDoneLocally(doc, S.ui.boxNo);
    var sv = h('div', { class: 'sv' }, pad2(S.ui.boxNo));
    o.appendChild(h('div', { class: 'stepper' + (already ? ' warn' : '') },
      h('div', { class: 'sl' }, 'Box Number', already ? h('small', { style: { color: 'var(--warn)' } }, '⚠️ Ye box upload ho chuka — nayi photo replace karegi') : h('small', null, doc ? 'Agla khali box: ' + nextBox(doc) : '')),
      h('button', { onclick: function () { S.ui.boxNo = Math.max(1, S.ui.boxNo - 1); S.ui._boxTouched = true; saveUI(); refreshCapture(); } }, '−'),
      sv,
      h('button', { onclick: function () { S.ui.boxNo++; S.ui._boxTouched = true; saveUI(); refreshCapture(); } }, '+')));
    sv.classList.add('tick');
  } else {
    S.ui.customLbl = 'Checklist';
    o.appendChild(h('div', { class: 'hint' }, '📋 Packing checklist ki photo. Har DOC me checklist zaroori hai — iske bina DOC complete nahi hota.'));
  }
  $('cap-btn-t').textContent = 'Photo lo — ' + curLabel();
  renderCapDraft();
}
function boxDoneLocally(doc, n) {
  if (!doc) return false;
  var live = S.orderLive[doc];
  if (live && live.info && live.info.uploaded && (live.info.uploaded.boxes || []).indexOf(n) >= 0) return true;
  return S.hist.some(function (r) { return r.doc === doc && r.type === 'box' && r.boxNo === n; }) ||
    S.jobs.some(function (j) { return j.doc === doc && j.type === 'box' && j.boxNo === n && j.status !== 'draft'; });
}
function renderCapDraft() {
  var w = $('cap-draft'); if (!w) return;
  clear(w);
  var d = draftsOf('single')[0];
  if (d) w.appendChild(h('button', { class: 'banner info pulse-in', style: { width: '100%', border: 0, textAlign: 'left' }, onclick: function () { go('preview', { id: d.id }); } },
    h('img', { src: thumbURL(d), style: { width: '44px', height: '44px', objectFit: 'cover', borderRadius: '10px' } }),
    h('div', null, h('b', null, d.doc + ' · ' + d.label), h('div', null, 'Ye photo abhi upload nahi hui — tap karo'))));
}
// Checklist photo is required for every DOC. True when this phone or the server knows one exists.
S.ckDocs = ls.get('pp5_ckdocs', {});
function markChecklist(doc, yes) {
  if (!doc) return;
  if (yes) S.ckDocs[doc] = Date.now(); else delete S.ckDocs[doc];
  var ks = Object.keys(S.ckDocs); if (ks.length > 600) ks.sort(function (a, b) { return S.ckDocs[a] - S.ckDocs[b]; }).slice(0, ks.length - 600).forEach(function (k) { delete S.ckDocs[k]; });
  ls.set('pp5_ckdocs', S.ckDocs);
}
function docHasChecklist(doc) {
  if (!doc) return false;
  if (S.ckDocs[doc]) return true;
  return S.jobs.some(function (j) { return j.doc === doc && j.type === 'checklist' && j.status !== 'draft'; }) ||
    S.hist.some(function (r) { return r.doc === doc && r.type === 'checklist'; });
}
function curLabel() { return S.ui.type === 'box' ? 'BOX ' + S.ui.boxNo : 'Checklist'; }
function curFilename() {
  if (S.ui.type === 'box') return 'BOX-' + S.ui.boxNo;
  return 'Checklist_' + slug(me().name) + '_' + hhmmss().slice(0, 4);
}
function stampFor(doc, label, party) {
  var u = me() || {};
  return { l1: doc, r1: label, l2: (u.name || '') + (party ? ' · ' + String(party).slice(0, 30) : ''), r2: nowStamp() };
}

/* ---------- camera / gallery plumbing ---------- */
var CAP = { mode: '', ctx: null };
function pick(source, mode, ctx) {
  CAP.mode = mode; CAP.ctx = ctx || {};
  ls.set('pp3_capturing', { mode: mode, at: Date.now(), screen: S.screen });
  (source === 'multi' ? $('fi-multi') : source === 'gal' ? $('fi-gal') : $('fi-cam')).click();
}
// One entry point: in-app camera first, phone camera / gallery as fallback.
function shoot(source, mode, ctx, camOpts) {
  if (source === 'cam' && openCamera(Object.assign({
    mode: 'single',
    onShot: function (blob) { return afterShot(blob, mode, ctx); },
    fallback: function () { camHelp(function () { shoot(source, mode, ctx, camOpts); }); },
    gallery: galleryAllowed() ? function () { pick('gal', mode, ctx); } : null
  }, camOpts || {}))) return;
  if (source === 'cam') { camHelp(function () { shoot(source, mode, ctx, camOpts); }); return; }
  if (!galleryAllowed()) { toast(tr('Gallery se upload band hai — camera use karo'), true); return; }
  pick(source, mode, ctx);
}
function afterShot(file, mode, ctx) {
  busy(mode === 'layer' || mode === 'blayer' || mode === 'mpage' ? 'Layer jod rahe hain…' : 'Photo save ho rahi hai…');
  return handleFile(file, Object.assign({ mode: mode }, ctx)).then(function (job) {
    unbusy();
    if (!job) return;
    vib(25);
    if (mode === 'single' || mode === 'layer') go('preview', { id: job.id });
    else if (mode === 'manifest' || mode === 'mpage') { if (S.screen === 'manifest') renderManifest(); else go('manifest'); if (mode === 'mpage') toast('Page jud gaya (' + job.layers + ' pages)'); }
    else if (mode === 'blayer') { toast('Layer jud gaya · BOX ' + job.boxNo); renderBulk(); }
    else if (mode === 'reship') { if (S.screen === 'reship') drawReship(); else go('reship'); }
    return job;
  }, function (e) { unbusy(); toast((e && e.message) || 'Photo process nahi hui', true); });
}
function startCapture(source, skipCheck) {
  if (!S.ui.doc) { toast('Pehle Doc Number dalo', true); try { $('scr-capture')._di.focus(); } catch (e) {} return; }
  if (S.ui.type === 'box' && !skipCheck) { packCheck(S.ui.doc, curLabel(), function () { startCapture(source, true); }); return; }
  shoot(source, 'single', { doc: S.ui.doc, type: S.ui.type, label: curLabel(), boxNo: S.ui.type === 'box' ? S.ui.boxNo : null,
    filename: curFilename(), party: partyOf(S.ui.doc) }, { title: S.ui.doc, sub: curLabel() + (partyOf(S.ui.doc) ? ' · ' + partyOf(S.ui.doc) : '') });
}
function onFiles(files) {
  ls.set('pp3_capturing', null);
  if (!files || !files.length) return;
  var mode = CAP.mode, ctx = CAP.ctx || {};
  if (mode === 'bulk') { bulkAddFiles(files); return; }
  if (mode === 'avatar') { setAvatarFrom(files[0]); return; }
  afterShot(files[0], mode, ctx);
}
// Raw photo goes to IndexedDB FIRST, then gets processed. If the phone kills
// the page in the middle, recoverRaw() finishes it on next open.
function handleFile(file, ctx) {
  var rawId = 'raw-' + uid();
  var u = me() || {};
  ctx.userId = u.id; ctx.userName = u.name;
  if (!ctx.stamp) ctx.stamp = ctx.mode === 'manifest' || ctx.mode === 'mpage' ? { l1: ctx.courier, r1: 'MANIFEST', l2: u.name, r2: nowStamp() } : stampFor(ctx.doc, ctx.label, ctx.party);
  return DB.put({ id: rawId, kind: 'raw', blob: file, ctx: ctx, createdAt: Date.now() }).catch(function () {})
    .then(function () { return buildFromFile(file, ctx); })
    .then(function (job) { return DB.del(rawId).then(function () { return refreshJobs(); }).then(function () { return job; }); },
      function (err) { DB.del(rawId); throw err; });
}
function buildFromFile(file, ctx) {
  return processImage(file, ctx.stamp).then(function (img) {
    var mode = ctx.mode;
    if (mode === 'layer' || mode === 'blayer' || mode === 'mpage') {
      return DB.get(ctx.targetId).then(function (d) {
        if (!d || !d.blob) throw new Error('Pehli photo nahi mili');
        return mergeBlobs(d.blob, img.blob).then(function (m) {
          d.blob = m.blob; d.thumb = m.thumb; d.layers = (d.layers || 1) + 1; d.ver = (d.ver || 1) + 1;
          return DB.put(d);
        });
      });
    }
    var job = { id: 'j' + uid(), status: 'draft', blob: img.blob, thumb: img.thumb, layers: 1, ver: 1, createdAt: Date.now(),
      userId: ctx.userId, userName: ctx.userName, token: S.sess && S.sess.token };
    if (mode === 'manifest') {
      Object.assign(job, { kind: 'manifest', group: 'manifest', courier: ctx.courier, dateStr: ctx.dateStr, label: 'Manifest', filename: 'Manifest-' + hhmmss() });
      return Promise.all(draftsOf('manifest').map(function (d) { return DB.del(d.id); })).then(function () { return DB.put(job); });
    }
    if (mode === 'reship') {
      Object.assign(job, { kind: 'reship', group: 'reship', doc: ctx.doc, party: ctx.party || '', type: 'reship', reshipId: ctx.reshipId,
        label: ctx.label, boxNo: ctx.boxNo, filename: ctx.filename, dateStr: todayISO() });
      return DB.put(job);
    }
    Object.assign(job, { kind: 'doc', group: mode === 'bulk' ? 'bulk' : mode === 'packbox' ? 'pack' : 'single', doc: ctx.doc, party: ctx.party || '', type: ctx.type || 'box',
      label: ctx.label, boxNo: ctx.boxNo, filename: ctx.filename });
    if (mode === 'packbox') job.status = 'queued'; // pack flow: no preview, upload right away
    if (mode === 'single') return Promise.all(draftsOf('single').map(function (d) { return DB.del(d.id); })).then(function () { return DB.put(job); });
    return DB.put(job);
  });
}
function recoverRaw() {
  DB.all().then(function (all) {
    var raws = all.filter(function (j) { return j.kind === 'raw'; });
    if (!raws.length) return;
    var n = 0;
    raws.reduce(function (p, r) {
      return p.then(function () {
        return buildFromFile(r.blob, r.ctx || { mode: 'single' }).then(function () { n++; }, function () {}).then(function () { return DB.del(r.id); });
      });
    }, Promise.resolve()).then(function () {
      refreshJobs();
      if (n) { toast('🔄 ' + n + ' photo recover ho gayi'); vib([20, 40, 20]); }
    });
  });
}
