/* =====================================================================
 *  UPLOADS (outbox)
 * ===================================================================== */
SCR.uploads = {
  build: function (el) {
    el.appendChild(topbar('Uploads', 'Har photo ka status', 'home', h('button', { class: 'ib', onclick: function () { Outbox.paused = false; Outbox.retryNow(S.jobs.filter(function (j) { return j.status === 'retry' || j.status === 'blocked' || j.status === 'error'; }).map(function (j) { return j.id; })); toast('Retry shuru'); } }, icon('refresh'))));
    el.appendChild(h('div', { id: 'up-body' }));
  },
  show: function () { renderUploads(); },
  onJobs: function () { renderUploads(); }
};
S.seen = {};
function seenCls(k) { var was = S.seen[k]; S.seen[k] = 1; return was ? ' still' : ''; }
function jobTitle(j) {
  var t = j.kind === 'pack' ? '✅ ' + (j.doc || '') + ' · Packing Done (' + (j.boxes || 0) + ' box)' : j.kind === 'manifest' ? '📋 ' + (j.courier || '') + ' Manifest' : j.kind === 'reship' ? '🔁 ' + (j.doc || '') + ' · ' + (j.label || '') : (j.doc || '') + ' · ' + (j.label || '');
  if (isAdmin() && j.userName && me() && j.userId && j.userId !== me().id) t += ' · ' + j.userName;
  return t;
}
function jobStatusText(j) {
  switch (j.status) {
    case 'draft': return 'Upload nahi kiya (preview me)';
    case 'queued': return online() ? 'Line me hai…' : 'Offline — internet ka intezaar';
    case 'uploading': return 'Upload ho raha hai…';
    case 'retry': return 'Fail: ' + (j.error || '') + ' · dobara try ' + (j.nextAt ? fmtIn(j.nextAt) : 'jaldi');
    case 'blocked': return 'Storage full — admin ko batao';
    case 'done': return '✓ ' + fmtTime(j.doneAt) + (j.result && j.result.storage ? ' · ' + j.result.storage : '');
    default: return j.error || j.status;
  }
}
function fmtIn(ts) { var s = Math.max(0, Math.round((ts - Date.now()) / 1000)), en = S.lang === 'en'; return s < 60 ? (en ? 'in ' + s + 's' : s + 's me') : (en ? 'in ' + Math.round(s / 60) + ' min' : Math.round(s / 60) + ' min me'); }
function jobRow(j, compact) {
  var stIcon = j.status === 'done' ? h('div', { class: 'st', style: { color: 'var(--ok)' } }, icon('check')) :
    j.status === 'uploading' ? h('div', { class: 'st', style: { color: 'var(--brand)' } }, h('div', { class: 'spin' })) :
    (j.status === 'retry' || j.status === 'blocked') ? h('div', { class: 'st', style: { color: 'var(--err)' } }, icon('alert')) :
    h('div', { class: 'st', style: { color: 'var(--muted)' } }, icon('clock'));
  var acts = h('div', { class: 'acts' });
  if (!compact) {
    if (j.status === 'done' && j.result) acts.appendChild(h('button', { class: 'ib', onclick: function () { openUrl(j.result.url); } }, icon('link')));
    if (j.status === 'retry' || j.status === 'blocked') acts.appendChild(h('button', { class: 'ib', onclick: function () { Outbox.retryNow([j.id]); } }, icon('refresh')));
    if (j.status !== 'uploading') acts.appendChild(h('button', { class: 'ib', onclick: function () {
      var lost = j.status !== 'done';
      confirmBox(lost ? 'Photo delete karein?' : 'List se hatayein?', lost ? 'Ye photo ABHI TAK upload nahi hui. Delete karne par hamesha ke liye chali jayegi.' : 'Sirf is list se hategi — Drive me photo safe rahegi.', 'Haan', lost).then(function (y) {
        if (y) DB.del(j.id).then(refreshJobs);
      });
    } }, icon('trash')));
  }
  return h('div', { class: 'q' + seenCls('job:' + j.id) },
    h('img', { class: 'th', src: thumbURL(j), onclick: function () { if (j.blob) lightbox(blobURL(j)); else if (j.result) openUrl(j.result.url); } }),
    h('div', { class: 'm' }, h('div', { class: 't' }, jobTitle(j)), h('div', { class: 's' + (j.status === 'retry' || j.status === 'blocked' ? ' e' : '') }, jobStatusText(j))),
    stIcon, acts);
}
function renderUploads() {
  var sig = S.jobs.map(function (j) { return j.id + j.status + (j.error || '') + (j.status === 'retry' ? Math.round(((j.nextAt || 0) - Date.now()) / 10000) : ''); }).join('|') + online();
  if ($('up-body')._sig === sig && $('up-body').firstChild) return;
  $('up-body')._sig = sig;
  var b = clear($('up-body'));
  var vis = S.jobs.filter(function (j) { return mineJob(j) || isAdmin(); });
  var pend = vis.filter(function (j) { return j.status !== 'done' && j.status !== 'draft'; });
  var drafts = vis.filter(function (j) { return j.status === 'draft' && mineJob(j); });
  var done = vis.filter(function (j) { return j.status === 'done'; }).sort(function (a, c) { return (c.doneAt || 0) - (a.doneAt || 0); });
  var todayDone = done.filter(function (j) { return new Date(j.doneAt).toDateString() === new Date().toDateString(); }).length;
  b.appendChild(h('div', { id: 'storage-banner' }));
  renderStorageBanner();
  b.appendChild(h('div', { class: 'kpis stagger' },
    h('div', { class: 'kpi' }, h('div', { class: 'v', style: { color: pend.length ? 'var(--warn)' : 'var(--ok)' } }, pend.length), h('div', { class: 'l' }, 'Pending')),
    h('div', { class: 'kpi' }, h('div', { class: 'v' }, todayDone), h('div', { class: 'l' }, 'Aaj upload')),
    h('div', { class: 'kpi' }, h('div', { class: 'v', style: { color: 'var(--muted)' } }, drafts.length), h('div', { class: 'l' }, 'Draft'))));
  if (!online()) b.appendChild(h('div', { class: 'banner warn' }, icon('wifioff', 'ico'), h('div', null, 'Internet nahi hai. Photos phone me safe hain — net aate hi apne-aap upload hongi.')));
  if (pend.length) {
    b.appendChild(h('div', { class: 'sec' }, 'Queue (' + pend.length + ')'));
    pend.forEach(function (j) { b.appendChild(jobRow(j)); });
  }
  if (drafts.length) {
    b.appendChild(h('div', { class: 'sec' }, 'Draft — upload nahi kiye'));
    drafts.forEach(function (j) {
      var r = jobRow(j, true);
      r.style.cursor = 'pointer';
      r.addEventListener('click', function () { if (j.group === 'single') go('preview', { id: j.id }); else if (j.group === 'manifest') go('manifest'); else { setDoc(j.doc); go('bulk'); } });
      b.appendChild(r);
    });
  }
  b.appendChild(h('div', { class: 'sec' }, 'Ho gaye', done.length ? h('button', { onclick: function () {
    confirmBox('List saaf karein?', 'Sirf ye list saaf hogi. Drive aur History me sab safe rahega.', 'Saaf karo').then(function (y) {
      if (y) Promise.all(done.map(function (j) { return DB.del(j.id); })).then(refreshJobs);
    });
  } }, 'Clear') : null));
  if (!done.length && !pend.length) b.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '☁️'), 'Sab upload ho chuka hai. Koi photo pending nahi.'));
  done.slice(0, 40).forEach(function (j) { b.appendChild(jobRow(j)); });
}
