// v6 server tests: speed (users cache, small sync reply, messages in sync, upload log row),
// manifest folder, photo missing report, inventory audit.
//   node tests/v6.test.js
const { makeEnv, load } = require('./gasmock');
const assert = require('assert');
const ORDER_ID = '1Pz10Hhzkq4PMxvW58x1XHJGuXyXAJeWqs4mvU5Kg3rY', INV_ID = '1GVsrWS5Dy9Rrto14sUxX6AGMd0kmJieL43RsbHegALk';
const MF_ID = '1lEARdb4zZYYvfSrBcezB_MZlXBb7WWWz';
const pad = n => String(n).padStart(2, '0');
const D = d => pad(d.getDate()) + '-' + pad(d.getMonth() + 1) + '-' + d.getFullYear();
const now = new Date(), today = D(now), ago = n => D(new Date(now.getTime() - n * 864e5));
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const DATA = [['DATE', 'TIME', 'Name', 'DOC No.', 'Product', 'SKU', 'Qty'],
  [ago(3), '09:00', 'Old Party', 'DOC-PI-5001', 'FW 30g', 'FW_30', '10'],       // packed 2 days ago (PACKING), no photo
  [ago(3), '09:00', 'Old Party', 'DOC-PI-5002', 'FW 30g', 'FW_30', '4'],        // packed, has photo
  [ago(2), '09:00', 'Pend Party', 'DOC-PI-6001', 'FW 30g', 'FW_30', '6'],       // pending, made before sheet update
  [ago(2), '09:00', 'Pend Party', 'DOC-PI-6001', 'SS 50', 'SS_50', '2'],
  [today, '23:59', 'New Party', 'DOC-PI-6002', 'FW 30g', 'FW_30', '3'],         // pending, made after sheet update
  [ago(3), '09:00', 'Ck Party', 'DOC-PI-5003', 'SS 50', 'SS_50', '1']];         // packed, photos but no checklist
const PI = [['DATE', 'TIME', 'Name', 'DOC No.', 'PACKING ', 'DISPATCH ', 'DAY DISAPTCH ', 'Uploads'],
  [ago(3), '09:00', 'Old Party', 'DOC-PI-5001', 'Done', 'DTDC', ago(1), 'No'],
  [ago(3), '09:00', 'Old Party', 'DOC-PI-5002', 'Done', 'DTDC', ago(1), 'No'],
  [ago(3), '09:00', 'Ck Party', 'DOC-PI-5003', 'Done', '', '', 'No']];
const PACKING = [['DATE', 'DOC NO'], [ago(2), 'DOC-PI-5001'], [ago(2), 'DOC-PI-5002'], [ago(2), 'DOC-PI-5003']];
const FG = [['Sku Code', 'Item Name', 'Shelf', 'Batch', 'Type', 'Available (ATP)', 'Batch Expiry', 'Vendor Batch Number'],
  ['FW_30', 'Face wash 30g', 'OD_01', 'B1', 'GOOD_INVENTORY', '50', '31-07-2028', 'V1'],
  ['FW_30', 'Face wash 30g', 'OD_02', 'B2', 'GOOD_INVENTORY', '20', '31-01-2028', 'V2'],   // earlier expiry
  ['SS_50', 'Sunscreen 50', 'OD_01', 'B3', 'GOOD_INVENTORY', '1,000', '31-12-2029', 'V3'],
  ['FW_30', 'Face wash 30g', 'OD_09', 'B9', 'BAD_INVENTORY', '7', '', ''],                  // skipped
  ['XX_1', 'Bad qty', 'OD_03', 'B4', 'GOOD_INVENTORY', 'abc', '', '']];
const MM = [['Sku Code', 'Item Name', 'Shelf', 'Batch', 'Type', 'Available (ATP)', 'Batch Expiry', 'Vendor Batch Number', 'Image', 'Pendency on all channels'],
  ['DT_BAG', 'Bag', 'MM_01', 'M1', 'GOOD_INVENTORY', '16', '', '', '', '4'],
  ['DT_BAG', 'Bag', 'MM_02', 'M2', 'GOOD_INVENTORY', '5', '', '', '', '4']];
