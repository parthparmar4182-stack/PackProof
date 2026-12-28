/* =====================================================================
 *  LOGIN / SESSION
 *  Privacy: the login screen never lists other people. You type your own
 *  name (or continue as the last person who used THIS phone) + PIN.
 * ===================================================================== */
function sha(s) {
  if (window.crypto && crypto.subtle && window.TextEncoder) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    }).catch(function () { return weakHash(s); });
  }
  return Promise.resolve(weakHash(s));
}
function weakHash(s) { var x = 0; for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return 'w' + x; }
function startSession(r, pin) {
  S.sess = { token: r.token, user: r.user, at: Date.now() };
  ls.set('pp3_sess', S.sess);
  if (r.settings) { S.settings = Object.assign(S.settings, r.settings); ls.set('pp3_settings', S.settings); }
  ls.set('pp3_last', r.user);
  if (pin) sha('pp3:' + r.user.name.toLowerCase() + ':' + pin).then(function (v) {
    var o = ls.get('pp3_offline2', {}); o[r.user.name.toLowerCase()] = { v: v, token: r.token, user: r.user }; ls.set('pp3_offline2', o);
  });
  S.authLost = false; Outbox.paused = false;
}
function logout(silent, forget) {
  S.sess = null; ls.set('pp3_sess', null); S.ov = null;
  S.msgs = { list: [], since: 0, seen: {} }; ls.set('pp5_msg_seen', null); ls.set('pp5_msg_nt', null); clearTimeout(MSG.timer); S.msgPeople = {}; MSG.pplAt = 0; // next user on this phone must not see these chats
  if (forget) ls.set('pp3_last', null);
  $('bnav').className = '';
  go('login');
  if (!silent) toast('Logout ho gaya. Pending uploads safe hain.');
}
function enterApp(restore) {
  S.authLost = false; Outbox.paused = false;
  var single = draftsOf('single')[0];
  var mdraft = draftsOf('manifest')[0];
  var fresh = S.ui.at && Date.now() - S.ui.at < 12 * 3600e3;
  var capt = ls.get('pp3_capturing', null);
  ls.set('pp3_capturing', null);
  if (restore && single) { go('preview', { id: single.id }); toast('📷 Pichli photo wapas mil gayi — check karke upload karo'); }
  else if (restore && mdraft) { go('manifest'); toast('📋 Manifest photo wapas mil gayi'); }
  else if (restore && fresh && RESTORABLE[S.ui.screen]) go(S.ui.screen);
  else go('home');
  if (restore && capt && Date.now() - capt.at < 15 * 60e3 && !single) setTimeout(function () {
    openSheet(function (sh) {
      sh.appendChild(h('div', { class: 'sheet-ic warn' }, icon('camera')));
      sh.appendChild(h('h2', null, 'Camera ke time app band ho gayi thi'));
      sh.appendChild(h('div', { class: 'sh-sub' }, 'Phone ne memory bachane ke liye browser band kar diya. Photo aapki Gallery me hogi — "Gallery" button se wahi photo chuno. In-app camera use karoge to ye nahi hoga.'));
      sh.appendChild(h('button', { class: 'btn btn-p', onclick: closeSheet }, 'Theek hai'));
    });
  }, 900);
  setTimeout(afterLogin, 300);
}
function afterLogin() {
  syncPackIndex(true).then(function () { if (S.screen === 'home') drawHomeOverview(); if (S.screen === 'pack') renderPack(); });
  // Auto sync every 15 s while the app is open (any screen). Small "same" reply when nothing changed.
  if (!PIDX.timer) PIDX.timer = setInterval(function () {
    if (!S.sess || document.hidden) return;
    syncPackIndex(false).then(function () {
      if (S.screen === 'home') drawHomeOverview();   // pack screen is not redrawn under the packer's hands
      if (S.screen === 'dispatch' && typeof loadDispatch === 'function') loadDispatch();
    });
  }, 15000);
  packReminderLoop();
  updateBell();
  if (S.justJoined) {
    S.justJoined = false;
    notify('👋 Welcome ' + me().name + '!', 'Ab ye app aapke naam se chalega. Install karne ke liye Chrome menu ⋮ → Install app.', { kind: 'ok', toast: false });
    if (notifSupported() && Notification.permission === 'default') setTimeout(notifIntro, 1200);
  }
  recoverRaw();
  resumeReshipLogs();
  Outbox.kick(200);
  loadOrderIndex();
  syncCouriers();
  syncCatalog();
  if (online()) gs('whoami', [S.sess.token], 20000).then(function (r) {
    if (r && r.ok) { S.sess.user = r.user; ls.set('pp3_sess', S.sess); ls.set('pp3_last', r.user); if (r.settings) { S.settings = Object.assign(S.settings, r.settings); ls.set('pp3_settings', S.settings); } syncCatalog(); applyRoleUI(); if (S.screen === 'home') renderHome(); }
    else if (r && r.code === 'AUTH') onAuthLost(r.error);
  }, function () {});
}
function notifIntro() {
  openSheet(function (sh) {
    sh.appendChild(h('div', { class: 'sheet-ic' }, icon('bell')));
    sh.appendChild(h('h2', null, 'Notifications ON karein?'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Upload complete, atki photo, pending orders aur packing reminder (aapke naam ke saath) phone par aayenge.'));
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () { closeSheet(); askNotifPermission(); } }, icon('bell'), 'Haan, ON karo'));
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Baad me'));
  });
}
function markSVG(cls) {
  var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '-20 -20 506 508'); s.setAttribute('class', cls);
  s.innerHTML = '<path d="M466 232 H0 V0 H232 A233.5 233.5 0 0 1 232 467 H0 L222 232"/>';
  return s;
}
function brandHero() {
  return h('div', { class: 'logo-row hero-logo' }, markSVG('mini-mark draw'), h('div', { class: 'mini-word' }), h('div', { class: 'mini-tag' }));
}

