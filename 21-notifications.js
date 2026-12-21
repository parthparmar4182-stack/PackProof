/* =====================================================================
 *  NOTIFICATIONS
 *  In-app bell (always) + phone notifications (after permission).
 *  NOTE: a website can only show phone notifications while the app is
 *  open or in the background — fully-closed push needs a push server.
 * ===================================================================== */
var NT = { list: ls.get('pp3_notifs', []) };
function notifSupported() { return 'Notification' in window; }
function notify(title, body, opt) {
  opt = opt || {};
  title = tr(title); body = tr(body || '');
  NT.list.unshift({ id: uid(), at: Date.now(), title: title, body: body, kind: opt.kind || 'info', read: false, go: opt.go || '' });
  if (NT.list.length > 60) NT.list.length = 60;
  ls.set('pp3_notifs', NT.list);
  updateBell();
  if (opt.toast !== false && !document.hidden) toast(title + (body && opt.toastBody ? ' — ' + body : ''), opt.kind === 'err');
  if (notifSupported() && Notification.permission === 'granted' && (document.hidden || opt.system)) {
    var o = { body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: opt.tag || undefined, vibrate: [60, 40, 60] };
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(function (reg) { reg.showNotification(title, o); }).catch(function () { new Notification(title, o); });
      else new Notification(title, o);
    } catch (e) {}
  }
}
function unreadCount() { return NT.list.filter(function (n) { return !n.read; }).length; }
function updateBell() {
  var b = document.querySelectorAll('.bell-n');
  var n = unreadCount();
  Array.prototype.forEach.call(b, function (x) { x.textContent = n > 9 ? '9+' : n; x.classList.toggle('hidden', !n); if (n) { x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump'); } });
}
function bellBtn() {
  return h('button', { class: 'ib bell', onclick: notifSheet }, icon('bell'), h('b', { class: 'bell-n hidden' }));
}
function askNotifPermission() {
  if (!notifSupported()) { toast(tr('Is phone par notifications support nahi'), true); return Promise.resolve(false); }
  return Promise.resolve(Notification.requestPermission()).then(function (p) {
    if (p === 'granted') { notify('🔔 Notifications ON', 'Upload, pending orders aur packing reminder yahan aayenge', { system: true }); return true; }
    toast(tr('Permission nahi mili — Chrome settings se allow karo'), true); return false;
  });
}
function notifSheet() {
  openSheet(function (sh) {
    sh.appendChild(h('div', { class: 'sheet-ic' }, icon('bell')));
    sh.appendChild(h('h2', null, 'Notifications'));
    if (notifSupported() && Notification.permission !== 'granted') {
      sh.appendChild(h('button', { class: 'btn btn-p btn-sm', onclick: function () { askNotifPermission().then(function () { closeSheet(); }); } }, icon('bell'), 'Phone notifications ON karo'));
    }
    if (!NT.list.length) sh.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big float' }, '🔕'), 'Abhi koi notification nahi'));
    var l = h('div', { class: 'stagger' });
    NT.list.slice(0, 40).forEach(function (n) {
      l.appendChild(h('button', { class: 'nt ' + n.kind + (n.read ? '' : ' unread'), onclick: function () { if (n.go) { closeSheet(); if (n.go.indexOf('doc:') === 0) { setDoc(n.go.slice(4)); go('capture'); } else go(n.go); } } },
        h('div', { class: 'nt-d' }), h('div', { class: 'm' }, h('div', { class: 't' }, n.title), n.body ? h('div', { class: 's' }, n.body) : null, h('small', null, fmtTime(n.at)))));
    });
    sh.appendChild(l);
    if (NT.list.length) sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { NT.list = []; ls.set('pp3_notifs', NT.list); updateBell(); closeSheet(); } }, 'Sab saaf karo'));
    NT.list.forEach(function (n) { n.read = true; }); ls.set('pp3_notifs', NT.list); setTimeout(updateBell, 400);
  });
}
// Reminder while packing: every few minutes, by name, with the SKU count.
var packRemT = null;
function packReminderLoop() {
  clearInterval(packRemT);
  packRemT = setInterval(function () {
    if (!me() || (S.screen !== 'capture' && S.screen !== 'bulk') || !S.ui.doc) return;
    var info = S.orderLive[S.ui.doc] && S.orderLive[S.ui.doc].info;
    var lines = info && info.items ? info.items.length : 0;
    notify(me().name + ', ' + S.ui.doc + ' — ' + curLabel(),
      lines ? tr('Box band karne se pehle ') + lines + tr(' SKU aur qty dobara check karo ✋') : tr('SKU aur qty dobara check karo ✋'),
      { kind: 'pack', tag: 'pack', go: 'doc:' + S.ui.doc, system: true });
  }, 8 * 60 * 1000);
}
// Once per 3 h: "X orders pending" summary.
function pendingReminder() {
  if (!S.ov || !me()) return;
  var last = ls.get('pp3_pendrem', 0);
  if (Date.now() - last < 3 * 3600e3) return;
  ls.set('pp3_pendrem', Date.now());
  var T = S.ov.totals, old = S.ov.aging.yesterday + S.ov.aging.older;
  if (!T.pending) { notify('🎉 ' + me().name + ', sab orders complete!', '', { kind: 'ok' }); return; }
  notify('📦 ' + me().name + ', ' + T.pending + tr(' orders pending'), fmtN(T.pendingQty) + ' pcs · ' + T.pendingSkus + ' SKUs' + (old ? ' · ' + old + tr(' kal se baaki') : ''), { kind: 'warn', go: 'overview', system: true, toast: false });
}

