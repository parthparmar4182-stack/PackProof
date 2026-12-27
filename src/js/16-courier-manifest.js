/* =====================================================================
 *  COURIER MANIFEST
 *  Courier tile tap → camera → page 1, page 2… → Done → Upload.
 *  Anyone can add a courier; Admin can remove (Edit mode).
 * ===================================================================== */
var DEFAULT_COURIERS = ['Amazon', 'Delhivery', 'Delhivery B2B', 'Bluedart', 'DTDC', 'TRV', 'Porter', 'XpressBees', 'Shadowfax'];
S.couriers = ls.get('pp3_couriers', DEFAULT_COURIERS.slice());
S.courierToday = {};
S.mEdit = false;
var C_COLORS = ['#1FA38A', '#E07A5F', '#3D5A80', '#8E6CCF', '#D4A017', '#C2185B', '#00838F', '#6D4C41', '#2E7D32', '#5C6BC0', '#F57C00', '#455A64'];
function courierColor(n) { var x = 0; for (var i = 0; i < n.length; i++) x = (x * 31 + n.charCodeAt(i)) >>> 0; return C_COLORS[x % C_COLORS.length]; }
function initials(n) { var p = String(n).trim().split(/\s+/); return (p.length > 1 ? p[0][0] + p[1][0] : String(n).slice(0, 2)).toUpperCase(); }
function syncCouriers() {
  if (!online()) return;
  api('getCourierList').then(function (r) {
    if (!r.ok) return;
    S.couriers = r.couriers; ls.set('pp3_couriers', S.couriers);
    S.courierToday = r.today || {};
    if (S.screen === 'manifest') renderManifest();
  });
}
function mDate() { return S.ui.mDate && S.ui.mDate <= todayISO() ? S.ui.mDate : todayISO(); }
function prettyDate(iso) {
  if (iso === todayISO()) return 'Aaj';
  var y = new Date(); y.setDate(y.getDate() - 1);
  if (iso === y.getFullYear() + '-' + pad2(y.getMonth() + 1) + '-' + pad2(y.getDate())) return 'Kal';
  var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0];
}
SCR.manifest = {
  build: function (el) {
    el.appendChild(topbar('Courier Manifest', 'Pickup proof', 'home'));
    el.appendChild(h('div', { id: 'mf-body' }));
  },
  show: function () { S.mEdit = false; renderManifest(); syncCouriers(); loadMyManifests(); },
  onJobs: function () { renderManifest(); }
};
function renderManifest() {
  var b = $('mf-body'); if (!b) return;
  clear(b);
  var d = draftsOf('manifest')[0];
  if (d) {
    b.appendChild(h('div', { class: 'mf-draft pulse-in' },
      h('div', { class: 'mf-dh' }, courierMark(d.courier, 'sm'),
        h('div', { style: { flex: 1 } }, h('b', null, d.courier + ' Manifest'), h('small', null, prettyDate(d.dateStr || todayISO()) + ' · ' + d.layers + ' page' + (d.layers > 1 ? 's' : ''))),
        h('span', { class: 'badge b-warn' }, 'Upload baaki')),
      h('div', { class: 'pv', onclick: function () { lightbox(blobURL(d)); } }, h('img', { src: blobURL(d) })),
      h('button', { class: 'btn btn-soft btn-sm', onclick: function () { manifestCamera(d.courier, d); } }, icon('plus'), 'Aur page jodo'),
      h('button', { class: 'btn btn-p', onclick: function () {
        queueUpload([d.id]).then(function () { toast('⬆️ ' + d.courier + ' manifest upload ho raha hai'); confetti(); renderManifest(); loadMyManifests(); });
      } }, icon('cloud'), 'Manifest Upload karo'),
      h('button', { class: 'btn btn-g btn-sm', onclick: function () {
        confirmBox('Photo hata dein?', 'Ye manifest abhi upload nahi hua.', 'Haan, hatao', true).then(function (y) { if (y) DB.del(d.id).then(refreshJobs); });
      } }, icon('trash'), 'Hatao')));
    return;
  }
  // date pills
  var di = h('input', { type: 'date', class: 'hidden', max: todayISO(), value: mDate() });
  di.addEventListener('change', function () { S.ui.mDate = di.value || todayISO(); saveUI(); renderManifest(); loadMyManifests(); });
  var yest = new Date(); yest.setDate(yest.getDate() - 1);
  var yIso = yest.getFullYear() + '-' + pad2(yest.getMonth() + 1) + '-' + pad2(yest.getDate());
  var cur = mDate();
  b.appendChild(h('div', { class: 'datepills' },
    h('button', { class: cur === todayISO() ? 'on' : '', onclick: function () { S.ui.mDate = todayISO(); saveUI(); renderManifest(); loadMyManifests(); } }, 'Aaj'),
    h('button', { class: cur === yIso ? 'on' : '', onclick: function () { S.ui.mDate = yIso; saveUI(); renderManifest(); loadMyManifests(); } }, 'Kal'),
    h('button', { class: cur !== todayISO() && cur !== yIso ? 'on' : '', onclick: function () { try { di.showPicker(); } catch (e) { di.classList.remove('hidden'); di.focus(); di.click(); } } },
      icon('clock'), cur !== todayISO() && cur !== yIso ? prettyDate(cur) : 'Date chuno'), di));
  b.appendChild(h('div', { class: 'sec' }, 'Courier chuno → photo',
    isAdmin() ? h('button', { onclick: function () { S.mEdit = !S.mEdit; vib(10); renderManifest(); } }, S.mEdit ? '✓ Ho gaya' : '✎ Edit / Logo') : null));
  if (S.mEdit) b.appendChild(h('div', { class: 'hint' }, 'Courier par tap = logo badlo · × = hatao'));
  var grid = h('div', { class: 'cgrid stagger' + (S.mEdit ? ' editing' : '') });
  S.couriers.forEach(function (c) {
    var cnt = (S.courierToday[c] || 0);
    var tile = h('button', { class: 'ctile', onclick: function () { if (S.mEdit) { addCourierSheet(c); return; } manifestCamera(c); } },
      courierMark(c),
      h('span', { class: 'cn' }, c),
      cnt && cur === todayISO() ? h('span', { class: 'cc2' }, cnt) : null,
      S.mEdit ? h('span', { class: 'cx', onclick: function (e) { e.stopPropagation(); removeCourier(c); } }, '×') : null);
    grid.appendChild(tile);
  });
  grid.appendChild(h('button', { class: 'ctile add', onclick: function () { addCourierSheet(); } }, h('span', { class: 'cbadge' }, icon('plus')), h('span', { class: 'cn' }, 'Naya Courier')));
  b.appendChild(grid);
  if (!S.couriers.length) b.appendChild(h('div', { class: 'empty' }, 'Koi courier nahi — "Naya Courier" se add karo'));
  b.appendChild(h('div', { class: 'sec' }, (cur === todayISO() ? 'Aaj' : prettyDate(cur)) + ' ke mere manifest', h('button', { onclick: loadMyManifests }, '↻')));
  b.appendChild(h('div', { id: 'mf-list' }));
  drawMyManifests();
}
function manifestCamera(courier, draft) {
  var dateStr = mDate();
  var target = draft || null, pages = draft ? draft.layers : 0;
  function shotTo(blob) {
    var ctx = target ? { mode: 'mpage', targetId: target.id, courier: courier } : { mode: 'manifest', courier: courier, dateStr: dateStr };
    return handleFile(blob, ctx).then(function (job) { target = job; pages = job.layers; return { tag: 'P' + pages, sub: 'Page ' + pages + ' ✓ · agla page lo ya Done dabao' }; });
  }
  var opened = openCamera({ mode: 'multi', title: courier + ' Manifest', sub: prettyDate(dateStr) + ' · Page ' + (pages + 1),
    onShot: shotTo,
    onDone: function (n) { if (n) { vib([15, 40, 15]); toast('📋 ' + pages + ' page ready — ab Upload karo'); } renderManifest(); },
    fallback: function () { camHelp(function () { manifestCamera(courier, draft); }); },
    gallery: galleryAllowed() ? function () { pick('gal', target ? 'mpage' : 'manifest', target ? { targetId: target.id, courier: courier } : { courier: courier, dateStr: dateStr }); } : null });
  if (!opened) camHelp(function () { manifestCamera(courier, draft); });
}
S.myManifests = [];
function loadMyManifests() {
  if (!online()) { drawMyManifests(); return; }
  api('getMyManifests', mDate()).then(function (r) { if (r.ok) { S.myManifests = r.list; drawMyManifests(); } });
}
function drawMyManifests() {
  var w = $('mf-list'); if (!w) return;
  clear(w);
  var pend = S.jobs.filter(function (j) { return j.kind === 'manifest' && mineJob(j) && j.status !== 'draft' && j.status !== 'done' && (j.dateStr || todayISO()) === mDate(); });
  pend.forEach(function (j) { w.appendChild(jobRow(j, true)); });
  if (!S.myManifests.length && !pend.length) { w.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big float' }, '🚚'), 'Is din ka koi manifest nahi')); return; }
  var l = h('div', { class: 'stagger' });
  S.myManifests.forEach(function (m) {
    l.appendChild(h('button', { class: 'list-row', onclick: function () { if (m.url) openUrl(m.url); } },
      courierMark(m.courier, 'sm'),
      h('div', { class: 'm' }, h('div', { class: 't' }, m.courier), h('div', { class: 's' }, m.time + (isAdmin() ? ' · ' + m.by : ''))),
      h('span', { class: 'badge b-ok' }, '✓ Uploaded')));
  });
  w.appendChild(l);
}
// Naya courier: naam + logo (PNG / JPG / WEBP). Admin can also change the
// logo of an existing courier (TRV, Porter, Manual…) from here.
function addCourierSheet(existing) {
  var logo = '';
  openSheet(function (sh) {
    var inp = h('input', { class: 'inp', placeholder: 'jaise Ekart, India Post', value: existing || '' });
    if (existing) inp.readOnly = true;
    var pv = h('button', { class: 'ns-ph logo', onclick: function () { fi.click(); } }, existing ? courierMark(existing) : icon('image'), h('span', null, 'Logo (PNG) chuno'));
    var fi = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', style: { display: 'none' } });
    fi.addEventListener('change', function () {
      var f = fi.files && fi.files[0]; if (!f) return;
      smallImage(f, 200, 0.9, 'image/png').then(function (d) { logo = d; clear(pv); pv.appendChild(h('img', { src: d })); pv.classList.add('has'); }, function (e) { toast(e.message, true); });
    });
    sh.appendChild(h('div', { class: 'sheet-ic' }, icon('truck')));
    sh.appendChild(h('h2', null, existing ? existing + ' ka logo' : 'Naya Courier'));
    sh.appendChild(h('div', { class: 'sh-sub' }, existing ? 'Naya logo sab phones par dikhega.' : 'Naam likho aur logo lagao — sab phones par dikhega.'));
    add(sh, [inp, pv, fi]);
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      var n = inp.value.trim(); if (!n) { toast('Naam likho', true); return; }
      if (existing) {
        if (!logo) { toast('Logo chuno', true); return; }
        closeSheet(); busy('Logo save ho raha hai…');
        api('setCourierLogo', n, logo).then(function (r) { unbusy(); if (!r.ok) { toast(r.error, true); return; } toast('✅ Logo lag gaya'); S.settings.catVer = r.ver; syncCatalog(true).then(renderManifest); });
        return;
      }
      if (S.couriers.some(function (c) { return c.toLowerCase() === n.toLowerCase(); })) { toast('Ye courier pehle se hai', true); return; }
      S.couriers.push(n); ls.set('pp3_couriers', S.couriers);
      if (logo) { CAT.logos[n.toUpperCase()] = logo; ls.set('pp5_cat', CAT); }
      closeSheet(); renderManifest(); toast('✅ ' + n + ' add ho gaya');
      api('addCourier', n, logo).then(function (r) { if (r.ok) { S.couriers = r.couriers; ls.set('pp3_couriers', S.couriers); renderManifest(); syncCatalog(true); } else toast(r.error, true); });
    } }, icon('plus'), existing ? 'Logo save karo' : 'Add karo'));
    if (existing && courierLogoCustom(existing)) sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () {
      closeSheet(); api('setCourierLogo', existing, '').then(function (r) { if (!r.ok) { toast(r.error, true); return; } S.settings.catVer = r.ver; syncCatalog(true).then(renderManifest); });
    } }, icon('trash'), 'Logo hatao'));
    if (!existing) setTimeout(function () { inp.focus(); }, 350);
  });
}
function removeCourier(c) {
  confirmBox(c + ' hatayein?', 'List se hat jayega (purane manifest Drive me safe rahenge).', 'Hatao', true).then(function (y) {
    if (!y) return;
    api('removeCourier', c).then(function (r) {
      if (!r.ok) { toast(r.error, true); return; }
      S.couriers = r.couriers; ls.set('pp3_couriers', S.couriers); renderManifest(); toast(c + ' hata diya');
    });
  });
}
