// v5 server tests: catalog, new SKU, courier logo, dispatch role + list.
//   node tests/v5.test.js
const { makeEnv, load } = require('./gasmock');
const assert = require('assert');
const ORDER_ID = '1Pz10Hhzkq4PMxvW58x1XHJGuXyXAJeWqs4mvU5Kg3rY';
const pad = n => String(n).padStart(2, '0');
const now = new Date(), today = pad(now.getDate()) + '-' + pad(now.getMonth() + 1) + '-' + now.getFullYear();
const ago = n => { const d = new Date(now.getTime() - n * 864e5); return d.getDate() + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear(); };
const DATA = [['DATE', 'TIME', 'Name', 'DOC No.', 'Product', 'SKU', 'Qty'],
  [today, '10:47', 'MedKart', 'DOC-PI-7468', 'FW 70g', 'DTDG_FCW_BEST_70G', '50'],
  [today, '10:00', 'Packed Waiting', 'DOC-PI-7100', 'FW 70g', 'DTDG_FCW_BEST_70G', '10'],
  [today, '10:00', 'Packed Waiting', 'DOC-PI-7100', 'FW 30g', 'DTDG_FCW_BEST_30G', '5'],
  [today, '10:00', 'Gone Already', 'DOC-PI-7101', 'FW 70g', 'DTDG_FCW_BEST_70G', '10'],
  [today, '10:00', 'Not Found Party', 'DOC-PI-7102', 'FW 70g', 'DTDG_FCW_BEST_70G', '7'],
  ['01-01-2020', '10:00', 'Very Old', 'DOC-PI-1000', 'FW 70g', 'DTDG_FCW_BEST_70G', '7']];
const PI = [['DATE', 'TIME', 'Name', 'DOC No.', 'PACKING ', 'DISPATCH ', 'DAY DISAPTCH '],
  [today, '10:00', 'Gone Already', 'DOC-PI-7101', 'Done', 'AMAZON', '01/01/2026'],
  [today, '10:00', 'Not Found Party', 'DOC-PI-7102', 'Done', 'Not Found', 'Not Found']];