let invMod = new Date(now.getTime() - 3600e3);
const env = makeEnv({ mod: { [INV_ID]: () => invMod }, books: {
  [ORDER_ID]: { name: 'ORDERS', sheets: [{ name: 'DATA ', rows: DATA }, { name: 'PI', rows: PI }, { name: 'PACKING ', rows: PACKING }] },
  [INV_ID]: { name: 'INV', sheets: [{ name: 'FG', rows: FG }, { name: 'MM', rows: MM }] } } });
env.DriveApp._Folder('PackProof', 'root', '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H');
load(env, __dirname + '/../apps-script/Code.gs');
const G = env;
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n    ')); } }
const admin = G.setupFirstAdmin('Rahul', 'm', '1234').token;
function mk(name, role) {
  const r = G.adminSaveUser(admin, { name, gender: 'm', role, pin: '4321' }); assert.ok(r.ok, r.error);
  const id = G.adminListUsers(admin).users.find(u => u.name === name).id, l = G.login(id, '4321'); assert.ok(l.ok, l.error); return l.token;
}
let packer, auditor, auditor2;
function post(fn, args) { return JSON.parse(G.doPost({ postData: { contents: JSON.stringify({ fn, args }) } })._t); }

/* ---------- speed ---------- */
t('users are cached; disabling a user still blocks at once', () => {
  packer = mk('Sonu', 'packer');
  assert.ok(G.whoami(packer).ok);
  assert.ok(G._cache['users:n'], 'users cached');
  const id = G.adminListUsers(admin).users.find(u => u.name === 'Sonu').id;
  assert.ok(G.adminSaveUser(admin, { id, name: 'Sonu', gender: 'm', role: 'packer', active: false }).ok);
  assert.strictEqual(G.whoami(packer).code, 'AUTH');
  assert.ok(G.adminSaveUser(admin, { id, name: 'Sonu', gender: 'm', role: 'packer', active: true, pin: '4321' }).ok);
  packer = G.login(id, '4321').token; assert.ok(G.whoami(packer).ok);
});
t('auditor role can be created', () => {
  auditor = mk('Aman', 'auditor'); auditor2 = mk('Ravi', 'auditor');
  assert.strictEqual(G.whoami(auditor).user.role, 'auditor');
});
t('sync: same list = reply from the small head only (big list not read)', () => {
  const r1 = G.getPackIndex(packer, '', false); assert.ok(r1.ok && r1.docs['DOC-PI-6001'], JSON.stringify(r1).slice(0, 200));
  assert.ok(G._cache['pidx:meta']);
  // Break the big copy: a "same" answer must not need it.
  const saved = G._cache['pidx:0']; G._cache['pidx:0'] = '{broken';
  const r2 = G.getPackIndex(packer, r1.ver, false); assert.ok(r2.ok && r2.same, JSON.stringify(r2).slice(0, 200));
  G._cache['pidx:0'] = saved;
});
t('sync carries new chat messages (one request instead of two)', () => {
  const uid = G.adminListUsers(admin).users.find(u => u.name === 'Sonu').id;
  assert.ok(G.sendMessage(admin, 'Hello Sonu', uid).ok);
  const r = G.getPackIndex(packer, G.packMetaGet_().ver, false, 0);
  assert.ok(r.same && r.msgs.length === 1 && r.msgs[0].x === 'Hello Sonu');
  const r2 = G.getPackIndex(packer, G.packMetaGet_().ver, false); assert.strictEqual(r2.msgs, undefined);
});
t('upload log: same DOC updates its row, new DOC appends (row remembered)', () => {
  G.uploadPhoto(packer, { jobId: 'j1', kind: 'doc', doc: 'DOC-PI-5002', filename: 'BOX-1', type: 'box', b64: 'AAAA', mime: 'image/jpeg' });
  G.uploadPhoto(packer, { jobId: 'j2', kind: 'doc', doc: 'DOC-PI-5002', filename: 'CHECKLIST', type: 'checklist', b64: 'AAAA', mime: 'image/jpeg' });
  assert.ok(G.logDoc(packer, 'DOC-PI-5002', 'Old Party').ok);
  assert.ok(G.logDoc(packer, 'DOC-PI-5002', 'Old Party').ok);
  G.uploadPhoto(packer, { jobId: 'j3', kind: 'doc', doc: 'DOC-PI-5003', filename: 'BOX-1', type: 'box', b64: 'AAAA', mime: 'image/jpeg' });
  assert.ok(G.logDoc(packer, 'DOC-PI-5003', 'Ck Party').ok);
  const sh = G.getLogSheet_().getSheetByName('Uploads'), rows = sh._rows.slice(1);
  assert.strictEqual(rows.length, 2); assert.strictEqual(rows[0][2], 'DOC-PI-5002'); assert.strictEqual(rows[0][7], 'Yes'); assert.strictEqual(rows[1][7], 'No');
  assert.strictEqual(G._cache['lrow:DOC-PI-5002'], '2');
});
t('speed meter counts calls per function (admin only)', () => {
  post('whoami', [packer]); post('whoami', [packer]);
  const r = post('getServerSpeed', [admin]); assert.ok(r.ok);
  const w = r.rows.find(x => x.fn === 'whoami'); assert.ok(w && w.n === 2);
  assert.strictEqual(post('getServerSpeed', [packer]).code, 'AUTH');
});

