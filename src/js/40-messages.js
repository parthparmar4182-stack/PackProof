/* =====================================================================
 *  MESSAGES (packer <-> admin) + PHOTO MISSING alerts      — v5.4
 *  - A packer / dispatch user has one chat with "Admin" (all admins see it).
 *  - Admin sees one chat per packer and can reply in it.
 *  - Messages are NOT saved: the server keeps them only in its temporary
 *    cache (gone after 6 h) and the phone keeps them only in memory.
 *    The phone stores just "last read" times (no message text).
 *  - The phone asks for new messages every 60 s while the app is open
 *    (every 12 s while the chat is on screen) and shows a notification.
 *  - "Photo upload nahi hui": packed DOCs with no photo (from the pack
 *    index) are shown on Home for everyone, with a notification once a day.
 * ===================================================================== */
ls.set('pp5_msgs', null);   // never keep message text on the phone
S.msgs = { list: [], since: 0, seen: ls.get('pp5_msg_seen', {}) };
var MSG = { busy: null, timer: null, open: '' };
// People in the chat (name + DP). Kept in memory only, refreshed every 10 min.
S.msgPeople = {}; MSG.pplAt = 0;
function loadMsgPeople(force) {
  if (!S.sess || (!force && Date.now() - MSG.pplAt < 600000)) return Promise.resolve();
  MSG.pplAt = Date.now();
  var fill = function (l) { (l || []).forEach(function (x) { S.msgPeople[x.id] = x; }); if (S.screen === 'messages') drawMessages(); };
  return api('getMsgPeople').then(function (r) {
    if (r.ok) { fill(r.people); return; }
    // Older server: admin can still use the users list.
    if (isAdmin()) return api('adminListUsers').then(function (r2) { if (r2.ok) { S.usersCache = r2.users; fill(r2.users); } });
    MSG.pplAt = Date.now() - 540000;   // retry in a minute
  });
}
// Who wrote this message: by id (new messages), else packer = thread owner, else admin by name.
function msgPerson(x) {
  var P = S.msgPeople, id = x.u || (x.r !== 'admin' ? x.t : '');
  if (id && P[id]) return P[id];
  var byName = Object.keys(P).map(function (k) { return P[k]; }).filter(function (y) { return y.name === x.n; })[0];
  if (byName) return byName;
  var u = me(); if (u && (x.u === u.id || (!x.u && x.n === u.name))) return u;
  return { id: id, name: x.n || (x.r === 'admin' ? 'Admin' : 'Packer'), role: x.r, gender: 'm' };
}
function personOf(id, name) { return S.msgPeople[id] || { id: id, name: name || 'Packer', gender: 'm' }; }
// Only the "last read" times are kept (no text). Message list stays in memory.
function msgSave() {
  if (S.msgs.list.length > 400) S.msgs.list = S.msgs.list.slice(-400);
  var cut = Date.now() - 7 * 864e5; Object.keys(S.msgs.seen).forEach(function (k) { if (S.msgs.seen[k] < cut) delete S.msgs.seen[k]; });
  ls.set('pp5_msg_seen', S.msgs.seen);
}
function myThread() { var u = me(); return u ? u.id : ''; }
function msgThreads() {
  var m = {};
  S.msgs.list.forEach(function (x) {
    var t = m[x.t] || (m[x.t] = { id: x.t, name: x.tn, last: null, unread: 0 });
    t.last = x; t.name = x.tn || t.name;
  });
  Object.keys(m).forEach(function (k) { m[k].unread = msgUnreadIn(k); });
  return Object.keys(m).map(function (k) { return m[k]; }).sort(function (a, b) { return b.last.ts - a.last.ts; });
}
// Unread = messages in that chat from the other side, newer than what I last opened.
function msgUnreadIn(t) {
  var seen = S.msgs.seen[t] || 0, mine = isAdmin() ? function (x) { return x.r === 'admin'; } : function (x) { return x.r !== 'admin'; };
  return S.msgs.list.filter(function (x) { return x.t === t && x.ts > seen && !mine(x); }).length;
}
function msgUnread() {
  if (!S.sess) return 0;
  if (!isAdmin()) return msgUnreadIn(myThread());
  return msgThreads().reduce(function (a, t) { return a + t.unread; }, 0);
}
function updateMsgBadge() {
  var n = msgUnread();
  Array.prototype.forEach.call(document.querySelectorAll('.msg-n'), function (x) { x.textContent = n > 9 ? '9+' : n; x.classList.toggle('hidden', !n); });
}
function msgBtn() { return h('button', { class: 'ib bell msg-b', 'aria-label': 'Messages', onclick: function () { go('messages'); } }, icon('msg'), h('b', { class: 'msg-n bell-n hidden' })); }
function syncMessages(quiet) {
  if (!online() || !hasGAS() || !S.sess) return Promise.resolve();
  if (MSG.busy) return MSG.busy;
  return MSG.busy = api('getMessages', S.msgs.since || 0).then(function (r) {
    if (!r || !r.ok) return;
    takeMessages(r.msgs);
  }).then(function () { MSG.busy = null; updateMsgBadge(); }, function () { MSG.busy = null; });
}
// New messages, from getMessages or from the 15-second list sync (same request).
function takeMessages(list) {
  var lastNotified = ls.get('pp5_msg_nt', 0);
  var have = {}; S.msgs.list.forEach(function (x) { have[x.i] = 1; });
  var fresh = (list || []).filter(function (x) { return !have[x.i]; });
  if (!fresh.length) return;
  S.msgs.list = S.msgs.list.concat(fresh).sort(function (a, b) { return a.ts - b.ts; });
  S.msgs.since = Math.max(S.msgs.since || 0, fresh[fresh.length - 1].ts);
  msgSave();
  // Notify only for messages from the other side that were never notified on this phone.
  var incoming = fresh.filter(function (x) { return (isAdmin() ? x.r !== 'admin' : x.r === 'admin') && x.ts > lastNotified && x.ts > (S.msgs.seen[x.t] || 0); });
  if (incoming.length) {
    var x = incoming[incoming.length - 1];
    if (!(S.screen === 'messages' && MSG.open === x.t && !document.hidden))
      notify('💬 ' + (isAdmin() ? x.n : 'Admin (' + x.n + ')'), x.x.slice(0, 120), { go: 'messages', tag: 'msg-' + x.t, kind: 'info', toastBody: true });
    ls.set('pp5_msg_nt', x.ts);
  }
  if (S.screen === 'messages') drawMessages();
}
function msgLoop() {
  clearTimeout(MSG.timer);
  // Chat open: 12 s. App in background: 2 min (so a phone notification can still come).
  // App open on any other screen: messages come with the 15-second list sync, no extra request.
  var every = document.hidden ? 120000 : S.screen === 'messages' ? 12000 : 60000;
  MSG.timer = setTimeout(function () {
    if (S.sess) {
      if (document.hidden || S.screen === 'messages' || !PIDX.msgOk || Date.now() - (PIDX.last || 0) > 45000) syncMessages();
      if (!document.hidden) checkNoPhoto();
    }
    msgLoop();
  }, every);
}
document.addEventListener('visibilitychange', function () { if (!document.hidden && S.sess) { syncMessages(); msgLoop(); } });

