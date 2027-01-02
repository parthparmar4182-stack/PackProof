/* =====================================================================
 *  v6 — ADMIN: Photo missing report + Server speed
 * ===================================================================== */
var PMISS = { r: null, from: '', to: '' };
function isoDaysAgo(n) { var d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
SCR.photomiss = {
  build: function (el) {
    el.appendChild(topbar('Photo missing report', 'Pack hua, par photo / checklist nahi', 'admin'));
    el.appendChild(h('div', { id: 'pm-body', class: 'v5p' }));
  },
  show: function () {
    if (!isAdmin()) { go('home'); return; }
    var b = clear($('pm-body'));
    var from = h('input', { class: 'inp', type: 'date', value: PMISS.from || isoDaysAgo(30), max: todayISO() });
    var to = h('input', { class: 'inp', type: 'date', value: PMISS.to || todayISO(), max: todayISO() });
    var quick = h('div', { class: 'chips' });
    [['7 din', 7], ['30 din', 30], ['90 din', 90]].forEach(function (x) {
      quick.appendChild(h('button', { class: 'chip', onclick: function () { from.value = isoDaysAgo(x[1]); to.value = todayISO(); run(false); } }, x[0]));
    });
    var out = h('div');
    function run(sheet) {
      PMISS.from = from.value; PMISS.to = to.value;
      if (!from.value || !to.value) { toast('Dono tareekh chuno', true); return; }
      clear(out).appendChild(h('div', { class: 'sk', style: { height: '160px' } }));
      if (sheet) busy('Sheet me likh rahe hain…');
      api('adminPhotoMissing', from.value, to.value, !!sheet).then(function (r) {
        if (sheet) unbusy();
        clear(out);
        if (!r.ok) { out.appendChild(h('div', { class: 'banner err' }, r.error)); return; }
        PMISS.r = r; pmDraw(out);
        if (sheet && r.url) openUrl(r.url);
      });
    }
    b.appendChild(h('div', { class: 'card' },
      h('div', { class: 'hint', style: { margin: '0 0 10px' } }, 'Pack date ke hisaab se. PackProof ka Upload Log aur PI ka "Uploads = Yes" dono photo maane jaate hain.'),
      h('div', { class: 'pm-dates' }, h('div', null, h('label', { class: 'lb' }, 'Se'), from), h('div', null, h('label', { class: 'lb' }, 'Tak'), to)),
      quick,
      h('button', { class: 'btn btn-p', onclick: function () { run(false); } }, icon('search'), 'Report dekho')));
    b.appendChild(out);
    if (PMISS.r) pmDraw(out);
    PMISS.run = run;
  }
};
function pmDraw(out) {
  var r = PMISS.r; clear(out);
  var nPhoto = r.rows.filter(function (x) { return x.miss === 'photo'; }).length, nCk = r.rows.length - nPhoto;
  out.appendChild(h('div', { class: 'au-kpis' },
    audKpi('mut', r.packed, 'DOC pack hue'), audKpi('err', nPhoto, 'Photo nahi'), audKpi('warn', nCk, 'Sirf checklist nahi'),
    audKpi('ok', Math.max(0, r.packed - r.rows.length), 'Poore')));
  if (r.more) out.appendChild(h('div', { class: 'banner warn' }, 'Bahut saare DOC — pehle 5000 dikhaye. Chhoti tareekh chuno.'));
  out.appendChild(h('div', { class: 'pm-acts' },
    h('button', { class: 'btn btn-soft btn-sm', onclick: function () {
      var rows = [['DOC', 'Party', 'Pack date', 'Courier', 'Dispatch date', 'Kya missing', 'Packer', 'Din']];
      r.rows.forEach(function (x) { rows.push([x.doc, x.party, x.pd, x.c, x.dd, x.miss === 'checklist' ? 'Sirf checklist nahi' : 'Photo nahi', x.by, x.a]); });
      csvDownload(rows, 'photo-missing-' + r.from + '-se-' + r.to + '.csv');
    } }, icon('download'), 'Excel (CSV)'),
    h('button', { class: 'btn btn-soft btn-sm', onclick: function () { PMISS.run(true); } }, icon('sheet'), 'Sheet me likho')));
  if (!r.rows.length) { out.appendChild(h('div', { class: 'empty' }, '🎉 Is beech har DOC ki photo hai')); return; }
  var w = h('div', { class: 'np-list' });
  r.rows.slice(0, 400).forEach(function (x) {
    w.appendChild(h('div', { class: 'list-row' },
      h('div', { class: 'ri np-ri' }, icon(x.miss === 'checklist' ? 'listcheck' : 'camera')),
      h('div', { class: 'm' }, h('div', { class: 't' }, x.doc),
        h('div', { class: 's' }, (x.miss === 'checklist' ? '📋 Sirf checklist nahi' : '📷 Photo nahi') + ' · Pack ' + x.pd + (x.party ? ' · ' + x.party : '') + (x.c ? ' · ' + x.c : '') + (x.by ? ' · ' + x.by : '')))));
  });
  out.appendChild(w);
  if (r.rows.length > 400) out.appendChild(h('div', { class: 'hint' }, 'App me pehle 400 · poori list Excel / Sheet me'));
}

function serverSpeedSheet() {
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'Server speed'));
    var body = h('div', null, h('div', { class: 'sk', style: { height: '140px' } }));
    sh.appendChild(body);
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Band karo'));
    api('getServerSpeed').then(function (r) {
      clear(body);
      if (!r.ok) { body.appendChild(h('div', { class: 'banner err' }, r.error)); return; }
      body.appendChild(h('div', { class: 'sh-sub' }, r.from + ' se ' + r.to + ' tak · server ke andar ka time (phone ka net alag). "Busy" = line me ruk kar fail hua.'));
      if (!r.rows.length) { body.appendChild(h('div', { class: 'empty' }, 'Abhi koi data nahi (naya Code.gs lagne ke baad se ginta hai)')); return; }
      var tot = 0, busyN = 0; r.rows.forEach(function (x) { tot += x.n; busyN += x.busy; });
      body.appendChild(h('div', { class: 'au-kpis' }, audKpi('mut', tot, 'Requests'), audKpi(busyN ? 'err' : 'ok', busyN, 'Server busy')));
      var t = h('div', { class: 'sp-t' });
      t.appendChild(h('div', { class: 'sp-r hd' }, h('span', null, 'Kaam'), h('span', null, 'Kitni baar'), h('span', null, 'Avg ms'), h('span', null, 'Max ms')));
      r.rows.slice(0, 20).forEach(function (x) {
        t.appendChild(h('div', { class: 'sp-r' + (x.avg > 3000 ? ' slow' : '') }, h('span', null, x.fn + (x.busy ? ' ⚠' + x.busy : '')), h('span', null, String(x.n)), h('span', null, String(x.avg)), h('span', null, String(x.max))));
      });
      body.appendChild(t);
    });
  });
}