/* ---------- manifest folder ---------- */
t('manifest goes to the manifest folder (date / courier)', () => {
  G.DriveApp._Folder('Manifests', 'root', MF_ID);
  const r = G.uploadPhoto(packer, { jobId: 'm1', kind: 'manifest', courier: 'DTDC', filename: 'Manifest-1', b64: 'AAAA', mime: 'image/jpeg' });
  assert.ok(r.ok, r.error); assert.strictEqual(r.targetId, 'manifest');
  const f = Object.values(G._drive.files).find(x => x.name === 'Manifest-1'), courier = G._drive.folders[f.parent], date = G._drive.folders[courier.parent];
  assert.strictEqual(courier.name, 'DTDC'); assert.strictEqual(date.parent, MF_ID);
});
t('manifest folder gone: saved in the old place + one admin alert', () => {
  G._drive.folders[MF_ID].trashed = true; delete G._drive.folders[MF_ID];
  Object.keys(G._cache).filter(k => k.startsWith('fp:manifest')).forEach(k => delete G._cache[k]);
  const r = G.uploadPhoto(packer, { jobId: 'm2', kind: 'manifest', courier: 'DTDC', filename: 'Manifest-2', b64: 'AAAA', mime: 'image/jpeg' });
  assert.ok(r.ok, r.error); assert.notStrictEqual(r.targetId, 'manifest');
  G.uploadPhoto(packer, { jobId: 'm3', kind: 'manifest', courier: 'DTDC', filename: 'Manifest-3', b64: 'AAAA', mime: 'image/jpeg' });
  const ev = G.adminGetSettings(admin).events.filter(e => /Manifest folder/.test(e.msg)); assert.strictEqual(ev.length, 1);
});
t('admin can change / clear the manifest folder (checked)', () => {
  assert.ok(!G.adminSaveSettings(admin, { manifestFolder: 'https://drive.google.com/drive/folders/1xxxxxxxxxxxxxxxxxxxxxxxxxxx' }).ok);
  const r = G.adminSaveSettings(admin, { manifestFolder: '' }); assert.ok(r.ok); assert.strictEqual(r.settings.manifestDriveId, '');
});

/* ---------- photo missing ---------- */
t('photo missing report: any date range, photo vs checklist, sheet tab', () => {
  const r = G.adminPhotoMissing(admin, iso(new Date(now.getTime() - 5 * 864e5)), iso(now), true);
  assert.ok(r.ok, r.error);
  const m = {}; r.rows.forEach(x => { m[x.doc] = x; });
  assert.ok(m['DOC-PI-5001'] && m['DOC-PI-5001'].miss === 'photo' && m['DOC-PI-5001'].c === 'DTDC');
  assert.ok(m['DOC-PI-5003'] && m['DOC-PI-5003'].miss === 'checklist');
  assert.ok(!m['DOC-PI-5002']); assert.strictEqual(r.packed, 3);
  const tab = G.getLogSheet_().getSheetByName('Photo Missing'); assert.ok(tab && tab._rows.length === 4);
  const none = G.adminPhotoMissing(admin, iso(new Date(now.getTime() - 60 * 864e5)), iso(new Date(now.getTime() - 50 * 864e5)), false);
  assert.strictEqual(none.rows.length, 0);
  assert.strictEqual(G.adminPhotoMissing(packer, iso(now), iso(now)).code, 'AUTH');
});