/* ---------- CONNECT (first run on Netlify: paste the Apps Script URL) ---------- */
SCR.connect = {
  build: function (el) {
    var inp = h('input', { class: 'inp', placeholder: 'https://script.google.com/macros/s/…/exec', value: apiUrl() });
    var msg = h('div', { class: 'hint' });
    el.appendChild(h('div', { class: 'login-wrap' }, brandHero(),
      h('div', { class: 'login-title' }, 'Server connect karo'),
      h('div', { class: 'login-sub' }, 'Apps Script Web App ka URL paste karo (sirf ek baar). Admin ise config.js me bhi daal sakta hai.'),
      h('div', { class: 'card glass stagger' }, h('label', { class: 'lb' }, 'Web App URL'), inp, msg,
        h('button', { class: 'btn btn-p', onclick: function () {
          var u = inp.value.trim();
          if (!/^https:\/\/script\.google\.com\/macros\/s\/[-\w]+\/exec/.test(u)) { toast('URL …/exec par khatam hona chahiye', true); return; }
          busy('Server check ho raha hai…');
          fetchApi('getBoot', [], 20000, u).then(function (r) {
            unbusy();
            if (!r || !r.ok) { msg.textContent = '❌ ' + ((r && r.error) || 'Galat jawab'); return; }
            ls.set('pp3_api', u); toast('✅ Server connect ho gaya');
            S.settings = Object.assign(S.settings, r.settings); ls.set('pp3_settings', S.settings);
            go(r.hasUsers ? 'login' : 'setup');
          }, function (e) { unbusy(); msg.textContent = '❌ ' + e.message; });
        } }, icon('link'), 'Connect'))));
  }
};