SCR.messages = {
  build: function (el) {
    el.appendChild(topbar('Messages', isAdmin() ? 'Packers se baat' : 'Admin se baat', function () { if (isAdmin() && MSG.open) { MSG.open = ''; drawMessages(); } else go('home', null, true); }));
    el.appendChild(h('div', { id: 'msg-body', class: 'v5p' }));
  },
  show: function (el, params) {
    MSG.open = isAdmin() ? (params && params.thread) || '' : myThread();
    loadMsgPeople(); drawMessages(); syncMessages(); msgLoop();
  }
};
function drawMessages() {
  var b = $('msg-body'); if (!b) return; clear(b);
  if (isAdmin() && !MSG.open) { drawMsgThreads(b); return; }
  drawMsgChat(b, MSG.open);
}
function drawMsgThreads(b) {
  var ts = msgThreads();
  b.appendChild(h('button', { class: 'btn btn-p', onclick: msgNewThreadSheet }, icon('plus'), 'Packer ko message bhejo'));
  if (!ts.length) { b.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '💬'), 'Abhi koi message nahi. Packer app me Messages se aapko likh sakte hain.')); return; }
  var l = h('div', { class: 'stagger' });
  ts.forEach(function (t) {
    l.appendChild(h('button', { class: 'list-row msg-th' + (t.unread ? ' un' : ''), onclick: function () { MSG.open = t.id; drawMessages(); } },
      h('div', { class: 'msg-av' }, avatar(personOf(t.id, t.name), 44)),
      h('div', { class: 'm' }, h('div', { class: 't' }, (personOf(t.id, t.name).name) || t.name || 'Packer'),
        h('div', { class: 's' }, (t.last.r === 'admin' ? (t.last.n || 'Admin') + ': ' : '') + t.last.x)),
      h('div', { class: 'msg-meta' }, h('small', null, msgTime(t.last.ts)), t.unread ? h('b', { class: 'msg-cnt' }, t.unread) : null)));
  });
  b.appendChild(l);
}
function msgTime(ts) {
  var d = new Date(ts), now = new Date();
  var hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  return d.toDateString() === now.toDateString() ? hm : pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + ' ' + hm;
}
function drawMsgChat(b, t) {
  var list = S.msgs.list.filter(function (x) { return x.t === t; });
  var hd = h('div', { class: 'msg-hd' });
  if (isAdmin()) {
    var pu = personOf(t, (list[0] && list[0].tn) || findUserName(t));
    hd.appendChild(h('div', { class: 'msg-av' }, avatar(pu, 40)));
    hd.appendChild(h('div', { class: 'm' }, h('b', null, pu.name || 'Packer'), h('small', null, roleLabel(pu.role || 'packer'))));
  } else {
    var ads = Object.keys(S.msgPeople).map(function (k) { return S.msgPeople[k]; }).filter(function (y) { return y.role === 'admin' && y.active !== false; });
    var st = h('div', { class: 'msg-avs' });
    (ads.length ? ads.slice(0, 3) : [{ name: 'Admin', gender: 'm', color: '#1FA38A' }]).forEach(function (a) { st.appendChild(avatar(a, 36)); });
    hd.appendChild(st);
    hd.appendChild(h('div', { class: 'm' }, h('b', null, 'Admin'), h('small', null, ads.length ? ads.map(function (a) { return a.name; }).join(', ') : 'Sabhi admin ye chat dekhte hain')));
  }
  b.appendChild(hd);
  var box = h('div', { class: 'msg-list' });
  box.appendChild(h('div', { class: 'msg-note' }, icon('lock'), 'Messages kahin save nahi hote — 6 ghante baad apne aap mit jaate hain.'));
  if (!list.length) box.appendChild(h('div', { class: 'empty' }, isAdmin() ? 'Pehla message likho' : 'Koi dikkat, sawaal ya DOC ki baat? Admin ko yahan likho.'));
  var lastDay = '', lastWho = '';
  list.forEach(function (x) {
    var day = new Date(x.ts).toDateString();
    if (day !== lastDay) { box.appendChild(h('div', { class: 'msg-day' }, day === new Date().toDateString() ? 'Aaj' : msgTime(x.ts).split(' ')[0])); lastDay = day; lastWho = ''; }
    var u0 = me() || {}, mine = x.u ? x.u === u0.id : (isAdmin() ? x.r === 'admin' && x.n === u0.name : x.r !== 'admin');
    var who = msgPerson(x), wk = (x.u || x.n || '') + '|' + x.r, first = wk !== lastWho; lastWho = wk;
    var bub = h('div', { class: 'msg ' + (mine ? 'me' : 'them') },
      !mine && first ? h('div', { class: 'msg-n2' }, (who.name || x.n) + (x.r === 'admin' ? ' · Admin' : '')) : null,
      h('div', { class: 'msg-x' }, x.x),
      x.d ? h('button', { class: 'msg-doc', onclick: function () { go('pack', { doc: x.d }); } }, icon('box'), x.d) : null,
      h('div', { class: 'msg-t' }, msgTime(x.ts) + (x.pending ? ' · bhej rahe…' : x.err ? ' · ❌ nahi gaya' : '')));
    // Their messages: DP + name on the left (first of a group), so you know who wrote.
    box.appendChild(mine ? bub : h('div', { class: 'msg-line' + (first ? '' : ' cont') }, h('div', { class: 'msg-av sm' }, first ? avatar(who, 32) : null), bub));
  });
  b.appendChild(box);
  // composer
  var ta = h('textarea', { class: 'inp msg-in', rows: '2', maxlength: '500', placeholder: 'Message likho…' });
  var dc = h('input', { class: 'inp msg-docin', inputmode: 'numeric', placeholder: 'DOC (optional)', maxlength: '20' });
  if (MSG.draftDoc) { dc.value = MSG.draftDoc; MSG.draftDoc = ''; }
  var send = h('button', { class: 'btn btn-p msg-send', onclick: function () { msgSend(t, ta.value, dc.value); } }, icon('check'), 'Bhejo');
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send.click(); } });
  b.appendChild(h('div', { class: 'msg-comp' }, ta, h('div', { class: 'msg-row' }, dc, send)));
  S.msgs.seen[t] = Date.now(); msgSave(); updateMsgBadge();
  setTimeout(function () { box.scrollTop = box.scrollHeight; window.scrollTo(0, document.body.scrollHeight); }, 30);
}
function findUserName(id) { var u = (S.usersCache || []).filter(function (x) { return x.id === id; })[0]; return u ? u.name : ''; }
function msgSend(t, text, docRaw) {
  text = String(text || '').trim();
  if (!text) { toast('Message khaali hai', true); return; }
  if (!online()) { toast('Internet nahi hai — message baad me bhejo', true); return; }
  var doc = String(docRaw || '').trim();
  if (doc) doc = canonDoc(/^\d+$/.test(doc) ? S.settings.docPrefix + doc : doc) || '';
  var u = me() || {}, tmp = { i: 'tmp' + Date.now(), t: t, tn: isAdmin() ? findUserName(t) : u.name, u: u.id, n: u.name, r: u.role, x: text.slice(0, 500), d: doc, ts: Date.now(), pending: 1 };
  S.msgs.list.push(tmp); drawMessages();
  api('sendMessage', text, isAdmin() ? t : null, doc).then(function (r) {
    var k = S.msgs.list.indexOf(tmp);
    if (!r.ok) { tmp.pending = 0; tmp.err = 1; toast(r.error, true); if (S.screen === 'messages') drawMessages(); return; }
    if (k >= 0) S.msgs.list.splice(k, 1);
    if (!S.msgs.list.some(function (x) { return x.i === r.msg.i; })) S.msgs.list.push(r.msg);
    S.msgs.seen[t] = Date.now(); msgSave(); vib(15);
    if (S.screen === 'messages') drawMessages();
  });
}
function msgNewThreadSheet() {
  busy('Packers aa rahe hain…');
  api('adminListUsers').then(function (r) {
    unbusy();
    if (!r.ok) { toast(r.error, true); return; }
    S.usersCache = r.users; r.users.forEach(function (x) { if (!S.msgPeople[x.id]) S.msgPeople[x.id] = x; });
    var others = r.users.filter(function (x) { return x.role !== 'admin' && x.active !== false; });
    openSheet(function (sh) {
      sh.appendChild(h('h2', null, 'Kisko message bhejna hai?'));
      if (!others.length) sh.appendChild(h('div', { class: 'sh-sub' }, 'Abhi koi packer nahi hai.'));
      others.forEach(function (x) {
        sh.appendChild(h('button', { class: 'list-row', onclick: function () { closeSheet(); MSG.open = x.id; drawMessages(); } },
          h('div', { class: 'msg-av' }, avatar(x, 40)), h('div', { class: 'm' }, h('div', { class: 't' }, x.name), h('div', { class: 's' }, roleLabel(x.role))), icon('chev')));
      });
      sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Cancel'));
    });
  });
}
// Ask about a DOC from anywhere (e.g. photo missing list): open the chat with the DOC filled in.
function msgAboutDoc(doc) { MSG.draftDoc = doc; go('messages'); }

