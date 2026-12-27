/* =====================================================================
 *  PROFILE
 * ===================================================================== */
SCR.profile = {
  build: function (el) { el.appendChild(topbar('Profile', null, 'home')); el.appendChild(h('div', { id: 'pf-body' })); },
  show: function () {
    var u = me(); var b = clear($('pf-body'));
    b.appendChild(h('div', { class: 'card glass prof', style: { textAlign: 'center' } },
      h('div', { class: 'av-edit' }, h('div', { class: 'av-ring big' }, avatar(u, 104)),
        h('button', { class: 'av-cam', onclick: function () { avatarSheet(); } }, icon('camera'))),
      h('div', { style: { fontSize: '21px', fontWeight: 800, marginTop: '10px' } }, u.name),
      h('span', { class: 'badge ' + (u.role === 'admin' ? 'b-warn' : 'b-brand'), style: { marginTop: '6px' } }, roleLabel(u.role))));
    b.appendChild(trainingCard());
    b.appendChild(h('div', { class: 'card' }, h('div', { class: 'sw', style: { borderBottom: 0, padding: 0 } }, icon('globe', 'ico'), h('span', null, 'Language / भाषा'), langSwitch())));
    var nOn = notifSupported() && Notification.permission === 'granted';
    b.appendChild(h('div', { class: 'card' }, h('div', { class: 'sw', style: { borderBottom: 0, padding: 0 } }, icon('bell', 'ico'), h('span', null, 'Phone notifications'),
      h('button', { class: 'tog' + (nOn ? ' on' : ''), onclick: function () { if (!nOn) askNotifPermission().then(function () { SCR.profile.show(); }); else toast(tr('Band karne ke liye Chrome settings → Notifications')); } }))));
    var dark = document.body.getAttribute('data-theme') === 'dark';
    var tg = h('button', { class: 'tog' + (dark ? ' on' : ''), onclick: function () { toggleTheme(); tg.classList.toggle('on'); } });
    b.appendChild(h('div', { class: 'card' }, h('div', { class: 'sw', style: { borderBottom: 0, padding: 0 } }, icon('moon', 'ico'), h('span', null, 'Dark mode'), tg)));
    b.appendChild(h('div', { class: 'card' }, h('h3', null, 'Colour theme'), palettePicker()));
    if (u.role !== 'dispatch') {
      var swOn = swipeOn();
      var st = h('button', { class: 'tog' + (swOn ? ' on' : ''), onclick: function () { swOn = !swOn; ls.set('pp5_swipe', swOn); st.classList.toggle('on', swOn); vib(10); toast(swOn ? '🃏 Swipe mode ON — packing me product cards aayenge' : 'Swipe mode OFF — list wala packing'); } });
      b.appendChild(h('div', { class: 'card' }, h('div', { class: 'sw', style: { borderBottom: 0, padding: 0 } }, h('span', { class: 'ico', style: { fontSize: '20px', flex: 'none' } }, '🃏'),
        h('span', { style: { flex: 1, textAlign: 'left' } }, 'Swipe mode', h('small', { class: 'sw-sub' }, 'Product card right swipe = box me daala')), st)));
    }
    var m = h('div', { class: 'menu' });
    function item(ic, col, t, s, fn) { m.appendChild(h('button', { onclick: fn }, h('div', { class: 'mi', style: { background: col + '22', color: col } }, icon(ic)), h('div', { class: 'mt' }, h('b', null, t), s ? h('small', null, s) : null), icon('chev', 'chev'))); }
    if (isAdmin()) item('settings', '#E07A5F', 'Admin Panel', 'Users, storage, sheet, reports', function () { go('admin'); });
    item('box', '#0E7490', 'Box size dhoondho', 'SKU likho → case size, dimension, weight', function () { go('boxsize'); });
    item('key', '#1FA38A', 'Apna PIN badlo', null, changePinSheet);
    item('logout', '#D64545', 'Logout', isAdmin() ? null : 'Dobara aane ke liye personal link chahiye', function () {
      confirmBox('Logout karein?', isAdmin() ? 'Admin login se wapas aa sakte ho.' : 'Is phone par dobara kholne ke liye Admin se apna personal link lena padega.', 'Logout', true).then(function (y) { if (y) logout(false, true); });
    });
    b.appendChild(m);
    var pend = S.jobs.filter(function (j) { return j.status !== 'done' && j.status !== 'draft'; }).length;
    b.appendChild(h('div', { class: 'hint', style: { textAlign: 'center' } }, 'PackProof v' + VERSION + ' · ' + pend + ' pending upload · ' + S.hist.length + ' history'));
  }
};
/* ---------- profile photo ---------- */
function avatarSheet(forUser, done) {
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'Profile photo'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Apni photo lagao — ye sirf app me aapke naam ke saath dikhegi.'));
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      closeSheet();
      var ok = openCamera({ mode: 'single', facing: 'user', square: true, title: 'Selfie', sub: 'Chehra gol ke andar rakho',
        onShot: function (blob) { return setAvatarFrom(blob, forUser, done); },
        fallback: function () { CAP.avFor = forUser; CAP.avDone = done; pick('gal', 'avatar', {}); },
        gallery: function () { CAP.avFor = forUser; CAP.avDone = done; pick('gal', 'avatar', {}); } });
      if (!ok) { CAP.avFor = forUser; CAP.avDone = done; pick('gal', 'avatar', {}); }
    } }, icon('camera'), 'Camera se photo lo'));
    sh.appendChild(h('button', { class: 'btn btn-g', onclick: function () { closeSheet(); CAP.avFor = forUser; CAP.avDone = done; pick('gal', 'avatar', {}); } }, icon('image'), 'Gallery se chuno'));
    var cur = forUser || me();
    if (cur && cur.photo) sh.appendChild(h('button', { class: 'btn btn-od btn-sm', onclick: function () { closeSheet(); saveAvatar('', forUser, done); } }, icon('trash'), 'Photo hatao'));
  });
}
// center-crop to a square, shrink to ~128px, keep under the server's 8.8KB limit
function setAvatarFrom(file, forUser, done) {
  forUser = forUser || CAP.avFor; done = done || CAP.avDone; CAP.avFor = CAP.avDone = null;
  busy('Photo set ho rahi hai…');
  return decode(file).then(function (bmp) {
    var src = bmp._img || bmp, m = Math.min(bmp.width, bmp.height);
    var cv = document.createElement('canvas'), out = '';
    [128, 112, 96, 84].some(function (sz) {
      cv.width = cv.height = sz;
      var x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
      x.drawImage(src, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, sz, sz);
      return [0.8, 0.7, 0.6, 0.5].some(function (q) { out = cv.toDataURL('image/jpeg', q); return out.length < 8400; });
    });
    try { bmp.close && bmp.close(); } catch (e) {}
    unbusy();
    if (out.length >= 8400) throw new Error('Photo set nahi hui, doosri try karo');
    return saveAvatar(out, forUser, done);
  }).catch(function (e) { unbusy(); toast(e.message, true); });
}
function saveAvatar(dataUrl, forUser, done) {
  if (forUser) { forUser.photo = dataUrl; if (done) done(dataUrl); return Promise.resolve(); }
  busy('Save ho raha hai…');
  return api('setMyAvatar', dataUrl).then(function (r) {
    unbusy();
    if (!r.ok) { toast(r.error, true); return; }
    S.sess.user.photo = r.user.photo; ls.set('pp3_sess', S.sess); ls.set('pp3_last', S.sess.user);
    toast(dataUrl ? '✨ Photo lag gayi' : 'Photo hata di'); confetti();
    if (S.screen === 'profile') SCR.profile.show(); else go('profile');
  });
}
function changePinSheet() {
  openSheet(function (sh) {
    function pinI(ph) { return h('input', { class: 'inp', type: 'tel', inputmode: 'numeric', maxlength: '4', placeholder: ph, style: { textAlign: 'center', letterSpacing: '8px', fontSize: '20px' } }); }
    var a = pinI('Purana PIN'), b = pinI('Naya PIN'), c = pinI('Naya PIN dobara');
    sh.appendChild(h('h2', null, 'PIN badlo'));
    sh.appendChild(a); sh.appendChild(b); sh.appendChild(c);
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      if (!/^\d{4}$/.test(b.value) || b.value !== c.value) { toast('Naya PIN 4 digit ka aur dono same hone chahiye', true); return; }
      busy('Save ho raha hai…');
      api('changeMyPin', a.value, b.value).then(function (r) {
        unbusy();
        if (!r.ok) { toast(r.error, true); return; }
        startSession({ token: r.token, user: me() });
        sha('pp3:' + me().id + ':' + b.value).then(function (v) { var o = ls.get('pp3_offline', {}); o[me().id] = v; ls.set('pp3_offline', o); });
        closeSheet(); toast('PIN badal gaya ✓');
      });
    } }, 'Save'));
  });
}