const PACKING = [['DATE', 'DOC NO'], [ago(2), 'DOC-PI-7100'], [ago(1), 'DOC-PI-7101'], ['1-01-2020', 'DOC-PI-1000']];
const env = makeEnv({ books: { [ORDER_ID]: { name: 'TEST 4', sheets: [{ name: 'DATA ', rows: DATA }, { name: 'PI', rows: PI }, { name: 'PACKING ', rows: PACKING }] } } });
env.DriveApp._Folder('PackProof', 'root', '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H');
load(env, __dirname + '/../apps-script/Code.gs');
const G = env;
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); } }
const admin = G.setupFirstAdmin('Rahul', 'm', '1234').token;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
function mk(name, role) {
  const r = G.adminSaveUser(admin, { name, gender: 'm', role, pin: '4321' });
  assert.ok(r.ok, r.error);
  const l = G.login(r.user ? r.user.id : G.adminListUsers(admin).users.find(u => u.name === name).id, '4321');
  assert.ok(l.ok, l.error); return l.token;
}
let packer, disp;
t('dispatch role can be created; packer too', () => {
  packer = mk('Sonu', 'packer'); disp = mk('Dev', 'dispatch');
  assert.strictEqual(G.whoami(disp).user.role, 'dispatch');
});
t('settings carry training link + default checklist + catalog version', () => {
  const s = G.whoami(packer).settings;
  assert.ok(/drive\.google\.com\/file\/d\/1y7Rkf2t/.test(s.trainingUrl));
  assert.strictEqual(s.checklist.length, 0); assert.strictEqual(s.catVer, '0');
});
t('admin edits checklist + training link (validated)', () => {
  assert.ok(!G.adminSaveSettings(admin, { trainingUrl: 'javascript:alert(1)' }).ok);
  assert.ok(G.adminSaveSettings(admin, { checklist: ['  Tape  ', '', 'Slip andar'], trainingUrl: 'https://drive.google.com/x/view' }).ok);
  const s = G.whoami(packer).settings;
  assert.deepStrictEqual(JSON.stringify(s.checklist), '["Tape","Slip andar"]');
});
t('packer cannot save products', () => { assert.strictEqual(G.adminSaveProducts(packer, { upsert: [{ sku: 'X_1', name: 'a' }] }).code, 'AUTH'); });
let ver1;
t('admin saves products (multi case + boxes), version bumps', () => {
  const r = G.adminSaveProducts(admin, { upsert: [{ sku: 'dt_sun_mtv_50gm', name: 'Sunscreen 50', cases: '48, 72', ean: '8901234567890',
    boxes: [{ l: 52, b: 47, h: 13, kg: 8.45, case: 72 }, { l: 46, b: 26, h: 22, kg: 7.9, case: 48 }] }] });
  assert.ok(r.ok, r.error);
  const p = r.products.DT_SUN_MTV_50GM;
  assert.strictEqual(JSON.stringify(p.cases), '[48,72]'); assert.strictEqual(p.boxes.length, 2); assert.strictEqual(p.boxes[0].case, 72);
  ver1 = r.ver; assert.strictEqual(G.whoami(packer).settings.catVer, ver1);
});
t('bad SKU / bad image refused', () => {
  assert.ok(!G.adminSaveProducts(admin, { upsert: [{ sku: '<b>' }] }).ok);
  assert.ok(!G.adminSaveProducts(admin, { upsert: [{ sku: 'OK_SKU', img: 'data:text/html;base64,AAAA' }] }).ok);
});
t('getCatalog: same version = tiny reply; else full', () => {
  assert.ok(G.getCatalog(packer, ver1).same);
  const r = G.getCatalog(packer, '0'); assert.ok(r.products.DT_SUN_MTV_50GM);
});
t('catalog survives cache loss (read from Drive file)', () => {
  Object.keys(G._cache).forEach(k => delete G._cache[k]);
  assert.ok(G.getCatalog(packer, '').products.DT_SUN_MTV_50GM.ean === '8901234567890');
});
t('packer adds a new SKU with photo + EAN (marked new)', () => {
  const r = G.addNewSku(packer, { sku: 'dt sun vitc 30g', ean: '8900000000017', img: PNG });
  assert.ok(r.ok, r.error); assert.strictEqual(r.sku, 'DT_SUN_VITC_30G');
  const c = G.getCatalog(packer, '').products[r.sku]; assert.ok(c.isNew && c.by === 'Sonu' && c.img === PNG);
});
t('packer cannot overwrite admin data, only fill blanks', () => {
  const r = G.addNewSku(packer, { sku: 'DT_SUN_MTV_50GM', ean: '8911111111111', img: PNG });
  assert.ok(r.ok);
  const p = G.getCatalog(packer, '').products.DT_SUN_MTV_50GM;
  assert.strictEqual(p.ean, '8901234567890'); assert.strictEqual(p.img, PNG); assert.ok(!p.isNew);
});
t('new SKU needs photo or EAN', () => { assert.ok(!G.addNewSku(packer, { sku: 'ABC_1' }).ok); });
t('admin remove marks deleted', () => {
  const r = G.adminSaveProducts(admin, { remove: ['DT_SUN_VITC_30G'] }); assert.ok(r.ok);
  assert.ok(r.products.DT_SUN_VITC_30G.del);
});
t('add courier with logo; packer cannot replace an existing logo', () => {
  assert.ok(G.addCourier(packer, 'TRV', PNG).ok);
  assert.strictEqual(G.getCatalog(packer, '').logos.TRV, PNG);
  const other = PNG.replace('ggg', 'ggh');
  assert.ok(G.addCourier(packer, 'trv', other).ok);
  assert.strictEqual(G.getCatalog(packer, '').logos.TRV, PNG);
  assert.ok(G.setCourierLogo(admin, 'TRV', '').ok); assert.ok(!G.getCatalog(packer, '').logos.TRV);
  assert.strictEqual(G.setCourierLogo(packer, 'TRV', PNG).code, 'AUTH');
  assert.ok(!G.addCourier(packer, 'Porter', 'data:image/svg+xml;base64,AAAA').ok);
});
t('pending dispatch list: packed + not dispatched, recent only', () => {
  const r = G.getDispatchList(disp);
  assert.ok(r.ok, r.error);
  assert.deepStrictEqual(Object.keys(r.wait).sort(), ['DOC-PI-7100', 'DOC-PI-7102']);
  const w = r.wait['DOC-PI-7100'];
  assert.strictEqual(w.p, 'Packed Waiting'); assert.strictEqual(w.q, 15); assert.strictEqual(w.n, 2); assert.strictEqual(w.a, 2);
  assert.strictEqual(r.wait['DOC-PI-7102'].nf, 1);
});
t('photo missing: packed DOC with no photo shows for everyone, logged DOC does not', () => {
  G._cache && Object.keys(G._cache).filter(k => k.startsWith('pidx')).forEach(k => delete G._cache[k]);
  const r = G.getNoPhotoList(packer); assert.ok(r.ok, r.error);
  assert.ok(r.nophoto['DOC-PI-7100'], 'packed 2 days ago, no photo');
  assert.strictEqual(r.nophoto['DOC-PI-7100'].a, 2);
  assert.ok(!r.nophoto['DOC-PI-1000'], 'too old');
  const ix = G.getPackIndex(packer); assert.ok(ix.nophoto['DOC-PI-7100']);
});
t('checklist required: DOC with box photos but no checklist stays in the list until checklist comes', () => {
  const clear = () => Object.keys(G._cache).filter(k => /^(pidx|cnt|logged)/.test(k)).forEach(k => delete G._cache[k]);
  const b64 = PNG.split(',')[1];
  const box = G.uploadPhoto(packer, { b64, mime: 'image/png', doc: '7100', type: 'box', filename: 'BOX-1', jobId: 'ck1' });
  assert.ok(box.ok, box.error);
  clear();
  let lg = G.logDoc(packer, '7100', ''); assert.ok(lg.ok, lg.error);
  assert.strictEqual(lg.count, 1); assert.strictEqual(lg.checklist, false, 'no checklist yet');
  clear();
  let r = G.getNoPhotoList(packer); assert.ok(r.nophoto['DOC-PI-7100'], 'still not complete');
  assert.strictEqual(r.nophoto['DOC-PI-7100'].ck, 1, 'reason: checklist missing');
  const ck = G.uploadPhoto(packer, { b64, mime: 'image/png', doc: '7100', type: 'checklist', filename: 'CHECKLIST', jobId: 'ck2' });
  assert.ok(ck.ok, ck.error);
  clear();
  lg = G.logDoc(packer, '7100', ''); assert.strictEqual(lg.count, 2); assert.strictEqual(lg.checklist, true);
  clear();
  r = G.getNoPhotoList(packer); assert.ok(!r.nophoto['DOC-PI-7100'], 'complete now');
  const sh = G.getLogSheet_().getSheetByName('Uploads');
  const rows = sh.getDataRange().getValues();
  assert.strictEqual(rows[0][7], 'Checklist');
  const mine = rows.filter(x => x[2] === 'DOC-PI-7100'); assert.strictEqual(mine[mine.length - 1][7], 'Yes', 'same row updated to Yes');
});
t('packer sees dispatch status (read-only): baaki + ho gaya with courier', () => {
  const r = G.getDispatchList(packer);
  assert.ok(r.ok, r.error); assert.strictEqual(r.canCheck, false);
  assert.ok(r.wait['DOC-PI-7100']);
  assert.strictEqual(JSON.stringify(r.sent['DOC-PI-7101']), '["AMAZON","01/01/2026"]');
  assert.ok(!r.sent['DOC-PI-7102'], 'Not Found is not dispatched');
  assert.strictEqual(G.getDispatchList(disp).canCheck, true);
});
t('packer cannot mark dispatch check', () => { assert.strictEqual(G.dispatchCheck(packer, '7100', true, '').code, 'AUTH'); });
t('dispatch check logged + remembered for the day', () => {
  const r = G.dispatchCheck(disp, '7100', false, 'floor pe nahi mila');
  assert.ok(r.ok, r.error); assert.strictEqual(r.check.f, 0);
  assert.strictEqual(G.getDispatchList(disp).checks['DOC-PI-7100'].by, 'Dev');
  const lb = Object.values(G.SpreadsheetApp._books).find(b => b.name === 'PackProof Upload Log');
  const sh = lb.sheets.find(s => s.getName() === 'Dispatch Check');
  assert.strictEqual(sh._rows[1][3], 'DOC-PI-7100'); assert.strictEqual(sh._rows[1][6], 'Nahi mila'); assert.strictEqual(sh._rows[1][4], 'Packed Waiting');
});
t('just packed DOC shows up in dispatch list at once', () => {
  const r = G.submitPack(packer, { jobId: 'z1', doc: '7468', boxes: 1, photos: 1, mode: 'swipe', checklist: ['Tape'], secs: 95, lines: [{ sku: 'DTDG_FCW_BEST_70G', qty: 50 }] });
  assert.ok(r.ok, r.error);
  assert.ok(G.getDispatchList(disp).wait['DOC-PI-7468']);
  const lb = Object.values(G.SpreadsheetApp._books).find(b => b.name === 'PackProof Upload Log');
  const row = lb.sheets.find(s => s.getName() === 'Pack Log')._rows[1];
  assert.strictEqual(row[10], 'Swipe'); assert.strictEqual(row[11], '✓ Tape'); assert.strictEqual(row[12], 1.6);
});
t('pack log has box photo + full box columns', () => {
  const r = G.submitPack(packer, { jobId: 'z2', doc: '7468', boxes: 3, photos: 1, fullBoxes: 2, lines: [{ sku: 'DTDG_FCW_BEST_70G', qty: 50 }] });
  assert.ok(r.ok, r.error);
  const lb = Object.values(G.SpreadsheetApp._books).find(b => b.name === 'PackProof Upload Log');
  const rows = lb.sheets.find(s => s.getName() === 'Pack Log')._rows;
  assert.strictEqual(rows[0][13], 'Box Photos'); const last = rows[rows.length - 1];
  assert.strictEqual(last[13], 1); assert.strictEqual(last[14], 2);
});
t('connect another sheet: tabs saved, bad tab refused, index rebuilt from the new sheet', () => {
  const NEW = 'NEWSHEET00000000000000000000000000000000000';
  G.SpreadsheetApp._books[NEW] = (function () { const b = G.SpreadsheetApp.create('Other Orders'); return G.SpreadsheetApp._books[b.getId()]; })();
  const book2 = Object.values(G.SpreadsheetApp._books).find(b => b.name === 'Other Orders');
  const sh = book2.api.insertSheet('ORDERS');
  sh.getRange(1, 1, 3, 7).setValues([['DATE', 'TIME', 'Name', 'DOC No.', 'Product', 'SKU', 'Qty'],
    [today, '09:00', 'Second Sheet Party', 'DOC-PI-5001', 'X', 'DT_SUN_MTV_50GM', 60], [today, '09:00', 'Second Sheet Party', 'DOC-PI-5001', 'Y', 'DTDG_FCW_BEST_30G', 24]]);
  const link = 'https://docs.google.com/spreadsheets/d/' + book2.id + '/edit';
  assert.ok(!G.adminSaveSettings(admin, { orderSheet: link, dataTab: 'NOPE' }).ok);
  const r = G.adminSaveSettings(admin, { orderSheet: link, dataTab: 'orders', piTab: '', packingTab: '' });
  assert.ok(r.ok, r.error);
  const idx = G.getPackIndex(packer);
  assert.deepStrictEqual(Object.keys(idx.docs), ['DOC-PI-5001']);
  assert.strictEqual(idx.docs['DOC-PI-5001'].p, 'Second Sheet Party');
  const tst = G.adminTestOrderSheet(admin, '');
  assert.ok(tst.ok, tst.error); assert.strictEqual(tst.pack.data, 'ORDERS'); assert.strictEqual(tst.pack.pendingDocs, 1);
});
t('40+ users: list is split over several properties and still logs in', () => {
  for (let i = 0; i < 42; i++) { const r = G.adminSaveUser(admin, { name: 'Packer ' + i, gender: 'm', role: 'packer', pin: '1111' }); assert.ok(r.ok, r.error); }
  assert.ok(+G._props.PP_USERS_N >= 2, 'sharded');
  Object.keys(G._props).filter(k => /^PP_USERS_\d+$/.test(k)).forEach(k => assert.ok(G._props[k].length <= 8000));
  const list = G.adminListUsers(admin).users; assert.ok(list.length >= 44);
  const u = list.find(x => x.name === 'Packer 41'); const l = G.login(u.id, '1111'); assert.ok(l.ok, l.error);
  assert.ok(G.whoami(l.token).ok);
  assert.ok(G.whoami(packer).ok, 'old tokens still valid');
});
t('admin removes a packer: their phone is logged out at once', () => {
  const list = G.adminListUsers(admin).users; const u = list.find(x => x.name === 'Packer 41');
  const tok41 = G.login(u.id, '1111').token;
  const r = G.adminDeleteUser(admin, u.id); assert.ok(r.ok, r.error);
  assert.strictEqual(G.whoami(tok41).code, 'AUTH');
  assert.ok(!G.adminListUsers(admin).users.some(x => x.name === 'Packer 41'));
});
t('minute trigger does nothing when no phone asked recently', () => {
  delete G._cache['pidx:hit']; const before = G._cache['pidx:n'];
  G._cache['pidx:n'] = 'X'; G.warmPackIndex(); assert.strictEqual(G._cache['pidx:n'], 'X');
  G._cache['pidx:n'] = before;
});
t('trigger rebuilds at most once per 3 minutes while phones are active', () => {
  G._cache['pidx:hit'] = String(Date.now()); delete G._cache['pidx:warm'];
  G.warmPackIndex(); assert.ok(G._cache['pidx:warm'], 'first run rebuilds and sets the throttle');
  const before = G._cache['pidx:n']; G._cache['pidx:n'] = 'X';
  G.warmPackIndex(); assert.strictEqual(G._cache['pidx:n'], 'X', 'second run inside 3 min skips');
  G._cache['pidx:n'] = before;
});
t('messages: packer -> admin, admin reply, other packer cannot see', () => {
  const other = mk('Golu', 'packer');
  const s1 = G.sendMessage(packer, 'DOC 7100 ka box chhota hai', null, '7100'); assert.ok(s1.ok, s1.error);
  assert.strictEqual(s1.msg.d, 'DOC-PI-7100');
  assert.ok(!G.sendMessage(packer, '   ').ok, 'empty refused');
  const am = G.getMessages(admin, 0); assert.ok(am.msgs.some(m => m.x === 'DOC 7100 ka box chhota hai'));
  const tid = s1.msg.t;
  const rep = G.sendMessage(admin, 'Theek hai, bada box lo', tid); assert.ok(rep.ok, rep.error); assert.strictEqual(rep.msg.t, tid);
  assert.ok(!G.sendMessage(admin, 'x', 'nope').ok, 'unknown thread');
  const pm = G.getMessages(packer, 0); assert.strictEqual(pm.msgs.length, 2);
  assert.ok(rep.msg.u && s1.msg.u && rep.msg.u !== s1.msg.u, 'sender id on each message');
  const pp = G.getMsgPeople(packer); assert.ok(pp.ok, pp.error);
  assert.ok(pp.people.some(x => x.id === rep.msg.u && x.role === 'admin' && x.name === 'Rahul'), 'packer sees admin name');
  assert.ok(pp.people.some(x => x.id === s1.msg.u), 'and self');
  assert.ok(!pp.people.some(x => x.name === 'Golu'), 'not other packers');
  assert.ok(pp.people.every(x => !('pin' in x) && !('pinHash' in x) && !('token' in x)), 'no secrets');
  assert.ok(G.getMsgPeople(admin).people.some(x => x.name === 'Golu'), 'admin sees everyone');
  assert.strictEqual(G.getMessages(other, 0).msgs.length, 0);
  assert.strictEqual(G.getMessages(packer, rep.msg.ts).msgs.length, 0, 'since filter');
  // Not saved anywhere: no 'Messages' tab in any sheet, and messages older than 6 h are gone.
  Object.values(G.SpreadsheetApp._books).forEach(b => assert.ok(!b.sheets.some(sh => sh.getName() === 'Messages'), 'no Messages tab'));
  const raw = JSON.parse(G.chunkGet_('msgs')); raw.forEach(m => { m.ts -= 7 * 3600 * 1000; }); G.chunkPut_('msgs', JSON.stringify(raw), 21600);
  assert.strictEqual(G.getMessages(packer, 0).msgs.length, 0, 'older than 6 h dropped');
  assert.strictEqual(G.sendMessage(packer, 'x'.repeat(900)).msg.x.length, 500);
});
t('order sheet read is bounded to the last rows (fast after years of data)', () => {
  const rows = [['h']]; for (let i = 1; i <= 50; i++) rows.push([i]);
  const sh = { getLastRow: () => rows.length, getRange: (r, c, nr, nc) => ({ getValues: () => rows.slice(r - 1, r - 1 + nr) }) };
  const v = G.tailRows_(sh, 1, 10); assert.strictEqual(v.length, 10); assert.strictEqual(v[0][0], 41); assert.strictEqual(v[9][0], 50);
  assert.strictEqual(G.tailRows_(sh, 1, 1000).length, 50);
});
t('log book rotates before Google Sheets 10M cell limit; old one kept', () => {
  const before = G.PropertiesService.getScriptProperties().getProperty('PP_LOG_SHEET_ID');
  const keep = G.LOG_MAX_ROWS_; G.LOG_MAX_ROWS_ = 1;
  Object.keys(G._cache).filter(k => k.startsWith('logchk:')).forEach(k => delete G._cache[k]);
  const ss = G.getLogSheet_();
  G.LOG_MAX_ROWS_ = keep;
  const after = G.PropertiesService.getScriptProperties().getProperty('PP_LOG_SHEET_ID');
  assert.notStrictEqual(after, before); assert.strictEqual(ss.getId(), after);
  const old = JSON.parse(G.PropertiesService.getScriptProperties().getProperty('PP_LOG_OLD'));
  assert.strictEqual(old[old.length - 1].id, before);
  assert.ok(G.prevLogBook_(), 'previous book still read for 10 days');
  assert.strictEqual(G.getLogSheet_().getId(), after, 'checked once a day only');
});
t('photos upload even when the order sheet is NOT connected / not shared', () => {
  const P = G.PropertiesService.getScriptProperties();
  const keep = P.getProperty('PP_SETTINGS');
  const st = JSON.parse(keep || '{}'); st.orderSheetId = 'NOT_SHARED_SHEET_ID_123'; P.setProperty('PP_SETTINGS', JSON.stringify(st));
  Object.keys(G._cache).filter(k => k.startsWith('pidx')).forEach(k => delete G._cache[k]);
  try {
    const b64 = PNG.split(',')[1];
    const up = G.uploadPhoto(packer, { b64, mime: 'image/png', doc: '8123', type: 'doc', filename: 'DOC-1', jobId: 'nosheet1' });
    assert.ok(up.ok, up.error); assert.strictEqual(up.doc, 'DOC-PI-8123');
    const box = G.uploadPhoto(packer, { b64, mime: 'image/png', doc: '8123', type: 'box', filename: 'BOX-1', jobId: 'nosheet2' });
    assert.ok(box.ok, box.error);
    const lg = G.logDoc(packer, '8123', ''); assert.ok(lg.ok, lg.error); assert.strictEqual(lg.count, 2);
    const ix = G.getPackIndex(packer); assert.ok(!ix.ok, 'pack list says sheet problem'); // but uploads above still worked
    assert.ok(G.getMessages(packer, 0).ok, 'messages work without sheet');
  } finally { P.setProperty('PP_SETTINGS', keep); Object.keys(G._cache).filter(k => k.startsWith('pidx')).forEach(k => delete G._cache[k]); }
});
t('15 s sync: cache answer, sheet re-read only when edited, Sync button reads now', () => {
  const keep = G.sheetModAt_;
  try {
    const clear = () => Object.keys(G._cache).filter(k => k.startsWith('pidx')).forEach(k => delete G._cache[k]);
    clear();
    const a = G.getPackIndex(packer, ''); assert.ok(a.ok, a.error);
    const b = G.getPackIndex(packer, a.ver); assert.strictEqual(b.same, true, 'nothing changed: tiny reply');
    // 20 s old copy, sheet not edited since long before: no sheet read
    let idx = G.packIndexGet_(); const ts0 = idx.ts - 20000; idx.ts = ts0; G.packIndexPut_(idx);
    G.sheetModAt_ = () => ts0 - 300000;
    G.getPackIndex(packer, a.ver); assert.strictEqual(G.packIndexGet_().ts, ts0, 'not rebuilt');
    // sheet edited just now: rebuilt on the next sync
    G.sheetModAt_ = () => Date.now();
    const c = G.getPackIndex(packer, a.ver); assert.ok(c.ok); assert.ok(G.packIndexGet_().ts > ts0, 'rebuilt after edit');
    assert.strictEqual(c.same, true, 'same content -> same ver (no big download)');
    // Sync button: rebuild now even if fresh, once per 10 s
    G.sheetModAt_ = () => 1;
    const t1 = G.packIndexGet_().ts; idx = G.packIndexGet_(); idx.ts = t1 - 1; G.packIndexPut_(idx);
    G.getPackIndex(packer, a.ver, true); const t2 = G.packIndexGet_().ts; assert.ok(t2 >= t1, 'fresh rebuild');
    idx = G.packIndexGet_(); idx.ts = t2 - 1; G.packIndexPut_(idx);
    G.getPackIndex(packer, a.ver, true); assert.strictEqual(G.packIndexGet_().ts, t2 - 1, 'second press within 10 s uses cache');
    // older than 10 min: always rebuilt
    idx = G.packIndexGet_(); idx.ts = Date.now() - 700000; G.packIndexPut_(idx);
    G.getPackIndex(packer, a.ver); assert.ok(Date.now() - G.packIndexGet_().ts < 5000, 'max age');
  } finally { G.sheetModAt_ = keep; }
});
t('training videos: up to 5 with names, old phones still get the first link', () => {
  assert.strictEqual(JSON.stringify(G.publicSettings_().trainings.map(v => v.u)), JSON.stringify([G.publicSettings_().trainingUrl]), 'old single link shows as a list of 1');
  const r = G.adminSaveSettings(admin, { trainings: [{ t: ' Box  pack ', u: 'https://drive.google.com/file/d/AAA/view' }, { t: '', u: 'https://drive.google.com/file/d/BBB/view' }, { t: 'empty', u: '' }] });
  assert.ok(r.ok, r.error);
  const ps = G.publicSettings_();
  assert.strictEqual(ps.trainings.length, 2, 'empty row dropped');
  assert.strictEqual(ps.trainings[0].t, 'Box pack'); assert.strictEqual(ps.trainings[1].t, 'Training video 2');
  assert.strictEqual(ps.trainingUrl, 'https://drive.google.com/file/d/AAA/view', 'first link for old phones');
  assert.ok(!G.adminSaveSettings(admin, { trainings: [{ t: 'x', u: 'javascript:alert(1)' }] }).ok, 'bad link refused');
  assert.ok(!G.adminSaveSettings(packer, { trainings: [] }).ok, 'packer cannot change');
  const six = Array.from({ length: 7 }, (_, i) => ({ t: 'V' + i, u: 'https://drive.google.com/file/d/' + i + 'xxxxxx/view' }));
  assert.ok(G.adminSaveSettings(admin, { trainings: six }).ok); assert.strictEqual(G.publicSettings_().trainings.length, 5, 'max 5');
  assert.ok(G.adminSaveSettings(admin, { trainingUrl: 'https://drive.google.com/file/d/OLDPHONE/view' }).ok, 'old phone saves one link');
  assert.strictEqual(G.publicSettings_().trainings[0].u, 'https://drive.google.com/file/d/OLDPHONE/view'); assert.strictEqual(G.publicSettings_().trainings.length, 5, 'rest kept');
  assert.ok(G.adminSaveSettings(admin, { trainings: [] }).ok); assert.strictEqual(G.publicSettings_().trainings.length, 0); assert.strictEqual(G.publicSettings_().trainingUrl, '');
});
t('router exposes v5 functions', () => {
  ['getCatalog', 'adminSaveProducts', 'addNewSku', 'setCourierLogo', 'getDispatchList', 'dispatchCheck', 'sendMessage', 'getMessages', 'getNoPhotoList', 'getMsgPeople'].forEach(fn => {
    const out = JSON.parse(G.doPost({ postData: { contents: JSON.stringify({ fn, args: [] }) } }).getContent());
    assert.ok(!/Unknown function/.test(out.error || ''), fn);
  });
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