/* ---------- Packing check before every box photo ---------- */
// Shows the order's SKUs (no ticks — just a clear list) with the packer's
// name, and asks them to confirm before the camera opens.
function packCheck(doc, label, then) {
  var info = (S.orderLive[doc] && S.orderLive[doc].info) || S.orderCache[doc];
  var items = info && info.items ? info.items : [];
  var u = me() || {};
  openSheet(function (sh) {
    sh.appendChild(h('div', { class: 'pc-head' }, h('div', { class: 'av-ring' }, avatar(u, 54)),
      h('div', null, h('div', { class: 'pc-hi' }, (S.lang === 'en' ? 'Hey ' : 'Suniye ') + (u.name || '') + ' 👋'),
        h('div', { class: 'pc-t' }, label + ' ' + tr('band karne se pehle check karo')))));
    if (items.length) {
      sh.appendChild(h('div', { class: 'pc-sub' }, doc + (info.party ? ' · ' + info.party : '') + ' · ' + items.length + ' SKU · ' + fmtQty(info.totalQty) + ' pcs'));
      var l = h('div', { class: 'pc-list stagger' });
      l.appendChild(h('div', { class: 'pc-row hd' }, h('span', null, 'SKU'), h('span', null, 'Qty')));
      items.forEach(function (it) {
        l.appendChild(h('div', { class: 'pc-row' }, h('div', null, h('div', { class: 'sku-t' }, it.sku || it.product), it.sku && it.product ? h('small', null, it.product) : null), h('b', null, fmtQty(it.qty))));
      });
      sh.appendChild(l);
    } else sh.appendChild(h('div', { class: 'banner warn' }, icon('alert', 'ico'), h('div', null, 'Is doc ki SKU list nahi mili — box ka maal dhyan se check karo.')));
    sh.appendChild(h('div', { class: 'pc-tips' }, '✔ ' + tr('Sahi SKU') + '   ✔ ' + tr('Sahi qty') + '   ✔ ' + tr('Tape / seal')));
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () { closeSheet(); vib(15); setTimeout(then, 200); } }, icon('check'), 'Haan, sahi pack kiya — Photo lo'));
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Abhi nahi'));
  });
  vib([10, 30, 10]);
}

/* ---------- camera help (no phone-camera fallback: photos must NOT land in the gallery) ---------- */
function camHelp(retry) {
  openSheet(function (sh) {
    sh.appendChild(h('div', { class: 'sheet-ic warn' }, icon('camera')));
    sh.appendChild(h('h2', null, 'Camera permission chahiye'));
    sh.appendChild(h('ol', { class: 'steps' },
      h('li', null, 'Address bar me 🔒 / ⓘ icon dabao'),
      h('li', null, 'Permissions → Camera → Allow'),
      h('li', null, 'Wapas aakar "Dobara try" dabao')));
    sh.appendChild(h('div', { class: 'hint' }, 'Photos sirf app ke andar li jaati hain, isliye phone ki Gallery me save nahi hoti.'));
    if (retry) sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () { closeSheet(); setTimeout(retry, 250); } }, icon('refresh'), 'Dobara try'));
    sh.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: closeSheet }, 'Band karo'));
  });
}
function galleryAllowed() { return isAdmin() || !!S.settings.allowGallery; }
