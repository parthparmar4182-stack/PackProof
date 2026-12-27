/* =====================================================================
 *  v5 TOOLS
 *  · Training video (opens the Drive link — no embed)
 *  · Role UI (Dispatch users see Home + Dispatch only)
 *  · Box size search (case size + dimension + weight, no measuring)
 *  · Admin: box checklist + video link
 * ===================================================================== */
function trainingUrl() { var u = S.settings && S.settings.trainingUrl; return u == null ? 'https://drive.google.com/file/d/1y7Rkf2tyX1VkUO9c3fL6pfJk-leVhr_i/view?usp=sharing' : u; }
function trainingCard(compact) {
  var u = trainingUrl(); if (!u) return null;
  return h('a', { class: 'trn' + (compact ? ' sm' : ''), href: u, target: '_blank', rel: 'noopener' },
    h('span', { class: 'trn-i' }, h('i', { class: 'trn-play' })),
    h('span', { class: 'trn-t' }, h('b', null, 'Product guide video'), h('small', null, 'Naye ho? Pehle ye video dekho — Drive me khulega')),
    icon('chev', 'chev'));
}
function myRole() { var u = me(); return (u && u.role) || 'packer'; }
// Bottom bar per role. Dispatch: Home + Dispatch. Others: normal 5 tabs.
function applyRoleUI() {
  var r = myRole(), nav = $('bnav'); if (!nav) return;
  document.body.setAttribute('data-role', r);
  var bs = nav.querySelectorAll('button'), n = 0;
  for (var i = 0; i < bs.length; i++) {
    var g = bs[i].getAttribute('data-go'), show = r === 'dispatch' ? (g === 'home' || g === 'dispatch') : g !== 'dispatch';
    bs[i].classList.toggle('nhide', !show); if (show) n++;
  }
  nav.style.setProperty('--nn', n);
}
var DISPATCH_OK = { home: 1, dispatch: 1, profile: 1, boxsize: 1, messages: 1 };
function roleAllows(name) { return myRole() !== 'dispatch' || !!DISPATCH_OK[name] || !S.sess; }

/* ---------- Box size search ---------- */
SCR.boxsize = {
  build: function (el) {
    el.appendChild(topbar('Box size', 'Case size · dimension · weight', function () { go('home', null, true); }));
    var q = h('input', { class: 'inp', id: 'bx-q', placeholder: 'SKU / naam likho (jaise best 30)', autocomplete: 'off', enterkeyhint: 'search' });
    var t = 0;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(drawBoxSize, 60); });
    el.appendChild(h('div', { class: 'v5p' }, h('div', { class: 'srch' }, icon('search', 'ico'), q), h('div', { id: 'bx-list' })));
  },
  show: function () { drawBoxSize(); setTimeout(function () { var q = $('bx-q'); if (q && !q.value) q.focus(); }, 300); }
};
function drawBoxSize() {
  var w = clear($('bx-list')), qv = ($('bx-q') || {}).value || '';
  var words = qv.trim();
  var cart = PRODUCTS.cartons.filter(function (c) { return !words || /BOX|CART|CARTON|B1|B2/i.test(words) || (c.name + ' ' + c.id).toUpperCase().indexOf(words.toUpperCase()) >= 0; });
  if (!words) {
    w.appendChild(h('div', { class: 'hint' }, 'Product ka naam ya SKU ka koi bhi hissa likho. Jaise "best", "sun 50", "kojic soap".'));
  } else {
    var res = searchProducts(words, 80);
    w.appendChild(h('div', { class: 'sec' }, h('span', null, 'Products'), h('span', { class: 'sec-n' }, res.length + '')));
    if (!res.length) w.appendChild(h('div', { class: 'empty' }, 'Kuch nahi mila — doosra shabd try karo'));
    var l = h('div', { class: 'bx-res' });
    res.forEach(function (p) { l.appendChild(boxSizeCard(p)); });
    w.appendChild(l);
  }
  if (cart.length) {
    w.appendChild(h('div', { class: 'sec' }, 'Khali carton / box'));
    var g = h('div', { class: 'bx-cart' });
    cart.forEach(function (c) { g.appendChild(h('div', { class: 'bx-c' }, h('b', null, c.name), h('span', null, dimText(c)))); });
    w.appendChild(g);
  }
}
function boxSizeCard(p) {
  var bx = p.boxes || [], cs = p.cases || [];
  return h('div', { class: 'bx-card' },
    h('div', { class: 'bx-h' }, prodThumb(p.sku, 54), h('div', { class: 'bx-m' }, h('b', null, p.name), h('small', { class: 'mono' }, p.sku),
      h('div', { class: 'bx-tags' }, cs.length ? cs.map(function (c) { return h('span', { class: 'badge b-brand' }, 'Case ' + c); }) : h('span', { class: 'badge b-mute' }, 'Case size nahi'),
        p.isNew ? h('span', { class: 'badge b-warn' }, 'NEW') : null))),
    bx.length ? h('div', { class: 'bx-dims' }, bx.map(function (b, i) {
      return h('div', { class: 'bx-d' }, h('span', { class: 'bx-n' }, bx.length > 1 ? 'Box ' + (i + 1) : 'Box'),
        h('b', null, [b.l, b.b, b.h].map(function (x) { return x || '–'; }).join(' × '), h('small', null, ' cm')),
        b.kg ? h('span', { class: 'bx-kg' }, b.kg + ' kg') : null, b.case ? h('span', { class: 'bx-pc' }, b.case + ' pcs') : null);
    })) : h('div', { class: 'bx-none' }, 'Dimension abhi nahi hai — admin Excel se daal sakta hai'));
}