/* ---------- Photo upload nahi hui ---------- */
function noPhotoList() {
  var np = (S.pidx && S.pidx.nophoto) || {};
  var localDone = {};
  // DOCs whose photos are still in this phone's upload queue are not "missing".
  (S.jobs || []).forEach(function (j) { if (j.doc && j.status !== 'done') localDone[j.doc] = 1; });
  return Object.keys(np).filter(function (d) { return !localDone[d] && !(np[d].ck && S.ckDocs && S.ckDocs[d]); })
    .map(function (d) { return { doc: d, pd: np[d].pd, age: np[d].a || 0, party: np[d].p || '', ck: !!np[d].ck }; })
    .sort(function (a, b) { return (b.age - a.age) || a.doc.localeCompare(b.doc, undefined, { numeric: true }); });
}
// Notify once per DOC (only for DOCs packed yesterday or before: today's photos may still be uploading).
function checkNoPhoto() {
  if (!S.sess) return;   // every user, dispatch too
  var seen = ls.get('pp5_np_seen', {}), now = Date.now(), fresh = [];
  noPhotoList().forEach(function (x) { if (x.age >= 1 && !seen[x.doc]) { fresh.push(x); seen[x.doc] = now; } });
  Object.keys(seen).forEach(function (d) { if (now - seen[d] > 8 * 864e5) delete seen[d]; });
  ls.set('pp5_np_seen', seen);
  if (!fresh.length) return;
  notify('📷 DOC complete nahi: ' + fresh.length + ' (photo / checklist baaki)', fresh.slice(0, 4).map(function (x) { return x.doc; }).join(', ') + (fresh.length > 4 ? ' …' : '') + ' — photo upload karo', { kind: 'err', go: 'home', tag: 'nophoto', toastBody: true });
}
function noPhotoCard() {
  var l = noPhotoList(); if (!l.length) return null;
  return h('button', { class: 'np-card', onclick: noPhotoSheet },
    h('div', { class: 'np-i' }, icon('camera')),
    h('div', { class: 'm' }, h('b', null, l.length + ' DOC complete nahi (photo / checklist baaki)'), h('small', null, l.slice(0, 3).map(function (x) { return x.doc; }).join(', ') + (l.length > 3 ? ' …' : '') + ' · tap karke dekho')),
    icon('chev'));
}
function noPhotoSheet() {
  var l = noPhotoList();
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'DOC complete nahi'));
    sh.appendChild(h('div', { class: 'sh-sub' }, 'Ye DOC pack ho gaye (pichhle 7 din) par inki photo ya checklist photo nahi mili. Camera dabao aur upload karo.'));
    var w = h('div', { class: 'np-list' });
    l.slice(0, 150).forEach(function (x) {
      w.appendChild(h('div', { class: 'list-row' },
        h('div', { class: 'ri np-ri' }, icon('camera')),
        h('div', { class: 'm' }, h('div', { class: 't' }, x.doc), h('div', { class: 's' }, (x.ck ? '📋 Sirf checklist baaki · ' : '📷 Photo nahi · ') + (x.party ? x.party + ' · ' : '') + 'Pack: ' + x.pd + (x.age ? ' · ' + x.age + ' din' : ' · aaj'))),
        h('button', { class: 'ib', 'aria-label': 'Message', onclick: function () { closeSheet(); msgAboutDoc(x.doc); } }, icon('msg')),
        h('button', { class: 'ib np-up', 'aria-label': 'Photo lo', onclick: function () { closeSheet(); setDoc(x.doc); if (x.ck) { S.ui.type = 'checklist'; S.ui.customLbl = 'Checklist'; saveUI(); } go('capture'); } }, icon('camera'))));
    });
    sh.appendChild(w);
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Band karo'));
  });
}