/* ---------- FIRST ADMIN ---------- */
SCR.setup = {
  build: function (el) {
    var g = 'm', av = h('div', { class: 'av-pop' });
    function prev() { clear(av).appendChild(h('div', { class: 'av-ring big' }, avatar({ gender: g, color: '#1FA38A' }, 92))); }
    var name = h('input', { class: 'inp', placeholder: 'Aapka naam (jaise Rahul Kumar)', autocomplete: 'off' });
    var p1 = h('input', { class: 'inp pin-in', type: 'tel', inputmode: 'numeric', maxlength: '4', placeholder: '4 digit PIN' });
    var p2 = h('input', { class: 'inp pin-in', type: 'tel', inputmode: 'numeric', maxlength: '4', placeholder: 'PIN dobara' });
    var gm = h('button', { class: 'on', onclick: function () { g = 'm'; gm.className = 'on'; gf.className = ''; prev(); } }, avatar({ gender: 'm', color: '#3D5A80' }, 54), 'Male');
    var gf = h('button', { onclick: function () { g = 'f'; gf.className = 'on'; gm.className = ''; prev(); } }, avatar({ gender: 'f', color: '#E07A5F' }, 54), 'Female');
    prev();
    el.appendChild(h('div', { class: 'login-wrap' }, brandHero(),
      h('div', { class: 'login-title' }, 'Welcome to PackProof'),
      h('div', { class: 'login-sub' }, 'Pehli baar setup — Admin account banao. Packers ko aap baad me add karoge.'),
      h('div', { class: 'card glass stagger' },
        h('div', { style: { display: 'flex', justifyContent: 'center', marginBottom: '12px' } }, av),
        h('label', { class: 'lb' }, 'Naam'), name,
        h('label', { class: 'lb' }, 'Gender'), h('div', { class: 'gender' }, gm, gf),
        h('label', { class: 'lb' }, 'Admin PIN'), p1, p2,
        h('button', { class: 'btn btn-p', onclick: function () {
          if (!name.value.trim()) { toast('Naam likho', true); return; }
          if (!/^\d{4}$/.test(p1.value)) { toast('PIN 4 digit ka hona chahiye', true); return; }
          if (p1.value !== p2.value) { toast('Dono PIN same nahi hain', true); return; }
          busy('Admin account ban raha hai…');
          gs('setupFirstAdmin', [name.value.trim(), g, p1.value]).then(function (r) {
            unbusy();
            if (!r || !r.ok) { toast((r && r.error) || 'Error', true); return; }
            startSession(r, p1.value);
            confetti(true); enterApp(false);
          }, function (e) { unbusy(); toast(e.message, true); });
        } }, icon('check'), 'Shuru karo'))));
  }
};

/* ---------- ENTRY (no login screen for packers) ----------
 * Packers open their PERSONAL LINK once (…/?u=CODE). The phone is signed
 * in for a year and the app opens straight to Home every time after.
 * Without a link we only show how to get one, plus a small Admin login. */
function linkCodeFromUrl() {
  try { var q = new URLSearchParams(location.search); return q.get('u') || ''; } catch (e) { return ''; }
}
function cleanUrl() { try { history.replaceState(null, '', location.pathname); } catch (e) {} }
function redeemFromUrl() {
  var code = linkCodeFromUrl();
  if (!code) return Promise.resolve(false);
  cleanUrl();
  if (!online()) { toast(tr('Link kholne ke liye internet chahiye'), true); return Promise.resolve(false); }
  return gs('redeemInvite', [code], 25000).then(function (r) {
    if (!r || !r.ok) { S.linkError = (r && r.error) || 'Link galat hai'; return false; }
    if (S.sess && S.sess.user && S.sess.user.id !== r.user.id) toast(tr('Account badla: ') + r.user.name);
    startSession(r, null);
    S.justJoined = true;
    return true;
  }, function (e) { S.linkError = e.message; return false; });
}
SCR.login = {
  build: function (el) { el.appendChild(h('div', { class: 'login-wrap', id: 'lg-wrap' })); },
  show: function () { drawWelcome(); }
};
function drawWelcome() {
  var w = clear($('lg-wrap'));
  w.appendChild(brandHero());
  w.appendChild(h('div', { class: 'welcome stagger' },
    h('div', { class: 'wl-ic' }, icon('link')),
    h('div', { class: 'login-title' }, 'Apna personal link kholo'),
    h('div', { class: 'login-sub' }, 'Ye app aapke apne link se khulta hai — koi password nahi. Admin aapko WhatsApp par link bhejega; use ek baar kholo, phir app seedha khulega.'),
    S.linkError ? h('div', { class: 'banner err' }, icon('alert', 'ico'), h('div', null, S.linkError)) : null,
    h('div', { class: 'card flat steps-card' },
      h('div', { class: 'stp' }, h('b', null, '1'), h('span', null, 'Admin se apna link lo')),
      h('div', { class: 'stp' }, h('b', null, '2'), h('span', null, 'Link Chrome me kholo')),
      h('div', { class: 'stp' }, h('b', null, '3'), h('span', null, 'Menu ⋮ → "Install app" — bas!')))));
  w.appendChild(h('div', { class: 'lang-row' }, langSwitch()));
  w.appendChild(h('button', { class: 'chip admin-chip', onclick: adminLoginSheet }, icon('lock', 'ico'), 'Admin login'));
}
function adminLoginSheet() {
  openSheet(function (sh) {
    var last = ls.get('pp3_last', null);
    var nameInp = h('input', { class: 'inp center', placeholder: 'Admin ka naam', autocomplete: 'username', value: last && last.role === 'admin' ? last.name : '' });
    var pin = '', busyNow = false;
    var dots = h('div', { class: 'dots' }, h('i'), h('i'), h('i'), h('i'));
    var msg = h('div', { class: 'pin-msg' });
    sh.appendChild(h('div', { class: 'sheet-ic' }, icon('lock')));
    sh.appendChild(h('h2', null, 'Admin login'));
    sh.appendChild(nameInp); sh.appendChild(dots); sh.appendChild(msg);
    var pad = h('div', { class: 'pad' });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].forEach(function (k) {
      pad.appendChild(h('button', { class: k === 'del' || !k ? 'fn' : '', onclick: function () { if (k) press(k); } }, k === 'del' ? '⌫' : k));
    });
    sh.appendChild(pad);
    function draw() { for (var i = 0; i < 4; i++) dots.children[i].className = i < pin.length ? 'f' : ''; }
    function fail(t) { busyNow = false; pin = ''; draw(); msg.textContent = tr(t); vib([40, 40, 40]); dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); }
    function press(k) {
      if (busyNow) return; vib(8);
      if (k === 'del') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k;
      msg.textContent = ''; draw();
      if (pin.length === 4) submit();
    }
    function submit() {
      var nm = nameInp.value.trim();
      if (!nm) { fail('Pehle apna naam likho'); nameInp.focus(); return; }
      busyNow = true;
      if (!online()) { fail('Internet chahiye'); return; }
      msg.innerHTML = '<span style="color:var(--muted)">…</span>';
      gs('loginByName', [nm, pin], 20000).then(function (r) {
        if (!r || !r.ok) { fail((r && r.error) || 'Galat PIN'); return; }
        startSession(r, null); dots.classList.add('okp'); vib([10, 30, 10]);
        setTimeout(function () { closeSheet(); enterApp(true); }, 350);
      }, function (e) { fail(e.message); });
    }
    setTimeout(function () { if (!nameInp.value) nameInp.focus(); }, 350);
  });
}