/* ---------- audit ---------- */
let A;
t('packer cannot audit (refused, not logged out)', () => { const r = G.auditHome(packer); assert.ok(!r.ok && r.code !== 'AUTH'); assert.ok(!G.auditStart(packer, 'FG').ok); });
t('start FG audit: reads sheet, skips BAD, lists bad qty, blind (no expected)', () => {
  // Sheet updated yesterday 18:00 (after the 2-day-old orders, before today's).
  const y = new Date(now.getTime() - 864e5); y.setHours(18, 0, 0, 0); invMod = y;
  const r = G.auditStart(auditor, 'FG'); assert.ok(r.ok, r.error); A = r.audit;
  assert.strictEqual(A.rows.length, 4); assert.ok(!A.rows.some(x => x.b === 'B9'));
  assert.strictEqual(A.bad.length, 1); assert.strictEqual(A.skipped, 1); assert.strictEqual(A.mode, 'data');
  assert.ok(A.rows.every(x => x.q === undefined && x.exp === undefined), 'blind');
  assert.strictEqual(A.sheetAt, y.getTime());
  assert.strictEqual(A.rows.map(x => x.sh).join(','), 'OD_01,OD_01,OD_02,OD_03');
});
t('second auditor joins the same open audit', () => {
  const r = G.auditStart(auditor2, 'FG'); assert.ok(r.ok && r.joined && r.audit.id === A.id);
});
t('counts save (bad key / bad qty ignored), extra row, cannot submit with rows left', () => {
  const k = s => A.rows.find(x => x.b === s).k;
  let r = G.auditSave(auditor, A.id, { [k('B1')]: [50, Date.now()], [k('B3')]: [990, Date.now()], 'NOPE|X|Y': [5, 0], [k('B4')]: [-3, 0] }, []);
  assert.ok(r.ok, r.error); assert.strictEqual(r.saved, 2);
  r = G.auditSave(auditor2, A.id, { [k('B2')]: [11, Date.now()] }, [{ k: 'e1', sh: 'od_05', s: 'fw_30', b: 'B7', q: 2, at: Date.now() }]);
  assert.ok(r.ok); assert.strictEqual(r.extra, 1);
  const s = G.auditSubmit(auditor, A.id, false); assert.ok(s.ok && s.need && s.uncounted === 1);
});
t('packing during the audit lowers Expected for SKUs counted later', () => {
  // A packer packs DOC-PI-6001 (FW_30 x6, SS_50 x2) now.
  const p = G.submitPack(packer, { doc: 'DOC-PI-6001', boxes: 1, lines: [{ sku: 'FW_30', qty: 6 }, { sku: 'SS_50', qty: 2 }] });
  assert.ok(p.ok, p.error);
});
let R;
t('partial submit: report per SKU (pakka) + per batch (andaza) + packed list', () => {
  const k = s => A.rows.find(x => x.b === s).k;
  // SS_50 recounted after the pack -> its Expected must include the pack.
  const w0 = Date.now(); while (Date.now() - w0 < 1100) { /* next second */ }
  const later = Date.now();
  assert.ok(G.auditSave(auditor, A.id, { [k('B3')]: [1004, later] }, []).ok);
  const s = G.auditSubmit(auditor, A.id, true); assert.ok(s.ok, s.error); R = s.report;
  const fw = R.skus.find(x => x.s === 'FW_30'), ss = R.skus.find(x => x.s === 'SS_50'), xx = R.skus.find(x => x.s === 'XX_1');
  // FW_30: ATP 70 + pending made before update (6001: 6) = 76. Packed after? 6001 packed at count time? FW counted before the pack.
  assert.strictEqual(fw.atp, 70); assert.strictEqual(fw.pend, 6); assert.strictEqual(fw.exp, 76, JSON.stringify(fw));
  assert.strictEqual(fw.cnt, 63); assert.strictEqual(fw.diff, -13);
  // SS_50: ATP 1000 + pending 2 − packed 2 (counted after the pack) = 1000; counted 1004 -> +4
  assert.strictEqual(ss.exp, 1000, JSON.stringify(ss)); assert.strictEqual(ss.diff, 4);
  assert.strictEqual(xx.cnt, null);
  // Batch estimate: extra +6 goes to the earliest expiry (B2), so B2 expected 26, B1 50.
  const b1 = R.rows.find(x => x.b === 'B1'), b2 = R.rows.find(x => x.b === 'B2');
  assert.strictEqual(b2.exp, 26); assert.strictEqual(b1.exp, 50); assert.strictEqual(b1.diff, 0); assert.strictEqual(b2.diff, -15);
  assert.ok(R.rows.some(x => x.x && x.cnt === 2));
  assert.ok(R.packed.some(p => p.d === 'DOC-PI-6001' && p.s === 'SS_50' && p.q === 2));
  assert.strictEqual(R.sum.skuShort, 1); assert.strictEqual(R.sum.skuOver, 1); assert.strictEqual(R.sum.skuNone, 1);
});
t('report written to the PackProof Audit book (audit tab, Packed, Audit Log)', () => {
  const ss = G.audBook_(); const names = ss.getSheets().map(x => x.getName());
  assert.ok(names.includes('A ' + A.id) && names.includes('Packed') && names.includes('Audit Log'), names.join(','));
  assert.strictEqual(ss.getSheetByName('Audit Log')._rows.length, 2);
});
t('submit again = same report; saves refused after submit', () => {
  const s = G.auditSubmit(auditor, A.id, true); assert.ok(s.ok && s.report.at === R.at);
  assert.strictEqual(G.auditSave(auditor, A.id, {}, []).code, 'NOT_OPEN');
});
t('auditor sees report; only admin closes', () => {
  assert.ok(G.auditReport(auditor, A.id).ok);
  assert.strictEqual(G.auditClose(auditor, A.id).code, 'AUTH');
  assert.strictEqual(G.auditClose(admin, A.id).st, 'closed');
  assert.strictEqual(G.auditHome(auditor).list[0].st, 'closed');
});
t('MM audit uses the Pendency column (same number on both rows = once)', () => {
  const r = G.auditStart(auditor, 'MM'); assert.ok(r.ok, r.error); assert.strictEqual(r.audit.mode, 'pend');
  const k = r.audit.rows.map(x => x.k), c = {}; k.forEach(x => { c[x] = [10, Date.now()]; });
  assert.ok(G.auditSave(auditor, r.audit.id, c, []).ok);
  const s = G.auditSubmit(auditor, r.audit.id, false); assert.ok(s.ok, s.error);
  const bag = s.report.skus[0]; assert.strictEqual(bag.exp, 25); assert.strictEqual(bag.diff, -5);
});
t('admin can cancel an open audit, not a submitted one', () => {
  const r = G.auditStart(auditor, 'FG'); assert.ok(r.ok && !r.joined);
  assert.strictEqual(G.auditCancel(auditor, r.audit.id).code, 'AUTH');
  assert.ok(G.auditCancel(admin, r.audit.id).ok);
  assert.ok(!G.auditCancel(admin, A.id).ok);
  assert.ok(!G.auditHome(admin).list.some(x => x.id === r.audit.id));
});
t('audit survives cache loss (read from Drive)', () => {
  Object.keys(G._cache).forEach(k => delete G._cache[k]);
  assert.ok(G.auditReport(admin, A.id).ok);
});
t('inventory sheet missing: only the audit says so', () => {
  assert.ok(G.adminSaveSettings(admin, { inventorySheet: '' }).ok);
  const r = G.auditStart(auditor, 'FG'); assert.ok(!r.ok && /Inventory sheet/.test(r.error));
  assert.ok(G.getPackIndex(packer, '', false).ok);
});
t('router exposes v6 functions', () => {
  ['getServerSpeed', 'adminPhotoMissing', 'auditHome', 'auditStart', 'auditGet', 'auditSave', 'auditSubmit', 'auditReport', 'auditClose', 'auditCancel']
    .forEach(f => assert.ok(G.apiMap_()[f], f));
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
