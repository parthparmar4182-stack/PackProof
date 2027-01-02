/* =====================================================================
 *  ADMIN MENU
 * ===================================================================== */
SCR.admin = {
  build: function (el) { el.appendChild(topbar('Admin Panel', 'Sirf admin ke liye', 'home')); el.appendChild(h('div', { id: 'ad-body' })); },
  show: function () {
    if (!isAdmin()) { go('home'); return; }
    var b = clear($('ad-body'));
    function menu(title, list) {
      b.appendChild(h('div', { class: 'sec' }, title));
      var m = h('div', { class: 'menu' });
      list.forEach(function (x) { m.appendChild(h('button', { onclick: x[4] }, h('div', { class: 'mi', style: { background: x[1] + '22', color: x[1] } }, icon(x[0])), h('div', { class: 'mt' }, h('b', null, x[2]), h('small', null, x[3])), icon('chev', 'chev'))); });
      b.appendChild(m);
    }
    menu('Setup', [
      ['users', '#3D5A80', 'Users', 'Packers add / edit, PIN reset, male/female avatar', function () { go('users'); }],
      ['drive', '#1FA38A', 'Storage (Google Drive)', 'Drive bhar gayi? Naya folder / dusra account jodo', function () { go('storage'); }],
      ['sheet', '#2E7D32', 'Order Sheet & App Settings', 'Sheet, DOC-PI- prefix, Reship folder, gallery rule', function () { go('sheetcfg'); }],
      ['boxes', '#0F766E', 'Products (Master data)', 'SKU, naam, case size, dimension, EAN, photo · Excel import', function () { go('products'); }],
      ['listcheck', '#D97706', 'Training videos (+ optional checklist)', 'Naye logon ke liye 5 tak video · checklist abhi OFF hai', packSettingsSheet]
    ]);
    menu('Inventory', [
      ['listcheck', '#0F766E', 'Inventory audit', 'Shelf ke hisaab se ginti · farak ki report', function () { go('audit'); }]
    ]);
    menu('Dispatch', [
      ['truck', '#7C3AED', 'Dispatch check', 'Packed hai par dispatch nahi hua — floor par check', function () { go('dispatch'); }]
    ]);
    menu('Reports', [
      ['chart', '#1FA38A', 'Overview', 'Total / complete / pending orders, qty, SKUs', function () { go('overview'); }],
      ['chart', '#8E6CCF', 'Manager Dashboard', 'Aaj / 7 din / 30 din, packer leaderboard', function () { go('dash'); }],
      ['search', '#E07A5F', 'Order Lookup & PDF', 'Kisi bhi order ki saari photos + PDF proof', function () { S.lookupDoc = ''; go('lookup'); }],
      ['camera', '#E5484D', 'Photo missing report', 'Kisi bhi tareekh ke beech: pack hua par photo / checklist nahi', function () { go('photomiss'); }],
      ['listcheck', '#C2185B', 'Missing Proof Check', 'Doc list paste karo — bina photo wale lal', function () { go('recon'); }],
      ['sheet', '#00838F', 'Upload Log Sheet', 'Har order ki ek row', function () { openSheetUrl('getLogSheetUrl'); }],
      ['truck', '#6D4C41', 'Manifest Log Sheet', 'Har manifest ki ek row', function () { openSheetUrl('getManifestLogSheetUrl'); }],
      ['refresh', '#C2185B', 'Reship Log Sheet', 'Har reship ki ek row', function () { openSheetUrl('getReshipLogSheetUrl'); }]
    ]);
    menu('Maintenance', [
      ['chart', '#3D5A80', 'Server speed', 'Har kaam kitna time le raha hai (pichhla 1 ghanta)', serverSpeedSheet],
      ['wrench', '#D4A017', 'Galat Doc folder theek karo', '"DOC-PI8138" jaise folders ko "DOC-PI-8138" me merge karo', repairFolders]
    ]);
  }
};
function openSheetUrl(fn) {
  var w = window.open('', '_blank');
  if (w) try { w.document.write('<p style="font-family:sans-serif;padding:20px;color:#666">Sheet khul rahi hai…</p>'); } catch (e) {}
  api(fn).then(function (r) {
    if (r.ok) { if (w) w.location.href = r.url; else openUrl(r.url); }
    else { toast(r.error, true); if (w) try { var pe = w.document.createElement('p'); pe.style.cssText = 'font-family:sans-serif;padding:20px;color:#c00'; pe.textContent = r.error; w.document.body.appendChild(pe); } catch (e) {} }
  });
}
function repairFolders() {
  confirmBox('Doc folders theek karein?', 'Galat naam wale folders (jaise DOC-PI8138, doc-pi-8138) sahi folder me merge honge, aur Upload Log sheet ke Doc numbers bhi theek honge. Koi photo delete nahi hogi.', 'Shuru karo').then(function (y) {
    if (!y) return;
    var tot = { scanned: 0, fixed: 0, rows: 0 };
    (function run() {
      busy('Folders check ho rahe hain… (' + tot.scanned + ' dekhe, ' + tot.fixed + ' theek)');
      gs('adminRepairDocFolders', [S.sess.token], 340000).then(function (r) {
        if (!r || !r.ok) { unbusy(); toast((r && r.error) || 'Error', true); return; }
        tot.scanned += r.scanned; tot.fixed += r.fixed; tot.rows += r.rowsFixed || 0;
        if (r.more) { run(); return; }
        unbusy();
        openSheet(function (sh) {
          sh.appendChild(h('h2', null, '✅ Ho gaya'));
          sh.appendChild(h('div', { class: 'sh-sub' }, tot.scanned + ' folders dekhe · ' + tot.fixed + ' folders theek/merge kiye · ' + tot.rows + ' log rows theek ki.'));
          sh.appendChild(h('button', { class: 'btn btn-p', onclick: closeSheet }, 'OK'));
        });
      }, function (e) { unbusy(); toast(e.message, true); });
    })();
  });
}