/* ---------- Admin: checklist points + training video link ---------- */
function packSettingsSheet() {
  var pts = packChecklist().slice();
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'Training video & checklist'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Checklist abhi OFF hai (khali). Kabhi zaroorat ho to points add karo — packer ko Complete se pehle tick karna hoga (max 10).'));
    var list = h('div', { class: 'ck-ed' });
    function draw() {
      clear(list);
      pts.forEach(function (t, i) {
        var inp = h('input', { class: 'inp', value: t, maxlength: '80' });
        inp.addEventListener('input', function () { pts[i] = inp.value; });
        list.appendChild(h('div', { class: 'ck-row' }, h('span', { class: 'ck-n' }, String(i + 1)), inp,
          h('button', { class: 'ib', 'aria-label': 'Hatao', onclick: function () { pts.splice(i, 1); draw(); } }, icon('trash'))));
      });
      if (pts.length < 10) list.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { pts.push(''); draw(); var ins = list.querySelectorAll('input'); if (ins.length) ins[ins.length - 1].focus(); } }, icon('plus'), 'Point add karo'));
    }
    draw();
    sh.appendChild(list);
    sh.appendChild(h('label', { class: 'lb' }, 'Training video link (Google Drive)'));
    var vu = h('input', { class: 'inp', value: trainingUrl(), placeholder: 'https://drive.google.com/file/d/…/view', inputmode: 'url' });
    sh.appendChild(vu);
    var save = h('button', { class: 'btn btn-p', onclick: function () {
      var clean = pts.map(function (x) { return String(x || '').trim(); }).filter(String);
      var url = vu.value.trim();
      if (url && !/^https:\/\//.test(url)) { toast('Link https:// se shuru hona chahiye', true); return; }
      save.disabled = true;
      api('adminSaveSettings', { checklist: clean, trainingUrl: url }).then(function (r) {
        save.disabled = false;
        if (!r.ok) { toast(r.error, true); return; }
        S.settings.checklist = r.settings.checklist || clean; S.settings.trainingUrl = url; ls.set('pp3_settings', S.settings);
        closeSheet(); toast('✅ Save ho gaya — sab phones par lagega');
      });
    } }, icon('check'), 'Save karo');
    sh.appendChild(save);
  });
}

/* ---------- DOC summary for every DOC upload (Photo tab, bulk…) ----------
 * A few seconds after the last photo of a DOC is uploaded, one summary
 * picture (DOC-SUMMARY) is made from everything this phone uploaded for that
 * DOC and saved in the same Drive folder. A newer one replaces the old one.
 * (Pack flow makes its own PACK-SUMMARY with SKUs, boxes and checklist.) */
