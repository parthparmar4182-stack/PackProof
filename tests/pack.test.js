// Pack-verify server tests. Runs without the private order export:
//   node tests/pack.test.js
const { makeEnv, load } = require('./gasmock');
const assert = require('assert');
const ORDER_ID = '1Pz10Hhzkq4PMxvW58x1XHJGuXyXAJeWqs4mvU5Kg3rY';
const pad = n => String(n).padStart(2, '0');
const now = new Date(), today = pad(now.getDate()) + '-' + pad(now.getMonth() + 1) + '-' + now.getFullYear();
const todayPk = now.getDate() + '-' + pad(now.getMonth() + 1) + '-' + now.getFullYear();
const DATA = [['DATE', 'TIME', 'Name', 'DOC No.', 'Product', 'SKU', 'Qty'],
  [today, '10:47', 'MedKart Pharmacy', 'DOC-PI-7468', 'Face Wash 70g', 'DTDG_FCW_BEST_70G', '50'],
  [today, '10:47', 'MedKart Pharmacy', 'DOC-PI-7468', 'Face Wash 30g', 'DTDG_FCW_BEST_30G', '24'],
  [today, '10:50', 'Nemat Cosmetic Store', 'DOC-PI-7453', 'Sunscreen 50g', 'DT_SUN_MTV_50GM', '24'],
  [today, '10:50', 'Nemat Cosmetic Store', 'DOC-PI-7453', 'Sunscreen 50g', 'DT_SUN_MTV_50GM', '6'],
  ['01-12-2026', '11:00', 'Old Store', 'DOC-PI-7000', 'Toner', 'DT_TON_BEST_60ML', '12'],
  [today, '12:00', 'New Party', 'DOC-PI-8200', 'Serum', 'DT_SRM_KJC_10ML', '48']];
const PI = [['DATE', 'TIME', 'Name', 'DOC No.', 'PACKING ', 'DISPATCH ', 'DAY DISAPTCH ', "DAY'S TAKE", 'Uploads', 'B2B PICK', 'TOTAL BOX ', '0'],
  ['01-12-2026', '11:00', 'Old Store', 'DOC-PI-7000', 'Done', 'AMAZON', '02/12/2026', '1', 'Yes', '', '1'],
  ['01-12-2026', '11:00', 'Old Store', 'DOC-PI-6990', 'Done', 'DELHIVERY', pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + now.getFullYear(), '1', 'Yes', '', '1'],
  [today, '10:47', 'MedKart Pharmacy', 'DOC-PI-7468', 'Not Found', 'Not Found', 'Not Found', '', 'No', '', 'Not Found']];
const PACKING = [['DATE', 'DOC NO'], ['1-12-2026', 'DOC-PI-7000']];
const env = makeEnv({ books: { [ORDER_ID]: { name: 'TEST 4', sheets: [{ name: 'DATA ', rows: DATA }, { name: 'PI', rows: PI }, { name: 'PACKING ', rows: PACKING }] } } });
env.DriveApp._Folder('PackProof', 'root', '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H');
load(env, __dirname + '/../apps-script/Code.gs');
const G = env;
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); } }
const tok = G.setupFirstAdmin('Rahul', 'm', '1234').token;
const book = G.SpreadsheetApp._books[ORDER_ID];
const rows = name => book.sheets.find(s => s.getName() === name)._rows;