/* ---------- ADMIN: share a person's link ---------- */
function appBaseUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
function shareLinkSheet(u, regenerate) {
  busy(tr('Link ban raha hai…'));
  api('adminInvite', u.id, !!regenerate).then(function (r) {
    unbusy();
    if (!r.ok) { toast(r.error, true); return; }
    var link = appBaseUrl() + '?u=' + r.code;
    openSheet(function (sh) {
      sh.appendChild(h('div', { style: { display: 'flex', justifyContent: 'center', margin: '4px 0 10px' } }, h('div', { class: 'av-ring big' }, avatar(r.user, 76))));
      sh.appendChild(h('h2', { style: { textAlign: 'center' } }, r.user.name + ' ka personal link'));
      sh.appendChild(h('div', { class: 'sh-sub', style: { textAlign: 'center' } }, 'Ye link sirf ' + r.user.name + ' ko bhejo. Isse kholte hi app unke naam se chalu ho jayega — koi login nahi.'));
      sh.appendChild(h('div', { class: 'code mono linkbox' }, link));
      sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
        var msg = (S.lang === 'en'
          ? '📦 *PackProof — Dermatouch*\nHi ' + r.user.name + ', this is your personal app link:\n' + link + '\n\n1) Open it in Chrome\n2) Menu ⋮ → "Install app"\nDo not share this link with anyone.'
          : '📦 *PackProof — Dermatouch*\nNamaste ' + r.user.name + ', ye aapka personal app link hai:\n' + link + '\n\n1) Chrome me kholo\n2) Menu ⋮ → "Install app" dabao\nYe link kisi aur ko mat dena.');
        openUrl('https://wa.me/?text=' + encodeURIComponent(msg));
      } }, icon('msg'), 'WhatsApp par bhejo'));
      sh.appendChild(h('button', { class: 'btn btn-g', onclick: function () { copyText(link); } }, icon('copy'), 'Link copy karo'));
      sh.appendChild(h('button', { class: 'btn btn-od btn-sm', onclick: function () {
        confirmBox('Naya link banayein?', 'Purana link band ho jayega aur jin phones par wo khula hai wahan se ' + r.user.name + ' logout ho jayenge.', 'Naya link banao', true).then(function (y) { if (y) shareLinkSheet(u, true); });
      } }, icon('refresh'), 'Naya link (purana band)'));
    });
  });
}