var DOCSUM = {};
function scheduleDocSummary(doc, party) {
  if (!doc) return;
  clearTimeout(DOCSUM[doc]);
  DOCSUM[doc] = setTimeout(function () { delete DOCSUM[doc]; makeDocSummary(doc, party).catch(function () {}); }, 5000);
}
function makeDocSummary(doc, party) {
  var rows = S.hist.filter(function (x) { return x.doc === doc && x.kind === 'doc' && x.type !== 'summary'; })
    .sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
  if (!rows.length) return Promise.resolve();
  var seen = {}; rows = rows.filter(function (x) { var k = x.label || x.filename; if (seen[k]) return false; seen[k] = 1; return true; });
  var o = (S.pidx && S.pidx.docs && S.pidx.docs[doc]) || null, u = me() || {};
  party = party || (o && o.p) || rows[0].party || '';
  var boxes = rows.filter(function (x) { return x.type === 'box'; }).length;
  var W = 1080, rowH = 60, H = 420 + rows.length * rowH + 140;
  var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  var c = cv.getContext('2d'), brand = (getComputedStyle(document.body).getPropertyValue('--brand') || '#0F766E').trim() || '#0F766E';
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  var g = c.createLinearGradient(0, 0, W, 240); g.addColorStop(0, brand); g.addColorStop(1, '#0B1110');
  c.fillStyle = g; c.fillRect(0, 0, W, 240);
  c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '700 30px Arial'; c.fillText('PACKPROOF · DOC SUMMARY', 56, 70);
  c.fillStyle = '#fff'; c.font = '900 66px Arial'; c.fillText(doc, 56, 148);
  c.font = '700 32px Arial'; c.fillText(String(party).slice(0, 46), 56, 200);
  c.textAlign = 'right'; c.font = '700 26px Arial'; c.fillStyle = 'rgba(255,255,255,.85)'; c.fillText(nowStamp(), W - 56, 70); c.fillText(u.name || '', W - 56, 110); c.textAlign = 'left';
  [['PHOTOS', String(rows.length)], ['BOX', String(boxes)], ['OTHER', String(rows.length - boxes)]].forEach(function (x, i) {
    var x0 = 56 + i * 250; c.fillStyle = '#F2F5F4'; roundRect(c, x0, 266, 230, 78, 14); c.fill();
    c.fillStyle = '#6B7A77'; c.font = '700 20px Arial'; c.fillText(x[0], x0 + 16, 296);
    c.fillStyle = '#0B1110'; c.font = '900 32px Arial'; c.fillText(x[1], x0 + 16, 332);
  });
  var y = 390;
  rows.forEach(function (x, i) {
    if (i % 2 === 0) { c.fillStyle = '#F7F9F8'; c.fillRect(40, y, W - 80, rowH); }
    var t = new Date(x.at || Date.now());
    c.fillStyle = '#0B1110'; c.font = '800 27px Arial'; c.fillText((x.label || x.filename || 'Photo').slice(0, 30), 56, y + 39);
    c.fillStyle = '#6B7A77'; c.font = '500 22px Arial'; c.fillText((x.by || '') + ' · ' + pad2(t.getHours()) + ':' + pad2(t.getMinutes()), 520, y + 39);
    c.fillStyle = '#16A34A'; c.font = '900 26px Arial'; c.textAlign = 'right'; c.fillText('☁ ✓', W - 56, y + 39); c.textAlign = 'left';
    y += rowH;
  });
  y += 36;
  c.fillStyle = brand; roundRect(c, 56, y, W - 112, 70, 18); c.fill();
  c.fillStyle = '#fff'; c.font = '900 30px Arial'; c.textAlign = 'center'; c.fillText(rows.length + ' PHOTO DRIVE ME SAVE · ' + doc, W / 2, y + 46); c.textAlign = 'left';
  return finishCanvas(cv).then(function (img) {
    var job = { id: 'j' + uid(), kind: 'doc', group: 'docsum', status: 'queued', blob: img.blob, thumb: img.thumb, layers: 1, ver: 1, createdAt: Date.now(),
      doc: doc, party: party, type: 'summary', label: 'DOC Summary', filename: 'DOC-SUMMARY', userId: u.id, userName: u.name, token: S.sess && S.sess.token };
    return DB.put(job).then(refreshJobs).then(function () { Outbox.kick(); });
  });
}
