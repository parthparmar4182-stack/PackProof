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
var DISPATCH_OK = { home: 1, dispatch: 1, profile: 1, boxsize: 1 };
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
    sh.appendChild(h('h2', null, 'Box checklist & video'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Packing complete karne se pehle packer ko ye sab tick karna hoga (max 10). Khali chhod do to checklist nahi aayegi.'));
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