t('index: pending excludes Done docs, merges duplicate SKU lines', () => {
  const r = G.getPackIndex(tok);
  assert.ok(r.ok, r.error);
  assert.deepStrictEqual(Object.keys(r.docs).sort(), ['DOC-PI-7453', 'DOC-PI-7468', 'DOC-PI-8200']);
  assert.strictEqual(r.docs['DOC-PI-7453'].l.length, 1);
  assert.strictEqual(r.docs['DOC-PI-7453'].l[0][1], 30);
  assert.strictEqual(r.stats.pendingDocs, 3);
  assert.strictEqual(r.stats.pendingQty, 50 + 24 + 30 + 48);
});
t('index: courier-wise dispatch for today from PI', () => {
  const r = G.getPackIndex(tok);
  assert.strictEqual(JSON.stringify(r.stats.dispatchToday), '{"DELHIVERY":1}');
});
t('first index call installs the 1-minute warm trigger (once)', () => {
  G.getPackIndex(tok); G.getPackIndex(tok);
  assert.deepStrictEqual(G.ScriptApp._trig.map(x => x.getHandlerFunction()), ['warmPackIndex']);
});
t('cached index is served without reading the sheet', () => {
  G.warmPackIndex();
  const d = book.sheets.find(s => s.getName() === 'DATA ');
  const orig = d.getRange; let reads = 0; d.getRange = function () { reads++; return orig.apply(this, arguments); };
  const r = G.getPackIndex(tok); d.getRange = orig;
  assert.ok(r.ok && r.docs); assert.strictEqual(reads, 0);
});
t('index: same version -> small reply', () => {
  const a = G.getPackIndex(tok), b = G.getPackIndex(tok, a.ver);
  assert.ok(b.same && !b.docs);
});
t('getPackDoc finds pending doc from messy input', () => {
  const r = G.getPackDoc(tok, 'doc pi 7468');
  assert.ok(r.ok && r.order && r.order.p === 'MedKart Pharmacy');
});
t('getPackDoc says packed for Done doc', () => {
  const r = G.getPackDoc(tok, '7000');
  assert.ok(r.ok && !r.order && r.packed);
});
t('submit refused: wrong qty', () => {
  const r = G.submitPack(tok, { doc: '7468', boxes: 2, lines: [{ sku: 'DTDG_FCW_BEST_70G', qty: 50 }, { sku: 'DTDG_FCW_BEST_30G', qty: 23 }] });
  assert.strictEqual(r.code, 'MISMATCH');
  assert.ok(/DTDG_FCW_BEST_30G/.test(r.error));
});
t('submit refused: extra SKU', () => {
  const r = G.submitPack(tok, { doc: '7468', boxes: 2, lines: [{ sku: 'DTDG_FCW_BEST_70G', qty: 50 }, { sku: 'DTDG_FCW_BEST_30G', qty: 24 }, { sku: 'DT_TON_BEST_60ML', qty: 1 }] });
  assert.strictEqual(r.code, 'MISMATCH');
});
t('submit refused: zero boxes', () => {
  assert.ok(!G.submitPack(tok, { doc: '7468', boxes: 0, lines: [] }).ok);
});
t('default: only PACKING tab written, PI left to its own script', () => {
  const r = G.submitPack(tok, { jobId: 'p0', doc: '7453', boxes: 1, photos: 1, lines: [{ sku: 'DT_SUN_MTV_50GM', qty: 30 }] });
  assert.ok(r.ok, r.error);
  assert.ok(!rows('PI').some(x => x[3] === 'DOC-PI-7453'));
  assert.strictEqual(rows('PACKING ').filter(x => x[1] === 'DOC-PI-7453').length, 1);
});
t('admin turns on writePI', () => { assert.ok(G.adminSaveSettings(tok, { writePI: true }).ok); });
t('submit ok: PI row updated in place + PACKING row added', () => {
  const r = G.submitPack(tok, { jobId: 'p1', doc: '7468', boxes: 3, photos: 3, lines: [{ sku: 'dtdg_fcw_best_70g', qty: 50, scans: 2 }, { sku: 'DTDG_FCW_BEST_30G', qty: 24 }] });
  assert.ok(r.ok, r.error);
  const pi = rows('PI').find(x => x[3] === 'DOC-PI-7468');
  assert.strictEqual(pi[4], 'Done'); assert.strictEqual(pi[8], 'Yes'); assert.strictEqual(pi[10], 3);
  const pk = rows('PACKING ').filter(x => x[1] === 'DOC-PI-7468');
  assert.strictEqual(pk.length, 1); assert.strictEqual(pk[0][0], todayPk);
});
t('submit retry (same jobId) = same answer, no duplicate rows', () => {
  const r = G.submitPack(tok, { jobId: 'p1', doc: '7468', boxes: 3, lines: [] });
  assert.ok(r.ok);
  assert.strictEqual(rows('PACKING ').filter(x => x[1] === 'DOC-PI-7468').length, 1);
});
t('index updated at once after submit', () => {
  const r = G.getPackIndex(tok);
  assert.ok(!r.docs['DOC-PI-7468']);
  assert.strictEqual(r.stats.packedTodayDocs, 2); assert.strictEqual(r.stats.packedTodayQty, 104);
});
t('submit for doc with no PI row appends one', () => {
  const r = G.submitPack(tok, { jobId: 'p2', doc: '8200', boxes: 1, photos: 1, lines: [{ sku: 'DT_SRM_KJC_10ML', qty: 48 }] });
  assert.ok(r.ok, r.error);
  const pi = rows('PI').find(x => x[3] === 'DOC-PI-8200');
  assert.ok(pi && pi[4] === 'Done' && pi[2] === 'New Party' && pi[10] === 1);
});
t('pack audit log written', () => {
  const lb = Object.values(G.SpreadsheetApp._books).find(b => b.name === 'PackProof Upload Log');
  const sh = lb.sheets.find(s => s.getName() === 'Pack Log');
  assert.ok(sh && sh._rows.length === 1 + 4);
});
t('fresh rebuild agrees with sheet', () => {
  G._cache && Object.keys(G._cache).forEach(k => delete G._cache[k]);
  const r = G.getPackIndex(tok);
  assert.deepStrictEqual(Object.keys(r.docs), []);
  assert.strictEqual(r.stats.packedTodayDocs, 3);
});
t('router exposes pack functions', () => {
  const out = JSON.parse(G.doPost({ postData: { contents: JSON.stringify({ fn: 'getPackIndex', args: [tok] }) } }).getContent());
  assert.ok(out.ok);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
