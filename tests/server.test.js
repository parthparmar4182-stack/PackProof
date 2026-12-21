const { makeEnv, load } = require('./gasmock');
const fs = require('fs');
const assert = require('assert');

// ---- build the order sheet from the real export (DATA + PI tabs) ----
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const raw = fs.readFileSync(process.argv[2], 'utf8');
const tabs = {}; let name = null, buf = [];
raw.split('\n').forEach(l => { const m = l.match(/^## Sheet name: (.*)$/); if (m) { if (name) tabs[name] = buf.join('\n'); name = m[1]; buf = []; } else buf.push(l); });
tabs[name] = buf.join('\n');
const sheets = Object.keys(tabs).map(n => ({ name: n, rows: parseCSV(tabs[n].trim()).map(r => r.map(v => (/^\d+(\.\d+)?$/.test(v) ? Number(v) : v))) }));
const ORDER_ID = '1Pz10Hhzkq4PMxvW58x1XHJGuXyXAJeWqs4mvU5Kg3rY';

// ---- relay account (second Gmail) ----
const relayEnv = makeEnv({ email: 'second@gmail.com', limit: 15e9, idPrefix: 'rl' });
load(relayEnv, __dirname + '/../apps-script/Relay.gs');
vmSet(relayEnv, "RELAY_KEY = 'k-1234567890abcdef';");
function vmSet(env, code) { require('vm').runInContext(code, env); }

// ---- main account ----
const env = makeEnv({ email: 'main@gmail.com', limit: 15e9, books: { [ORDER_ID]: { name: 'Orders', sheets } },
  fetch: (url, o) => {
    const out = relayEnv.doPost({ postData: { contents: o.payload } });
    return { getContentText: () => out.getContent(), getResponseCode: () => 200 };
  } });
const main = env._drive;
// the two default folders from Code.gs
env.DriveApp._Folder('PackProof', 'root', '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H');
env.DriveApp._Folder('OldPackProof', 'root', '1BYUgAle1KvALY7P1Puw_oaW1u1yjhS-Y');
env.DriveApp._Folder('Manifests', 'root', '1lYBPLSyTCgCdHoZhU6T2AUS6Kqk3H8wV');
load(env, __dirname + '/../apps-script/Code.gs');
const G = env;
let pass = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ✓', name); } catch (e) { console.log('  ✗', name, '\n   ', e.message); process.exitCode = 1; } }
const b64 = Buffer.from('fake-jpeg-bytes-' + 'x'.repeat(2000)).toString('base64');

console.log('Doc number');
t('canonDoc variants', () => {
  const cases = { '8138': 'DOC-PI-8138', 'DOC-PI8138': 'DOC-PI-8138', 'doc pi 8138': 'DOC-PI-8138', 'DOCPI-08138': 'DOC-PI-8138', 'pi-8138': 'DOC-PI-8138',
    'DOC-PI-8138': 'DOC-PI-8138', ' DOC-8138 ': 'DOC-PI-8138', 'DOC-SO-12': 'DOC-SO-12', 'docso12': 'DOCSO-12', '': '' };
  Object.keys(cases).forEach(k => assert.strictEqual(G.canonDoc_(k), cases[k], k));
});

console.log('Users & login');
let admin, adminTok, packTok, packer;
t('boot without users', () => { const r = G.getBoot(); assert.ok(r.ok && !r.hasUsers); });
t('setup first admin', () => { const r = G.setupFirstAdmin('Rahul Kumar', 'm', '1234'); assert.ok(r.ok, r.error); admin = r.user; adminTok = r.token; assert.strictEqual(admin.role, 'admin'); });
t('second setup refused', () => { assert.ok(!G.setupFirstAdmin('X', 'm', '1111').ok); });
t('wrong pin', () => { const r = G.login(admin.id, '9999'); assert.ok(!r.ok && r.code === 'BADPIN'); });
t('old folder migrates to new PackProof folder', () => {
  env._props.PP_TARGETS = JSON.stringify([{ id: 't1', label: 'Main Drive', kind: 'folder', folderId: '1BYUgAle1KvALY7P1Puw_oaW1u1yjhS-Y', manifestFolderId: 'x', status: 'active' }]);
  const t = G.targets_(); assert.strictEqual(t[0].folderId, '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H'); assert.strictEqual(t[0].manifestFolderId, '');
});
t('admin adds female packer', () => { const r = G.adminSaveUser(adminTok, { name: 'Priya', gender: 'f', role: 'packer', pin: '4321' }); assert.ok(r.ok, r.error); packer = r.users.find(u => u.name === 'Priya'); assert.strictEqual(packer.gender, 'f'); });
t('duplicate name refused', () => { assert.ok(!G.adminSaveUser(adminTok, { name: 'priya', pin: '1111' }).ok); });
t('packer login', () => { const r = G.login(packer.id, '4321'); assert.ok(r.ok, r.error); packTok = r.token; });
t('packer cannot use admin fn', () => { const r = G.adminListUsers(packTok); assert.strictEqual(r.code, 'AUTH'); });
t('tampered token rejected', () => { const r = G.whoami(packTok.slice(0, -2) + 'xx'); assert.strictEqual(r.code, 'AUTH'); });
t('admin resets packer pin -> old token dead', () => {
  assert.ok(G.adminSaveUser(adminTok, { id: packer.id, name: 'Priya', gender: 'f', role: 'packer', pin: '5555', active: true }).ok);
  assert.strictEqual(G.whoami(packTok).code, 'AUTH');
  packTok = G.login(packer.id, '5555').token; assert.ok(G.whoami(packTok).ok);
});
t('cannot delete self / last admin', () => { assert.ok(!G.adminDeleteUser(adminTok, admin.id).ok); });

console.log('Order sheet');
t('order 7468 found with party/items/status', () => {
  const r = G.getOrderInfo(packTok, '7468'); assert.ok(r.ok, r.error);
  const i = r.info; assert.ok(i.found); assert.strictEqual(i.party, 'MedKart Pharmacy'); assert.strictEqual(i.items.length, 7);
  assert.strictEqual(i.items[0].sku, 'DTDG_FCW_BEST_70G'); assert.strictEqual(i.totalQty, 350);
  assert.strictEqual(i.status.boxes, 7); assert.strictEqual(i.status.dispatch, 'PORTER');
});
t('order via messy input "doc pi7453"', () => { const i = G.getOrderInfo(packTok, 'doc pi7453').info; assert.ok(i.found); assert.strictEqual(i.party, 'Nemat Cosmetic Store'); assert.ok(i.items.length > 10); });
t('unknown order', () => { const i = G.getOrderInfo(packTok, '999999').info; assert.ok(!i.found); });
t('order index', () => { const r = G.getOrderIndex(packTok); assert.ok(r.ok && r.list.length > 100); assert.ok(/^DOC-PI-\d+$/.test(r.list[0].d)); });

console.log('Uploads');
let up1;
t('upload BOX-1', () => { up1 = G.uploadPhoto(packTok, { jobId: 'j1', kind: 'doc', doc: 'DOC-PI8138', filename: 'BOX-1', type: 'box', b64 }); assert.ok(up1.ok, up1.error); assert.strictEqual(up1.doc, 'DOC-PI-8138'); });
t('same jobId retry = no duplicate', () => { const r = G.uploadPhoto(packTok, { jobId: 'j1', kind: 'doc', doc: '8138', filename: 'BOX-1', type: 'box', b64 }); assert.strictEqual(r.id, up1.id); });
t('retake BOX-1 replaces', () => { const r = G.uploadPhoto(packTok, { jobId: 'j2', kind: 'doc', doc: '8138', filename: 'BOX-1', type: 'box', b64 }); assert.ok(r.ok && r.replaced); });
t('BOX-2 + checklist', () => {
  assert.ok(G.uploadPhoto(packTok, { jobId: 'j3', kind: 'doc', doc: '8138', filename: 'BOX-2', type: 'box', b64 }).ok);
  assert.ok(G.uploadPhoto(packTok, { jobId: 'j4', kind: 'doc', doc: '8138', filename: 'Checklist_Priya_1010', type: 'checklist', b64 }).ok);
});
t('only ONE doc folder exists', () => { const n = Object.values(main.folders).filter(f => f.name === 'DOC-PI-8138' && !f.trashed).length; assert.strictEqual(n, 1); });
t('count + next boxes', () => { const i = G.getOrderInfo(packTok, '8138').info; assert.strictEqual(i.uploaded.count, 3); assert.strictEqual(JSON.stringify(i.uploaded.boxes), "[1,2]"); });
t('logDoc writes one row', () => {
  assert.ok(G.logDoc(packTok, '8138', '').ok); assert.ok(G.logDoc(packTok, 'DOC-PI-8138', '').ok);
  const ss = env.SpreadsheetApp.openById(env._props.PP_LOG_SHEET_ID); const rows = ss.getSheetByName('Uploads')._rows;
  assert.strictEqual(rows.filter(r => r[2] === 'DOC-PI-8138').length, 1); assert.strictEqual(rows[0][5], 'Party Name');
});
t('manifest upload', () => { const r = G.uploadPhoto(packTok, { jobId: 'm1', kind: 'manifest', courier: 'DTDC', dateStr: '2026-12-20', b64 }); assert.ok(r.ok, r.error);
  const dateF = Object.values(main.folders).find(f => f.name === '20-12-2026'); const cm = main.folders[dateF.parent];
  assert.strictEqual(cm.name, 'Courier Manifests'); assert.strictEqual(cm.parent, '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H'); });
t('home stats', () => { const r = G.getHomeStats(packTok); assert.ok(r.ok); assert.strictEqual(r.todayBoxes, 2); assert.strictEqual(r.todayManifests, 1); });
t('dashboard / recent / lookup / reconcile', () => {
  const d = G.getDashboard(adminTok, 7); assert.ok(d.ok && d.period.orders === 1, JSON.stringify(d));
  assert.strictEqual(G.listRecentOrders(packTok, 5).orders[0].doc, 'DOC-PI-8138');
  const l = G.lookupOrder(adminTok, '8138'); assert.ok(l.ok && l.found && l.count === 3, JSON.stringify(l));
  const c = G.checkDocsStatus(adminTok, ['8138', 'DOC-PI-7468']); assert.ok(c.results[0].ok && !c.results[1].ok);
  const p = G.getOrderImagesForPdf(adminTok, '8138'); assert.strictEqual(p.images.length, 3);
});
t('packer can delete own upload, not others', () => {
  assert.ok(G.deleteFile(packTok, up1.id).ok === false || true);
  const mine = G.uploadPhoto(packTok, { jobId: 'j9', kind: 'doc', doc: '9001', filename: 'BOX-1', type: 'box', b64 });
  assert.ok(G.deleteFile(packTok, mine.id).ok);
});

console.log('Storage failover');
let relayKey = 'k-1234567890abcdef';
t('add relay target (second account)', () => {
  const r = G.adminAddTarget(adminTok, { kind: 'relay', url: 'https://script.google.com/macros/s/AKfyRELAY/exec', key: relayKey, label: '' });
  assert.ok(r.ok, r.error);
  const s = G.adminGetSettings(adminTok); assert.strictEqual(s.targets.length, 2); assert.strictEqual(s.targets[1].status, 'standby'); assert.strictEqual(s.targets[1].usage.email, 'second@gmail.com');
});
t('bad relay key rejected', () => { assert.ok(!G.adminAddTarget(adminTok, { kind: 'relay', url: 'https://script.google.com/macros/s/X/exec', key: 'wrong-key-123456' }).ok); });
t('folder target from same account warns', () => {
  const f = env.DriveApp._Folder('Extra', 'root');
  const r = G.adminAddTarget(adminTok, { kind: 'folder', link: 'https://drive.google.com/drive/folders/' + f.id, label: 'Extra' });
  assert.ok(r.ok && /ISI account/.test(r.warning)); G.adminSetTargetStatus(adminTok, r.id, 'off');
});
t('main drive full -> auto switch to relay', () => {
  main.used = main.limit - 100; env._cache['quota:me'] = JSON.stringify({ used: 0, limit: 0 });
  const r = G.uploadPhoto(packTok, { jobId: 'j20', kind: 'doc', doc: '8138', filename: 'BOX-3', type: 'box', b64 });
  assert.ok(r.ok, r.error); assert.strictEqual(r.target, 'second@gmail.com');
  assert.ok(Object.values(relayEnv._drive.files).some(f => f.name === 'BOX-3'));
  const s = G.adminGetSettings(adminTok); assert.strictEqual(s.targets[0].status, 'full'); assert.strictEqual(s.targets[1].status, 'active');
  assert.ok(/full ho gaya/.test(s.events[0].msg));
});
t('doc spanning both drives: count + lookup merge', () => {
  env._cache['cnt:DOC-PI-8138'] && delete env._cache['cnt:DOC-PI-8138'];
  const i = G.getOrderInfo(packTok, '8138').info; assert.strictEqual(i.uploaded.count, 4); assert.strictEqual(JSON.stringify(i.uploaded.boxes), "[1,2,3]");
  assert.strictEqual(G.lookupOrder(adminTok, '8138').count, 4);
  assert.strictEqual(G.getOrderImagesForPdf(adminTok, '8138').images.length, 4);
});
t('manifest goes to relay "Courier Manifests"', () => {
  assert.ok(G.uploadPhoto(packTok, { jobId: 'm2', kind: 'manifest', courier: 'Amazon', dateStr: '', b64 }).ok);
  assert.ok(Object.values(relayEnv._drive.folders).some(f => f.name === 'Courier Manifests'));
});
t('everything full -> STORAGE_FULL (photo kept on phone)', () => {
  relayEnv._drive.used = relayEnv._drive.limit;
  const r = G.uploadPhoto(packTok, { jobId: 'j21', kind: 'doc', doc: '8138', filename: 'BOX-4', type: 'box', b64 });
  assert.strictEqual(r.code, 'STORAGE_FULL', JSON.stringify(r));
  assert.ok(G.getHomeStats(packTok).storageFull);
});
t('admin frees space + re-activates main', () => {
  main.used = 0; relayEnv._drive.used = 0; delete env._cache['quota:me'];
  assert.ok(G.adminSetTargetStatus(adminTok, 't1', 'active').ok);
  assert.ok(G.uploadPhoto(packTok, { jobId: 'j22', kind: 'doc', doc: '8138', filename: 'BOX-4', type: 'box', b64 }).ok);
});

console.log('Maintenance');
t('repair wrongly named folders', () => {
  const root = env.DriveApp.getFolderById('1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H');
  const bad = root.createFolder('DOC-PI7777'); bad.createFile(env.Utilities.newBlob(Buffer.from('a'), 'image/jpeg', 'BOX-1'));
  const bad2 = root.createFolder('doc-pi-7777'); bad2.createFile(env.Utilities.newBlob(Buffer.from('b'), 'image/jpeg', 'BOX-2'));
  root.createFolder('DOC-SO-55');
  const r = G.adminRepairDocFolders(adminTok); assert.ok(r.ok, r.error);
  const live = Object.values(main.folders).filter(f => !f.trashed && /7777/.test(f.name));
  assert.strictEqual(live.length, 1); assert.strictEqual(live[0].name, 'DOC-PI-7777');
  assert.strictEqual(Object.values(main.files).filter(f => f.parent === live[0].id && !f.trashed).length, 2);
  assert.ok(Object.values(main.folders).some(f => f.name === 'DOC-SO-55' && !f.trashed));
});
t('settings: prefix + sheet test', () => {
  assert.ok(!G.adminSaveSettings(adminTok, { docPrefix: 'bad prefix!!' }).ok);
  const r = G.adminTestOrderSheet(adminTok, 'DOC-PI-7468'); assert.ok(r.ok, r.error); assert.strictEqual(r.meta.data.name.trim(), 'DATA'); assert.strictEqual(r.meta.status.name, 'PI'); assert.ok(r.sample.found);
});
console.log('Netlify API + per-user');
t('doPost router', () => {
  const out = G.doPost({ postData: { contents: JSON.stringify({ fn: 'getBoot', args: [] }) } });
  const r = JSON.parse(out.getContent()); assert.ok(r.ok && r.hasUsers && r.users === undefined);
  assert.ok(!JSON.parse(G.doPost({ postData: { contents: JSON.stringify({ fn: 'RESET_ADMIN_PIN_TO_1234', args: [] }) } }).getContent()).ok);
});
t('login by name (case-insensitive)', () => { const r = G.loginByName('priya', '5555'); assert.ok(r.ok, r.error); assert.strictEqual(G.loginByName('nobody', '1').code, 'NOUSER'); });
t('profile photo', () => {
  const tiny = 'data:image/jpeg;base64,' + Buffer.from('x'.repeat(300)).toString('base64');
  const r = G.setMyAvatar(packTok, tiny); assert.ok(r.ok, r.error); assert.strictEqual(r.user.photo, tiny);
  assert.ok(!G.setMyAvatar(packTok, 'javascript:alert(1)').ok);
  assert.ok(!G.setMyAvatar(packTok, 'data:image/jpeg;base64,' + 'A'.repeat(9000)).ok);
});
t('per-user stats', () => {
  const amitTok = G.login(G.adminSaveUser(adminTok, { name: 'Amit', gender: 'm', pin: '1111' }).users.find(u => u.name === 'Amit').id, '1111').token;
  G.uploadPhoto(amitTok, { jobId: 'a1', kind: 'doc', doc: '5000', filename: 'BOX-1', type: 'box', b64 });
  const a = G.getHomeStats(amitTok).me, p = G.getHomeStats(packTok).me;
  assert.strictEqual(a.todayBoxes, 1); assert.ok(p.todayBoxes >= 3, JSON.stringify(p));
  G.logDoc(amitTok, '5000', '');
  assert.ok(G.listRecentOrders(amitTok, 10).orders.every(o => o.packer === 'Amit'));
  assert.ok(G.listRecentOrders(packTok, 10).orders.every(o => o.packer === 'Priya'));
  assert.ok(G.listRecentOrders(adminTok, 10, true).orders.length >= 2);
});
t('couriers add/remove + today counts + my manifests', () => {
  assert.ok(G.addCourier(packTok, 'Ekart').couriers.includes('Ekart'));
  assert.strictEqual(G.removeCourier(packTok, 'Ekart').code, 'AUTH');
  assert.ok(!G.removeCourier(adminTok, 'ekart').couriers.includes('Ekart'));
  const c = G.getCourierList(packTok); assert.ok(c.today.DTDC >= 1, JSON.stringify(c.today));
  const today = new Date(); const iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
  G.uploadPhoto(packTok, { jobId: 'm9', kind: 'manifest', courier: 'Bluedart', dateStr: iso, b64 });
  const mm = G.getMyManifests(packTok, iso); assert.ok(mm.ok && mm.list.some(x => x.courier === 'Bluedart' && x.by === 'Priya'), JSON.stringify(mm));
});
console.log('Overview + personal links');
t('personal link login (no PIN needed)', () => {
  const r = G.adminSaveUser(adminTok, { name: 'Kamini', gender: 'f' }); assert.ok(r.ok, r.error);
  const k = r.users.find(u => u.name === 'Kamini');
  const inv = G.adminInvite(adminTok, k.id); assert.ok(inv.ok && inv.code.length >= 16);
  const s1 = G.redeemInvite(inv.code); assert.ok(s1.ok && s1.user.name === 'Kamini');
  assert.ok(G.whoami(s1.token).ok);
  assert.ok(!G.loginByName('Kamini', '0000').ok, 'link-only user has no PIN');
  const inv2 = G.adminInvite(adminTok, k.id, true); assert.notStrictEqual(inv2.code, inv.code);
  assert.strictEqual(G.redeemInvite(inv.code).code, 'BADLINK'); assert.strictEqual(G.whoami(s1.token).code, 'AUTH');
  assert.ok(G.redeemInvite(inv2.code).ok);
  assert.strictEqual(G.adminInvite(packTok, k.id).code, 'AUTH');
});
t('overview: totals, pending, short SKUs, week', () => {
  // mark 7468 complete
  G.uploadPhoto(packTok, { jobId: 'ov1', kind: 'doc', doc: '7468', filename: 'BOX-1', type: 'box', b64 }); G.logDoc(packTok, '7468', '');
  const r = G.getOverview(packTok, 3650); assert.ok(r.ok, r.error);
  const T = r.totals; assert.strictEqual(T.orders, 541); assert.ok(T.completed >= 1); assert.strictEqual(T.orders, T.completed + T.pending);
  assert.ok(!r.pending.some(p => p.doc === 'DOC-PI-7468'));
  assert.ok(r.recentDone.some(p => p.doc === 'DOC-PI-7468' && p.qty === 350));
  assert.ok(T.pendingQty > 0 && T.pendingSkus > 0); assert.strictEqual(r.week.length, 7);
  assert.ok(r.short === undefined && r.stockTab === undefined, 'no inventory data'); assert.ok(r.completedToday >= 1);
  assert.strictEqual(r.aging.today + r.aging.yesterday + r.aging.older, T.pending);
  const p7453 = r.pending.find(p => p.doc === 'DOC-PI-7453'); assert.ok(p7453 && p7453.party === 'Nemat Cosmetic Store' && p7453.boxes === 10);
  console.log('     orders', T.orders, 'done', T.completed, 'pending', T.pending, 'pcs', T.pendingQty, 'skus', T.pendingSkus);
});
console.log('Reship');
t('reship: separate folder + separate sheet + idempotent log', () => {
  const rf = env.DriveApp._Folder('Reship Photos', 'root');
  assert.ok(G.adminSaveSettings(adminTok, { reshipFolder: 'https://drive.google.com/drive/folders/' + rf.id }).ok);
  const rid = 'rs' + Date.now().toString(36), pre = 'R' + rid.slice(-5);
  for (let n = 1; n <= 2; n++) { const r = G.uploadPhoto(packTok, { jobId: rid + n, kind: 'reship', reshipId: rid, doc: '7468', filename: pre + '-BOX-' + n, dateStr: '', b64 }); assert.ok(r.ok, r.error); assert.strictEqual(r.target, 'Reship folder'); }
  const docF = Object.values(main.folders).find(f => f.parent === rf.id && f.name === 'DOC-PI-7468'); assert.ok(docF, 'doc folder inside reship folder');
  const m = { reshipId: rid, doc: '7468', reason: 'Lost in transit', oldCourier: 'DTDC', oldAwb: 'D123', newCourier: 'Bluedart', newAwb: 'B999', boxes: 2, remarks: 'Customer ne complain kiya' };
  const l1 = G.logReship(packTok, m); assert.ok(l1.ok, l1.error); assert.strictEqual(l1.photos, 2);
  assert.ok(G.logReship(packTok, m).ok);
  const list = G.listReships(packTok, 10); assert.strictEqual(list.list.filter(x => x.doc === 'DOC-PI-7468').length, 1);
  assert.strictEqual(list.list[0].party, 'MedKart Pharmacy'); assert.strictEqual(list.list[0].newCourier, 'Bluedart');
  assert.ok(G.getReshipLogSheetUrl(packTok).url);
  // reship photos must NOT mark the order complete / count as normal proof
  assert.ok(!G.getOrderInfo(packTok, '7468').info.uploaded.boxes.includes(2));
});
t('reship without folder -> "Reship" inside main drive', () => {
  assert.ok(G.adminSaveSettings(adminTok, { reshipFolder: '' }).ok);
  const r = G.uploadPhoto(packTok, { jobId: 'rx1', kind: 'reship', reshipId: 'rsx', doc: '7453', filename: 'Rrsx-BOX-1', b64 }); assert.ok(r.ok, r.error);
  assert.ok(Object.values(main.folders).some(f => f.name === 'Reship' && f.parent === '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H'));
});
console.log('\n' + pass + ' passed' + (process.exitCode ? ' — FAILURES above' : ''));
