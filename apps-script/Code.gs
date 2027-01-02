/****************************************************************************
 *  PACKPROOF v3  —  Code.gs   (Dermatouch · Cloud Wellness)
 *
 *  Is file me pura server hai:
 *   - Users (admin / packer), PIN login, signed session tokens
 *   - Storage targets: kai Drive folder / dusre Google account (Relay) —
 *     ek bhar jaye to apne-aap agle par switch (auto failover)
 *   - Doc number ko hamesha ek hi format me rakhna (DOC-PI-1234)
 *   - Order Google Sheet se Party Name / Product / SKU / Qty lookup
 *   - Fast upload (folder-id cache, idempotent retry, kam Drive calls)
 *   - Upload log sheet, manifest log sheet, dashboard, lookup, PDF, reconcile
 *
 *  Deploy:  Deploy > New deployment > Web app
 *           Execute as: Me      Who has access: Anyone
 ****************************************************************************/

var APP_VERSION = '6.0.0';
// All PackProof photos go into this Drive folder (manifests in its "Courier Manifests" subfolder).
var DEFAULT_FOLDER_ID = '1G_JU-uXmXW0j4--Y4lpvQj0QuE2a7S3H';
var OLD_FOLDER_ID = '1BYUgAle1KvALY7P1Puw_oaW1u1yjhS-Y';
var DEFAULT_MANIFEST_FOLDER_ID = '1lYBPLSyTCgCdHoZhU6T2AUS6Kqk3H8wV';
var DEFAULT_ORDER_SHEET_ID = '1Pz10Hhzkq4PMxvW58x1XHJGuXyXAJeWqs4mvU5Kg3rY';
// v6: every courier manifest goes to this one folder (date / courier inside). Admin can change it.
var DEFAULT_MANIFEST_DRIVE_ID = '1lEARdb4zZYYvfSrBcezB_MZlXBb7WWWz';
// v6: Uniware inventory export (FG / MM / PM tabs). The audit only READS it.
var DEFAULT_INVENTORY_SHEET_ID = '1GVsrWS5Dy9Rrto14sUxX6AGMd0kmJieL43RsbHegALk';
var DEFAULT_DOC_PREFIX = 'DOC-PI-';
var TOKEN_DAYS = 365; // phones stay signed in (revoke = regenerate the user's link)

/* ---------------------------------------------------------------------
 *  The app UI is hosted on Netlify (GitHub). This script is the API.
 *  The Netlify app sends: POST {fn, args} as text/plain  ->  JSON reply.
 * --------------------------------------------------------------------- */
function doGet(e) {
  if (e && e.parameter && e.parameter.ping) return json_({ ok: true, app: 'PackProof API', version: APP_VERSION });
  return ContentService.createTextOutput('PackProof API v' + APP_VERSION + ' is running. Open the app from your Netlify link.');
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function apiMap_() {
  return { getBoot: getBoot, setupFirstAdmin: setupFirstAdmin, loginByName: loginByName, login: login, whoami: whoami,
    changeMyPin: changeMyPin, setMyAvatar: setMyAvatar, adminListUsers: adminListUsers, adminSaveUser: adminSaveUser,
    adminDeleteUser: adminDeleteUser, uploadPhoto: uploadPhoto, deleteFile: deleteFile, getOrderInfo: getOrderInfo,
    getOrderIndex: getOrderIndex, logDoc: logDoc, getLogSheetUrl: getLogSheetUrl, getHomeStats: getHomeStats,
    getManifestLogSheetUrl: getManifestLogSheetUrl, getCourierList: getCourierList, addCourier: addCourier,
    removeCourier: removeCourier, getMyManifests: getMyManifests, getDocFolderUrl: getDocFolderUrl, lookupOrder: lookupOrder,
    getOrderImagesForPdf: getOrderImagesForPdf, listRecentOrders: listRecentOrders, checkDocsStatus: checkDocsStatus,
    getDashboard: getDashboard, adminGetSettings: adminGetSettings, adminSaveSettings: adminSaveSettings,
    adminTestOrderSheet: adminTestOrderSheet, adminAddTarget: adminAddTarget, adminSetTargetStatus: adminSetTargetStatus,
    adminRemoveTarget: adminRemoveTarget, adminRepairDocFolders: adminRepairDocFolders, adminNewRelayKey: adminNewRelayKey,
    adminInvite: adminInvite, redeemInvite: redeemInvite, getOverview: getOverview,
    logReship: logReship, listReships: listReships, getReshipLogSheetUrl: getReshipLogSheetUrl,
    getPackIndex: getPackIndex, getPackDoc: getPackDoc, submitPack: submitPack,
    getCatalog: getCatalog, adminSaveProducts: adminSaveProducts, addNewSku: addNewSku, setCourierLogo: setCourierLogo,
    getDispatchList: getDispatchList, dispatchCheck: dispatchCheck,
    sendMessage: sendMessage, getMessages: getMessages, getNoPhotoList: getNoPhotoList, getMsgPeople: getMsgPeople,
    getServerSpeed: getServerSpeed, adminPhotoMissing: adminPhotoMissing,
    auditHome: auditHome, auditStart: auditStart, auditGet: auditGet, auditSave: auditSave, auditSubmit: auditSubmit,
    auditReport: auditReport, auditClose: auditClose, auditCancel: auditCancel };
}
function doPost(e) {
  var out, t0 = Date.now(), name = '';
  try {
    var req = JSON.parse(e.postData.contents);
    name = String(req.fn || '');
    var fn = apiMap_()[req.fn];
    out = fn ? fn.apply(null, req.args || []) : fail_('Unknown function: ' + req.fn);
  } catch (err) { out = fail_((err && err.message) || String(err)); }
  speedNote_(name, Date.now() - t0, out && out.ok === false && /busy/i.test(String(out.error || '')));
  return json_(out);
}

/* Server speed meter: how long each function takes, per hour, in the cache
 * (no sheet). Approximate: two requests ending at the same moment can count once. */
var SPEED_SKIP_ = { getServerSpeed: 1 };
function speedKey_(d) { return 'spd:' + fmt_(d || new Date(), 'yyyyMMddHH'); }
function speedNote_(fn, ms, busy) {
  if (!fn || SPEED_SKIP_[fn] || !apiMap_()[fn]) return;
  try {
    var c = C_(), k = speedKey_(), m = {};
    try { m = JSON.parse(c.get(k) || '{}') || {}; } catch (e) { m = {}; }
    var x = m[fn] || [0, 0, 0, 0];   // [count, total ms, busy errors, slowest ms]
    x[0]++; x[1] += ms; if (busy) x[2]++; if (ms > x[3]) x[3] = ms;
    m[fn] = x;
    c.put(k, JSON.stringify(m), 7200);
  } catch (e) {}
}
function getServerSpeed(token) {
  return api_(token, true, function () {
    var c = C_(), now = new Date(), prev = new Date(now.getTime() - 3600000);
    function read(d) { try { return JSON.parse(c.get(speedKey_(d)) || '{}') || {}; } catch (e) { return {}; } }
    var a = read(prev), b = read(now), all = {};
    [a, b].forEach(function (m) { Object.keys(m).forEach(function (f) {
      var x = all[f] || [0, 0, 0, 0], y = m[f]; x[0] += y[0]; x[1] += y[1]; x[2] += y[2]; x[3] = Math.max(x[3], y[3]); all[f] = x; }); });
    var rows = Object.keys(all).map(function (f) { var x = all[f]; return { fn: f, n: x[0], avg: Math.round(x[1] / Math.max(1, x[0])), busy: x[2], max: x[3] }; });
    rows.sort(function (p, q) { return q.n * q.avg - p.n * p.avg; });
    return ok_({ rows: rows, from: fmt_(prev, 'HH:00'), to: fmt_(now, 'HH:mm') });
  });
}

/* =========================================================================
 *  SMALL HELPERS
 * ========================================================================= */
function P_() { return PropertiesService.getScriptProperties(); }
function C_() { return CacheService.getScriptCache(); }
function getJSON_(k, fb) {
  try { var r = P_().getProperty(k); return r ? JSON.parse(r) : fb; } catch (e) { return fb; }
}
function setJSON_(k, v) { P_().setProperty(k, JSON.stringify(v)); }
function ok_(o) { o = o || {}; o.ok = true; return o; }
function fail_(msg, code) { return { ok: false, error: String(msg || 'Error'), code: code || '' }; }
function tz_() { return Session.getScriptTimeZone(); }
function fmt_(d, f) { return Utilities.formatDate(d, tz_(), f); }
function withLock_(ms, fn) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(ms || 15000); } catch (e) { throw new Error('Server busy, dobara try karo'); }
  try { return fn(); } finally { try { lock.releaseLock(); } catch (e2) {} }
}
function AuthErr_(msg) { var e = new Error(msg); e.auth = true; return e; }

// Wraps every client-callable function so it ALWAYS returns {ok,...} and
// never throws to the browser (a thrown error used to show as a scary
// generic "failure" with no message).
function api_(token, needAdmin, fn) {
  try {
    var user = auth_(token, needAdmin);
    return fn(user);
  } catch (e) {
    if (e && e.auth) return fail_(e.message, 'AUTH');
    return fail_((e && e.message) || String(e));
  }
}

/* =========================================================================
 *  SETTINGS
 * ========================================================================= */
function settings_() {
  var s = getJSON_('PP_SETTINGS', {}) || {};
  if (!s.docPrefix) s.docPrefix = DEFAULT_DOC_PREFIX;
  if (!s.orderSheetId) s.orderSheetId = DEFAULT_ORDER_SHEET_ID;
  if (s.orderTab == null) s.orderTab = '';
  if (s.statusTab == null) s.statusTab = '';
  if (s.reshipFolderId == null) s.reshipFolderId = '';
  if (s.reshipSheetId == null) s.reshipSheetId = '';
  if (s.manifestDriveId == null) s.manifestDriveId = DEFAULT_MANIFEST_DRIVE_ID;   // '' = old place (storage / Courier Manifests)
  if (s.inventorySheetId == null) s.inventorySheetId = DEFAULT_INVENTORY_SHEET_ID;
  return s;
}
// Training videos: up to 5, each {t: title, u: https link}. Old setups had one trainingUrl.
var TRAINING_MAX_ = 5;
function trainings_(s) {
  if (Array.isArray(s.trainings)) return s.trainings;
  var u = s.trainingUrl == null ? DEFAULT_TRAINING_URL_ : s.trainingUrl;
  return u ? [{ t: 'Product guide video', u: u }] : [];
}
function publicSettings_() {
  var s = settings_();
  return { docPrefix: s.docPrefix, hasOrderSheet: !!s.orderSheetId, version: APP_VERSION, allowGallery: !!s.allowGallery,
    requireScan: !!s.requireScan, eans: s.eans || {}, trainingUrl: s.trainingUrl == null ? DEFAULT_TRAINING_URL_ : s.trainingUrl,
    trainings: trainings_(s),
    checklist: Array.isArray(s.checklist) ? s.checklist : DEFAULT_CHECKLIST_.slice(), catVer: P_().getProperty('PP_CAT_VER') || '0' };
}

/* =========================================================================
 *  DOC NUMBER — one canonical format everywhere
 *  "8138", "doc pi 8138", "DOC-PI8138", "DOCPI-8138", "pi-8138"  ->  DOC-PI-8138
 *  (Same logic is mirrored in Index.html.)
 * ========================================================================= */
function canonDoc_(raw, prefix) {
  prefix = (prefix || settings_().docPrefix || DEFAULT_DOC_PREFIX).toUpperCase();
  var s = String(raw == null ? '' : raw).toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  var m = s.match(/^(.*?)(\d+)$/);
  if (!m) return s.replace(/[^A-Z0-9-]/g, '');
  var letters = m[1].replace(/[^A-Z]/g, '');
  var digits = m[2].replace(/^0+(?=\d)/, '');
  var pfxLetters = prefix.replace(/[^A-Z]/g, '');
  if (!letters || letters === pfxLetters || pfxLetters.indexOf(letters) === 0 ||
      (pfxLetters.length > letters.length && pfxLetters.slice(-letters.length) === letters)) {
    return prefix + digits;
  }
  // A different series (e.g. DOC-SO-12): keep its letters, normalise hyphens.
  var groups = m[1].split(/[^A-Z]+/).filter(String);
  return groups.join('-') + '-' + digits;
}
function docRegex_(doc) {
  var m = String(doc).match(/^(.*?)(\d+)$/);
  if (!m) return '^\\s*' + String(doc).replace(/[^A-Z0-9]/gi, '') + '\\s*$';
  var groups = m[1].split(/[^A-Z]+/i).filter(String);
  return '^\\s*' + groups.join('[\\s-]*') + (groups.length ? '[\\s-]*' : '') + '0*' + m[2] + '\\s*$';
}

/* =========================================================================
 *  USERS + LOGIN
 * ========================================================================= */
var AVATAR_COLORS_ = ['#1FA38A', '#E07A5F', '#3D5A80', '#8E6CCF', '#D4A017', '#C2185B', '#00838F', '#6D4C41', '#2E7D32', '#5C6BC0'];

// Users live in Script Properties. One property holds max ~9 KB (~25 users),
// so the list is split over PP_USERS_0..N when it grows (50+ users fine).
// Every request checks the login, so the list is kept in the server cache for
// 2 min. saveUsers_ clears it at once, and every change reads the real list (usersRead_).
var USERS_TTL_ = 120;
function users_() {
  try { var hit = chunkGet_('users'); if (hit) return JSON.parse(hit) || []; } catch (e) {}
  var list = usersRead_();
  try { chunkPut_('users', JSON.stringify(list), USERS_TTL_); } catch (e) {}
  return list;
}
function usersRead_() {
  var P = P_(), n = parseInt(P.getProperty('PP_USERS_N') || '0', 10);
  if (!n) return getJSON_('PP_USERS', []) || [];
  var parts = [];
  for (var i = 0; i < n; i++) parts.push(P.getProperty('PP_USERS_' + i) || '');
  try { return JSON.parse(parts.join('')) || []; } catch (e) { return getJSON_('PP_USERS', []) || []; }
}
function saveUsers_(list) {
  try { C_().remove('users:n'); } catch (e) {}
  saveUsersProps_(list);
  try { C_().remove('users:n'); } catch (e) {}
}
function saveUsersProps_(list) {
  var P = P_(), str = JSON.stringify(list), CH = 8000;
  if (str.length <= CH) {
    P.setProperty('PP_USERS', str);
    var old = parseInt(P.getProperty('PP_USERS_N') || '0', 10);
    for (var j = 0; j < old; j++) P.deleteProperty('PP_USERS_' + j);
    P.deleteProperty('PP_USERS_N');
    return;
  }
  var n = Math.ceil(str.length / CH), oldN = parseInt(P.getProperty('PP_USERS_N') || '0', 10);
  for (var i = 0; i < n; i++) P.setProperty('PP_USERS_' + i, str.slice(i * CH, (i + 1) * CH));
  P.setProperty('PP_USERS_N', String(n));
  for (var k = n; k < oldN; k++) P.deleteProperty('PP_USERS_' + k);
  P.setProperty('PP_USERS', '[]'); // old single key no longer used
}
function publicUser_(u) {
  return { id: u.id, name: u.name, gender: u.gender || 'm', role: u.role || 'packer', color: u.color, active: u.active !== false,
    photo: P_().getProperty('PP_AV_' + u.id) || '' };
}
// Profile photo: a small (~120px) JPEG data URL, kept in Script Properties.
function saveAvatar_(id, dataUrl) {
  if (!dataUrl) { P_().deleteProperty('PP_AV_' + id); return; }
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(dataUrl)) throw new Error('Photo format sahi nahi');
  if (dataUrl.length > 8800) throw new Error('Photo bahut badi hai');
  P_().setProperty('PP_AV_' + id, dataUrl);
}
function setMyAvatar(token, dataUrl) {
  return api_(token, false, function (u) { saveAvatar_(u.id, dataUrl || ''); return ok_({ user: publicUser_(u) }); });
}
var SECRET_MEMO_ = '';
function secret_() {
  if (SECRET_MEMO_) return SECRET_MEMO_;
  var s = P_().getProperty('PP_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); P_().setProperty('PP_SECRET', s); }
  SECRET_MEMO_ = s;
  return s;
}
function hashPin_(pin, salt) {
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(d);
}
function sign_(body) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, secret_())).replace(/=+$/, '');
}
function makeToken_(u) {
  var body = Utilities.base64EncodeWebSafe(JSON.stringify({ u: u.id, v: u.tv || 0, e: Date.now() + TOKEN_DAYS * 864e5 })).replace(/=+$/, '');
  return body + '.' + sign_(body);
}
function auth_(token, needAdmin) {
  if (!token || typeof token !== 'string' || token.indexOf('.') < 0) throw AuthErr_('Please login again');
  var parts = token.split('.');
  if (sign_(parts[0]) !== parts[1]) throw AuthErr_('Session invalid — login again');
  var pl;
  try {
    var pad = parts[0] + '==='.slice((parts[0].length + 3) % 4);
    pl = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(pad)).getDataAsString());
  } catch (e) { throw AuthErr_('Session invalid — login again'); }
  if (!pl || pl.e < Date.now()) throw AuthErr_('Session expired — login again');
  var u = users_().filter(function (x) { return x.id === pl.u; })[0];
  if (!u || u.active === false) throw AuthErr_('User disabled — admin se baat karo');
  if ((u.tv || 0) !== (pl.v || 0)) throw AuthErr_('PIN changed — login again');
  if (needAdmin && u.role !== 'admin') throw AuthErr_('Sirf Admin ye kar sakta hai');
  return u;
}
function validPin_(pin) { return /^\d{4}$/.test(String(pin || '')); }
function cleanName_(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 40); }

// No login needed: what the login screen shows.
function getBoot() {
  try {
    var list = users_();
    // The user list is NOT sent: each person types their own name + PIN.
    return ok_({ hasUsers: list.length > 0, settings: publicSettings_() });
  } catch (e) { return fail_(e.message); }
}

function setupFirstAdmin(name, gender, pin) {
  try {
    return withLock_(15000, function () {
      if (usersRead_().length) return fail_('Admin pehle se bana hua hai — login karo');
      name = cleanName_(name);
      if (!name) return fail_('Naam likho');
      if (!validPin_(pin)) return fail_('PIN 4 digit ka hona chahiye');
      var salt = Utilities.getUuid();
      var u = { id: 'u' + Date.now().toString(36), name: name, gender: gender === 'f' ? 'f' : 'm', role: 'admin', inv: newInviteCode_(),
        salt: salt, pin: hashPin_(pin, salt), color: AVATAR_COLORS_[0], active: true, tv: 0, createdAt: Date.now() };
      saveUsers_([u]);
      return ok_({ token: makeToken_(u), user: publicUser_(u), settings: publicSettings_() });
    });
  } catch (e) { return fail_(e.message); }
}

function login(userId, pin) {
  try {
    var cache = C_(), fk = 'lf:' + userId;
    var fails = parseInt(cache.get(fk) || '0', 10);
    if (fails >= 5) return fail_('Bahut galat try — 1 minute baad try karo', 'LOCKED');
    var u = users_().filter(function (x) { return x.id === userId; })[0];
    if (!u || u.active === false) return fail_('User nahi mila');
    if (!u.pin || hashPin_(String(pin), u.salt) !== u.pin) {
      cache.put(fk, String(fails + 1), 60);
      return fail_('Galat PIN (' + (fails + 1) + '/5)', 'BADPIN');
    }
    cache.remove(fk);
    return ok_({ token: makeToken_(u), user: publicUser_(u), settings: publicSettings_() });
  } catch (e) { return fail_(e.message); }
}

function loginByName(name, pin) {
  try {
    var n = cleanName_(name).toLowerCase();
    if (!n) return fail_('Apna naam likho');
    var u = users_().filter(function (x) { return x.name.toLowerCase() === n; })[0];
    if (!u) return fail_('Is naam ka user nahi mila — Admin se add karwao', 'NOUSER');
    return login(u.id, pin);
  } catch (e) { return fail_(e.message); }
}

/* ---------- personal links (no login screen) ----------
 * Admin shares  https://<netlify-site>/?u=<code>  with each person once.
 * Opening it signs that phone in for a year. Regenerating the code
 * signs out every phone that used the old link. */
function newInviteCode_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 22); }
function adminInvite(token, userId, regenerate) {
  return api_(token, true, function () {
    return withLock_(15000, function () {
      var list = usersRead_();
      var u = list.filter(function (x) { return x.id === userId; })[0];
      if (!u) return fail_('User nahi mila');
      if (!u.inv || regenerate) {
        if (u.inv) u.tv = (u.tv || 0) + 1;
        u.inv = newInviteCode_();
        saveUsers_(list);
      }
      return ok_({ code: u.inv, user: publicUser_(u) });
    });
  });
}
function redeemInvite(code) {
  try {
    code = String(code || '').trim();
    if (code.length < 16) return fail_('Link galat hai', 'BADLINK');
    var u = users_().filter(function (x) { return x.inv === code; })[0];
    if (!u) return fail_('Ye link purana ya galat hai — Admin se naya link lo', 'BADLINK');
    if (u.active === false) return fail_('Aapka account band hai — Admin se baat karo', 'BADLINK');
    return ok_({ token: makeToken_(u), user: publicUser_(u), settings: publicSettings_() });
  } catch (e) { return fail_(e.message); }
}

function whoami(token) {
  return api_(token, false, function (u) { return ok_({ user: publicUser_(u), settings: publicSettings_() }); });
}

function changeMyPin(token, oldPin, newPin) {
  return api_(token, false, function (me) {
    if (!validPin_(newPin)) return fail_('Naya PIN 4 digit ka hona chahiye');
    return withLock_(15000, function () {
      var list = usersRead_();
      var u = list.filter(function (x) { return x.id === me.id; })[0];
      if (hashPin_(String(oldPin), u.salt) !== u.pin) return fail_('Purana PIN galat hai');
      u.salt = Utilities.getUuid(); u.pin = hashPin_(newPin, u.salt); u.tv = (u.tv || 0) + 1;
      saveUsers_(list);
      return ok_({ token: makeToken_(u) });
    });
  });
}

function adminListUsers(token) {
  return api_(token, true, function () { return ok_({ users: users_().map(publicUser_) }); });
}

// u = {id?, name, gender, role, pin?, active}
function adminSaveUser(token, data) {
  return api_(token, true, function (me) {
    return withLock_(15000, function () {
      var list = usersRead_();
      var name = cleanName_(data && data.name);
      if (!name) return fail_('Naam likho');
      var dup = list.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase() && x.id !== data.id; })[0];
      if (dup) return fail_('Is naam ka user pehle se hai');
      var u;
      if (data.id) {
        u = list.filter(function (x) { return x.id === data.id; })[0];
        if (!u) return fail_('User nahi mila');
      } else {
        if (data.pin && !validPin_(data.pin)) return fail_('PIN 4 digit ka hona chahiye');
        u = { id: 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1e3), tv: 0, createdAt: Date.now(), inv: newInviteCode_(),
          color: AVATAR_COLORS_[list.length % AVATAR_COLORS_.length] };
        list.push(u);
      }
      var newRole = data.role === 'admin' ? 'admin' : data.role === 'dispatch' ? 'dispatch' : data.role === 'auditor' ? 'auditor' : 'packer';
      var newActive = data.active !== false;
      if (u.id === me.id && (newRole !== 'admin' || !newActive)) return fail_('Aap khud ko admin se hata/disable nahi kar sakte');
      u.name = name;
      u.gender = data.gender === 'f' ? 'f' : 'm';
      u.role = newRole;
      if (u.active !== false && !newActive) u.tv = (u.tv || 0) + 1; // logs them out everywhere
      u.active = newActive;
      if (data.color && /^#[0-9A-Fa-f]{6}$/.test(data.color)) u.color = data.color;
      if (data.photo !== undefined && data.photo !== null) saveAvatar_(u.id, data.photo);
      if (data.pin) {
        if (!validPin_(data.pin)) return fail_('PIN 4 digit ka hona chahiye');
        u.salt = Utilities.getUuid(); u.pin = hashPin_(data.pin, u.salt); u.tv = (u.tv || 0) + 1;
      } else if (!u.pin) { u.salt = Utilities.getUuid(); u.pin = hashPin_(Utilities.getUuid(), u.salt); } // link-only user
      saveUsers_(list);
      return ok_({ users: list.map(publicUser_) });
    });
  });
}

function adminDeleteUser(token, id) {
  return api_(token, true, function (me) {
    if (id === me.id) return fail_('Aap khud ko delete nahi kar sakte');
    return withLock_(15000, function () {
      var list = usersRead_().filter(function (x) { return x.id !== id; });
      if (!list.some(function (x) { return x.role === 'admin' && x.active !== false; })) return fail_('Kam se kam ek admin chahiye');
      saveUsers_(list);
      P_().deleteProperty('PP_AV_' + id);
      return ok_({ users: list.map(publicUser_) });
    });
  });
}

/* =========================================================================
 *  STORAGE TARGETS (multi folder / multi account, auto failover)
 *
 *  kind 'folder' : a Drive folder this script can write to (this account,
 *                  or a Shared Drive). NOTE: a folder in someone else's
 *                  normal "My Drive" does NOT give extra space — files this
 *                  script creates are owned by (and count against) THIS
 *                  account. For a second 15 GB use kind 'relay'.
 *  kind 'relay'  : Relay.gs deployed as a web app from ANOTHER Google
 *                  account. Files are created by that account, so they use
 *                  that account's own 15 GB.
 *  status: 'active' (uploads go here) | 'standby' (next in line) | 'full' | 'off'
 * ========================================================================= */
function targets_() {
  var t = getJSON_('PP_TARGETS', null);
  if (!t || !t.length) {
    t = [{ id: 't1', label: 'PackProof Drive', kind: 'folder', folderId: DEFAULT_FOLDER_ID,
      manifestFolderId: '', status: 'active', addedAt: Date.now() }];
    setJSON_('PP_TARGETS', t);
  }
  // One-time move to the new PackProof folder: new uploads + manifests go there.
  var t1 = t.filter(function (x) { return x.id === 't1'; })[0];
  if (t1 && t1.folderId === OLD_FOLDER_ID) {
    t1.folderId = DEFAULT_FOLDER_ID; t1.manifestFolderId = ''; t1.label = 'PackProof Drive';
    setJSON_('PP_TARGETS', t);
  }
  return t;
}
function saveTargets_(t) { setJSON_('PP_TARGETS', t); }
function targetById_(id) { return targets_().filter(function (x) { return x.id === id; })[0] || null; }
function activeTarget_() {
  var t = targets_();
  return t.filter(function (x) { return x.status === 'active'; })[0] || null;
}
// Said once an hour at most, so a broken folder doesn't fill the event list.
function manifestFolderAlert_(err) {
  var c = C_();
  if (c.get('mfalert')) return;
  c.put('mfalert', '1', 3600);
  storageEvent_('Manifest folder me save nahi hua (' + String(err).slice(0, 120) + '). Manifest purani jagah (Storage > Courier Manifests) me save hua. Folder ko ' + myEmail_() + ' ke saath Editor share karo.');
}
function storageEvent_(msg) {
  var ev = getJSON_('PP_STORAGE_EVENTS', []) || [];
  ev.unshift({ at: fmt_(new Date(), 'dd MMM yyyy, HH:mm'), msg: msg });
  setJSON_('PP_STORAGE_EVENTS', ev.slice(0, 25));
}
// Called when a target reports "storage full". Moves to the next standby.
function markTargetFull_(id) {
  return withLock_(20000, function () {
    var list = targets_();
    var t = list.filter(function (x) { return x.id === id; })[0];
    if (!t || t.status !== 'active') return; // someone else already switched
    t.status = 'full';
    var next = list.filter(function (x) { return x.status === 'standby'; })[0];
    if (next) next.status = 'active';
    saveTargets_(list);
    storageEvent_('"' + t.label + '" full ho gaya' + (next ? ' → ab uploads "' + next.label + '" me ja rahe hain' : ' — koi standby storage nahi hai!'));
  });
}
function isQuotaErr_(e) {
  if (e && e.quota) return true;
  var m = String((e && e.message) || e || '');
  return /storage quota|quota has been exceeded|storageQuotaExceeded|insufficient.{0,20}storage|drive storage|storage (is )?full|exceeded your storage/i.test(m);
}
function myEmail_() { try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; } }
function myQuota_() {
  var c = C_(), k = 'quota:me';
  var hit = c.get(k);
  if (hit) return JSON.parse(hit);
  var q = { used: 0, limit: 0 };
  try { q.used = DriveApp.getStorageUsed(); q.limit = DriveApp.getStorageLimit(); } catch (e) {}
  c.put(k, JSON.stringify(q), 600);
  return q;
}
// Folder targets in this account's own Drive share this account's quota.
function targetNearlyFull_(t) {
  if (t.kind !== 'folder' || t.sharedDrive) return false;
  var q = myQuota_();
  return q.limit > 0 && q.used / q.limit > 0.99;
}

function extractDriveId_(s) {
  s = String(s || '').trim();
  var m = s.match(/\/folders\/([-\w]{20,})/) || s.match(/[?&]id=([-\w]{20,})/) || s.match(/\/d\/([-\w]{20,})/) || s.match(/^([-\w]{20,})$/);
  return m ? m[1] : '';
}

/* ---------- path resolution inside a folder target (cached) ---------- */
function shareFolder_(f) { try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {} }

// Atomic get-or-create of a child folder. Fast path needs no lock; creation
// or duplicate-merge is serialised so parallel uploads never make two copies.
function getOrCreateChild_(parent, name, share) {
  var it = parent.getFoldersByName(name);
  var first = it.hasNext() ? it.next() : null;
  if (first && !it.hasNext()) return first;
  return withLock_(20000, function () {
    var it2 = parent.getFoldersByName(name);
    var canon = it2.hasNext() ? it2.next() : null;
    if (!canon) { canon = parent.createFolder(name); if (share) shareFolder_(canon); return canon; }
    while (it2.hasNext()) mergeFolderInto_(it2.next(), canon);
    return canon;
  });
}
function findChild_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : null;
}
function mergeFolderInto_(extra, canon) {
  try {
    var ef = extra.getFiles();
    while (ef.hasNext()) { try { ef.next().moveTo(canon); } catch (me) {} }
    var sub = extra.getFolders();
    while (sub.hasNext()) { try { sub.next().moveTo(canon); } catch (me2) {} }
    extra.setTrashed(true);
  } catch (e) {}
}
// pathSpec = { base: 'root'|'manifest', parts: [...] }
function resolveFolder_(t, spec, create) {
  var key = 'fp:' + t.id + ':' + t.folderId + ':' + spec.base + ':' + spec.parts.join('/');
  var cache = C_();
  var hit = cache.get(key);
  if (hit) {
    try { var f = DriveApp.getFolderById(hit); if (!f.isTrashed()) return f; } catch (e) {}
    cache.remove(key);
  }
  var cur;
  if (spec.base === 'manifest' && t.manifestFolderId) {
    cur = DriveApp.getFolderById(t.manifestFolderId);
  } else {
    cur = DriveApp.getFolderById(t.folderId);
    if (spec.base === 'manifest') cur = create ? getOrCreateChild_(cur, 'Courier Manifests', false) : findChild_(cur, 'Courier Manifests');
    if (spec.base === 'reship') cur = create ? getOrCreateChild_(cur, 'Reship', false) : findChild_(cur, 'Reship');
  }
  for (var i = 0; i < spec.parts.length && cur; i++) {
    cur = create ? getOrCreateChild_(cur, spec.parts[i], true) : findChild_(cur, spec.parts[i]);
  }
  if (cur) cache.put(key, cur.getId(), 21600);
  return cur;
}

/* ---------- relay calls ---------- */
function relay_(t, payload) {
  payload.key = t.key;
  var res = UrlFetchApp.fetch(t.url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload),
    muteHttpExceptions: true, followRedirects: true
  });
  var txt = res.getContentText();
  var r;
  try { r = JSON.parse(txt); } catch (e) {
    throw new Error('Relay ne sahi jawab nahi diya (HTTP ' + res.getResponseCode() + '). Relay deployment "Anyone" access ke saath hai?');
  }
  if (!r.ok) {
    var err = new Error(r.error || 'Relay error');
    if (r.code === 'QUOTA') err.quota = true;
    throw err;
  }
  return r;
}

/* ---------- generic target operations ---------- */
function T_save_(t, spec, filename, mime, b64, replace, desc) {
  if (t.kind === 'relay') {
    var r = relay_(t, { action: 'save', base: spec.base, path: spec.parts, filename: filename, mime: mime, b64: b64, replace: !!replace, desc: desc || '' });
    return { id: r.id, url: r.url, name: r.name, replaced: !!r.replaced, folderUrl: r.folderUrl };
  }
  var fold = resolveFolder_(t, spec, true);
  var replaced = false;
  if (replace) {
    var dupes = fold.getFilesByName(filename);
    while (dupes.hasNext()) { try { dupes.next().setTrashed(true); replaced = true; } catch (e) {} }
  }
  var file = fold.createFile(Utilities.newBlob(Utilities.base64Decode(b64), mime, filename));
  if (desc) { try { file.setDescription(desc); } catch (e) {} }
  return { id: file.getId(), url: 'https://drive.google.com/file/d/' + file.getId() + '/view', name: filename,
    replaced: replaced, folderUrl: 'https://drive.google.com/drive/folders/' + fold.getId() };
}
// Read-only listing of a doc folder on one target. Returns null if no folder.
function T_list_(t, spec) {
  if (t.kind === 'relay') {
    try { var r = relay_(t, { action: 'list', base: spec.base, path: spec.parts }); return r.found ? r : null; }
    catch (e) { return null; }
  }
  var fold = resolveFolder_(t, spec, false);
  if (!fold) return null;
  var out = [], it = fold.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    out.push({ id: f.getId(), name: f.getName(), mime: f.getMimeType(), desc: f.getDescription() || '',
      url: 'https://drive.google.com/file/d/' + f.getId() + '/view',
      thumb: 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w400', created: f.getDateCreated().getTime() });
  }
  return { found: true, files: out, folderId: fold.getId(), folderUrl: 'https://drive.google.com/drive/folders/' + fold.getId() };
}
function T_images_(t, spec) {
  if (t.kind === 'relay') {
    try { return relay_(t, { action: 'images', base: spec.base, path: spec.parts }).images || []; } catch (e) { return []; }
  }
  var fold = resolveFolder_(t, spec, false);
  if (!fold) return [];
  var out = [], it = fold.getFiles();
  while (it.hasNext()) {
    var f = it.next(), mime = f.getMimeType();
    if (!/^image\//.test(mime) || /-ITEMS/.test(f.getName())) continue;
    try { out.push({ name: f.getName(), mime: mime, dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(f.getBlob().getBytes()) }); } catch (e) {}
  }
  return out;
}
function T_usage_(t) {
  if (t.kind === 'relay') {
    var c = C_(), k = 'quota:' + t.id, hit = c.get(k);
    if (hit) return JSON.parse(hit);
    var q = { used: 0, limit: 0, email: '', error: '' };
    try { var r = relay_(t, { action: 'ping' }); q.used = r.used; q.limit = r.limit; q.email = r.email; }
    catch (e) { q.error = e.message; }
    c.put(k, JSON.stringify(q), 600);
    return q;
  }
  var mq = myQuota_();
  return { used: t.sharedDrive ? 0 : mq.used, limit: t.sharedDrive ? 0 : mq.limit, email: t.sharedDrive ? 'Shared Drive' : myEmail_(), shared: !!t.sharedDrive };
}
function docSpec_(doc) { return { base: 'root', parts: [doc] }; }
// Checklist photo: "CHECKLIST" (pack flow) or "Checklist_<name>_<time>" (Photo tab).
function isChecklistFile_(f) { return f && /^checklist/i.test(String(f.name || '')); }
function isProofFile_(f) {
  return f && /^image\//.test(f.mime || 'image/') && !/-ITEMS$/.test(f.name) && !/-ITEMS-SUMMARY$/.test(f.name);
}

// Save with automatic failover to the next storage when one is full.
function saveWithFailover_(specFn, filename, mime, b64, replace, desc) {
  var tried = {};
  for (var i = 0; i < 6; i++) {
    var t = activeTarget_();
    if (!t) return fail_('Storage full! Admin ko Settings > Storage me nayi storage add karni hogi.', 'STORAGE_FULL');
    if (tried[t.id]) return fail_('Storage error, thodi der baad try karo');
    tried[t.id] = 1;
    if (targetNearlyFull_(t)) { markTargetFull_(t.id); continue; }
    try {
      var r = T_save_(t, specFn(t), filename, mime, b64, replace, desc);
      r.target = t.label; r.targetId = t.id;
      return ok_(r);
    } catch (e) {
      if (isQuotaErr_(e)) { C_().remove('quota:me'); markTargetFull_(t.id); continue; }
      throw e;
    }
  }
  return fail_('Storage full! Admin ko nayi storage add karni hogi.', 'STORAGE_FULL');
}

/* =========================================================================
 *  UPLOAD  (box / checklist / custom photo, or courier manifest)
 *  d = { jobId, kind:'doc'|'manifest', doc, filename, type, b64, mime,
 *        courier, dateStr, party }
 * ========================================================================= */
function uploadPhoto(token, d) {
  return api_(token, false, function (u) {
    if (!d || !d.b64) return fail_('Photo data nahi mila');
    var cache = C_();
    // Idempotent: a retry of the SAME job (lost response on bad network)
    // returns the first result instead of creating a duplicate file.
    if (d.jobId) {
      var prev = cache.get('job:' + d.jobId);
      if (prev) return JSON.parse(prev);
    }
    var mime = d.mime || 'image/jpeg';
    var res;
    if (d.kind === 'manifest') {
      var courier = String(d.courier || '').trim();
      if (!courier) return fail_('Courier select karo');
      var dateLbl = resolveManifestDate_(d.dateStr);
      var mName = String(d.filename || ('Manifest-' + fmt_(new Date(), 'HHmmss'))).slice(0, 80);
      res = null;
      var mfId = settings_().manifestDriveId;
      if (mfId) {
        // The manifest folder: date / courier inside it.
        try {
          var mr = T_save_({ id: 'manifest', kind: 'folder', folderId: mfId }, { base: 'root', parts: [dateLbl, courier] }, mName, mime, d.b64, true, '');
          mr.target = 'Manifest folder'; mr.targetId = 'manifest';
          res = ok_(mr);
        } catch (e) {
          // Folder not shared / deleted / full: save in the old place so nothing is lost, and tell the admin.
          manifestFolderAlert_((e && e.message) || String(e));
        }
      }
      if (!res) res = saveWithFailover_(function () { return { base: 'manifest', parts: [dateLbl, courier] }; }, mName, mime, d.b64, true, '');
      if (res.ok) {
        try { bumpManifestStats_(courier, u.id); } catch (e) {}
        try { logManifestRow_(courier, u.name, res.url, dateLbl); } catch (e) {}
      }
    } else if (d.kind === 'reship') {
      var rdoc = canonDoc_(d.doc);
      if (!rdoc) return fail_('Doc number galat hai');
      var rname = String(d.filename || 'RESHIP').replace(/[\\\/]/g, '-').slice(0, 100);
      var rparts = [rdoc, resolveManifestDate_(d.dateStr)];
      var rdesc = JSON.stringify({ by: u.name, at: fmt_(new Date(), 'dd-MM-yyyy HH:mm'), type: 'reship', reshipId: d.reshipId || '', party: d.party || '' });
      res = null;
      var rsId = settings_().reshipFolderId;
      if (rsId) {
        try {
          var rr = T_save_({ id: 'reship', kind: 'folder', folderId: rsId }, { base: 'root', parts: rparts }, rname, mime, d.b64, true, rdesc);
          rr.target = 'Reship folder'; rr.targetId = 'reship';
          res = ok_(rr);
        } catch (e) { if (!isQuotaErr_(e)) throw e; }
      }
      // No reship folder set (or it is full): "Reship" folder inside the active storage.
      if (!res) res = saveWithFailover_(function () { return { base: 'reship', parts: rparts }; }, rname, mime, d.b64, true, rdesc);
      if (res.ok) res.doc = rdoc;
    } else {
      var doc = canonDoc_(d.doc);
      if (!doc) return fail_('Doc number galat hai');
      var fname = String(d.filename || 'PHOTO').replace(/[\\\/]/g, '-').slice(0, 100);
      var replace = d.type === 'box' || d.type === 'summary'; // newest summary replaces the old one
      var desc = JSON.stringify({ by: u.name, at: fmt_(new Date(), 'dd-MM-yyyy HH:mm'), type: d.type || '', party: d.party || '' });
      res = saveWithFailover_(function () { return docSpec_(doc); }, fname, mime, d.b64, replace, desc);
      if (res.ok) {
        res.doc = doc;
        cache.remove('cnt:' + doc);
        try { if (!res.replaced && d.type !== 'summary') bumpStats_(d.type, doc, u.id); } catch (e) {}
      }
    }
    if (res.ok) {
      cache.put('own:' + res.id, u.id, 21600);
      if (d.jobId) cache.put('job:' + d.jobId, JSON.stringify(res), 21600);
    }
    return res;
  });
}

function resolveManifestDate_(raw) {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    var p = raw.split('-'), y = +p[0], m = +p[1], dd = +p[2];
    var dt = new Date(y, m - 1, dd);
    if (dt.getFullYear() === y && dt.getMonth() + 1 === m && dt.getDate() === dd) return fmt_(dt, 'dd-MM-yyyy');
  }
  return fmt_(new Date(), 'dd-MM-yyyy');
}

// Cancel a just-uploaded wrong photo: allowed for the uploader (within 6h)
// or any admin.
function deleteFile(token, fileId, targetId) {
  return api_(token, false, function (u) {
    var owner = C_().get('own:' + fileId);
    if (u.role !== 'admin' && owner !== u.id) return fail_('Ye photo sirf Admin delete kar sakta hai');
    var t = targetId ? targetById_(targetId) : null;
    if (t && t.kind === 'relay') { relay_(t, { action: 'del', fileId: fileId }); return ok_(); }
    DriveApp.getFileById(fileId).setTrashed(true);
    return ok_();
  });
}

/* =========================================================================
 *  ORDER SHEET LOOKUP  (Name · DOC No. · Product · SKU · Qty)
 * ========================================================================= */
function normHead_(h) { return String(h == null ? '' : h).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function findCol_(heads, tests) {
  for (var i = 0; i < heads.length; i++) for (var j = 0; j < tests.length; j++) if (tests[j].test(heads[i])) return i;
  return -1;
}
function orderMeta_(ss) {
  var s = settings_();
  var key = 'ordmeta:' + s.orderSheetId + ':' + s.orderTab + ':' + s.statusTab;
  var hit = C_().get(key);
  if (hit) return JSON.parse(hit);
  var meta = { data: null, status: null };
  ss.getSheets().forEach(function (sh) {
    var lc = Math.min(sh.getLastColumn(), 40);
    if (lc < 2) return;
    var heads = sh.getRange(1, 1, 1, lc).getValues()[0].map(normHead_);
    var name = sh.getName();
    var docC = findCol_(heads, [/^DOCNO/, /^DOCNUMBER/, /^DOC$/]);
    if (docC < 0) return;
    var skuC = findCol_(heads, [/^SKU/]);
    var qtyC = findCol_(heads, [/^QTY/, /^QUANTITY/]);
    var isData = s.orderTab ? name.trim() === s.orderTab.trim() : (skuC >= 0 && qtyC >= 0);
    if (isData && !meta.data) {
      meta.data = { name: name, doc: docC, sku: skuC, qty: qtyC,
        party: findCol_(heads, [/^NAME$/, /^PARTY/, /^CUSTOMER/, /NAME$/]),
        product: findCol_(heads, [/^PRODUCT/, /^ITEM/, /^DESCRIPTION/]),
        date: findCol_(heads, [/^DATE$/]), time: findCol_(heads, [/^TIME$/]) };
      return;
    }
    var boxC = findCol_(heads, [/^TOTALBOX/, /^BOXES?$/, /^NOOFBOX/]);
    var isStatus = s.statusTab ? name.trim() === s.statusTab.trim() : boxC >= 0;
    if (isStatus && !meta.status) {
      meta.status = { name: name, doc: docC, boxes: boxC,
        dispatch: findCol_(heads, [/^DISPATCH$/, /^COURIER/]),
        packing: findCol_(heads, [/^PACKING/]),
        dispatchDate: findCol_(heads, [/^DAYDIS/, /^DISPATCHDATE/]),
        party: findCol_(heads, [/^NAME$/, /^PARTY/]) };
    }
  });
  C_().put(key, JSON.stringify(meta), 3600);
  return meta;
}
function cellStr_(v, isDate) {
  if (v instanceof Date) return fmt_(v, isDate === 'time' ? 'HH:mm' : 'dd-MM-yyyy');
  return v == null ? '' : String(v).trim();
}
function rowsForDoc_(sh, docCol, doc) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var found = sh.getRange(2, docCol + 1, last - 1, 1)
    .createTextFinder(docRegex_(doc)).useRegularExpression(true).matchCase(false).findAll();
  if (!found.length) return [];
  var rowsIdx = found.map(function (r) { return r.getRow(); });
  var min = Math.min.apply(null, rowsIdx), max = Math.max.apply(null, rowsIdx);
  var lc = sh.getLastColumn();
  var out = [];
  if (max - min < 600) {
    var block = sh.getRange(min, 1, max - min + 1, lc).getValues();
    rowsIdx.forEach(function (r) { out.push(block[r - min]); });
  } else {
    rowsIdx.forEach(function (r) { out.push(sh.getRange(r, 1, 1, lc).getValues()[0]); });
  }
  return out;
}
function orderInfo_(docRaw) {
  var doc = canonDoc_(docRaw);
  if (!doc) return { found: false, doc: '' };
  var cache = C_(), key = 'ord3:' + doc;
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var s = settings_();
  if (!s.orderSheetId) return { found: false, doc: doc, noSheet: true };
  var ss = SpreadsheetApp.openById(s.orderSheetId);
  var meta = orderMeta_(ss);
  var res = { found: false, doc: doc, party: '', date: '', time: '', items: [], totalQty: 0, status: null };
  if (meta.data) {
    var m = meta.data, sh = ss.getSheetByName(m.name);
    var rows = sh ? rowsForDoc_(sh, m.doc, doc) : [];
    rows.forEach(function (r) {
      if (canonDoc_(r[m.doc]) !== doc) return;
      res.found = true;
      if (!res.party && m.party >= 0) res.party = cellStr_(r[m.party]);
      if (!res.date && m.date >= 0) res.date = cellStr_(r[m.date]);
      if (!res.time && m.time >= 0) res.time = cellStr_(r[m.time], 'time');
      var qty = m.qty >= 0 ? parseFloat(r[m.qty]) : NaN;
      var item = { product: m.product >= 0 ? cellStr_(r[m.product]) : '', sku: m.sku >= 0 ? cellStr_(r[m.sku]) : '', qty: isNaN(qty) ? 0 : qty };
      if (!item.product && !item.sku) return;
      res.items.push(item);
      res.totalQty += item.qty;
    });
  }
  if (meta.status) {
    try {
      var ms = meta.status, sh2 = ss.getSheetByName(ms.name);
      var rows2 = sh2 ? rowsForDoc_(sh2, ms.doc, doc) : [];
      var r2 = rows2.filter(function (r) { return canonDoc_(r[ms.doc]) === doc; }).pop();
      if (r2) {
        res.status = {
          boxes: ms.boxes >= 0 ? (parseInt(r2[ms.boxes], 10) || 0) : 0,
          dispatch: ms.dispatch >= 0 ? cellStr_(r2[ms.dispatch]) : '',
          packing: ms.packing >= 0 ? cellStr_(r2[ms.packing]) : '',
          dispatchDate: ms.dispatchDate >= 0 ? cellStr_(r2[ms.dispatchDate]) : ''
        };
        if (!res.party && ms.party >= 0) res.party = cellStr_(r2[ms.party]);
        res.found = true;
      }
    } catch (e) {}
  }
  var json = JSON.stringify(res);
  if (json.length < 90000) cache.put(key, json, res.found ? 300 : 60);
  return res;
}

function getOrderInfo(token, docRaw) {
  return api_(token, false, function () {
    var info = orderInfo_(docRaw);
    // How many proof photos already exist for this doc (any device).
    info.uploaded = countDocPhotos_(info.doc);
    return ok_({ info: info });
  });
}

// Recent docs + party names so the app can suggest while typing (and work
// offline from its local copy).
function getOrderIndex(token) {
  return api_(token, false, function () {
    var s = settings_();
    var hit = C_().get('ordidx:' + s.orderSheetId);
    if (hit) return ok_({ list: JSON.parse(hit) });
    if (!s.orderSheetId) return ok_({ list: [] });
    var ss = SpreadsheetApp.openById(s.orderSheetId);
    var meta = orderMeta_(ss);
    if (!meta.data) return ok_({ list: [] });
    var m = meta.data, sh = ss.getSheetByName(m.name);
    var last = sh.getLastRow();
    if (last < 2) return ok_({ list: [] });
    var start = Math.max(2, last - 9000);
    var lc = Math.max(m.doc, m.party, m.date) + 1;
    var vals = sh.getRange(start, 1, last - start + 1, lc).getValues();
    var seen = {}, list = [];
    for (var i = vals.length - 1; i >= 0 && list.length < 900; i--) {
      var d = canonDoc_(vals[i][m.doc]);
      if (!d || seen[d]) continue;
      seen[d] = 1;
      list.push({ d: d, p: m.party >= 0 ? cellStr_(vals[i][m.party]).slice(0, 40) : '', t: m.date >= 0 ? cellStr_(vals[i][m.date]) : '' });
    }
    var json = JSON.stringify(list);
    if (json.length < 95000) C_().put('ordidx:' + s.orderSheetId, json, 300);
    return ok_({ list: list });
  });
}

/* =========================================================================
 *  DOC FOLDER HELPERS ACROSS ALL TARGETS
 * ========================================================================= */
function listDocAll_(doc) {
  var out = { files: [], folderUrl: '', targets: [] };
  targets_().forEach(function (t) {
    if (t.status === 'off') return;
    try {
      var r = T_list_(t, docSpec_(doc));
      if (r && r.found) {
        (r.files || []).forEach(function (f) { f.targetId = t.id; out.files.push(f); });
        if (!out.folderUrl || t.status === 'active') out.folderUrl = r.folderUrl;
        out.targets.push(t.label);
      }
    } catch (e) {}
  });
  return out;
}
function countDocPhotos_(doc) {
  if (!doc) return { count: 0, boxes: [] };
  var cache = C_(), key = 'cnt:' + doc;
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var all = listDocAll_(doc);
  var boxes = [], n = 0, ck = 0;
  all.files.forEach(function (f) {
    if (!isProofFile_(f)) return;
    n++;
    var m = f.name.match(/^BOX-(\d+)$/i);
    if (m) boxes.push(parseInt(m[1], 10));
    if (isChecklistFile_(f)) ck++;
  });
  boxes.sort(function (a, b) { return a - b; });
  var res = { count: n, boxes: boxes, folderUrl: all.folderUrl, checklist: ck };
  cache.put(key, JSON.stringify(res), 45);
  return res;
}

/* =========================================================================
 *  UPLOAD LOG SHEET  (one row per Doc)
 *  Columns kept compatible with the old sheet: A Date&Time, B Packer,
 *  C Doc Number, D Photos, E Folder Link, F Party Name, G Storage
 * ========================================================================= */
var LOG_HEAD_ = ['Date & Time', 'Packer', 'Doc Number', 'Photos', 'Drive Folder Link', 'Party Name', 'Storage', 'Checklist'];
// Google Sheets allows 10 million cells per file. After years of packing the log book
// would fill up and every write would fail, so once a day we check its size and start a
// new log book before it gets close (old one stays in Drive, listed in PP_LOG_OLD).
var LOG_MAX_CELLS_ = 7000000, LOG_MAX_ROWS_ = 300000;
function logRotateIfFull_(ss) {
  var c = C_(), key = 'logchk:' + fmt_(new Date(), 'yyyyMMdd');
  if (c.get(key)) return ss;
  c.put(key, '1', 21600);
  try {
    var cells = 0, rows = 0;
    ss.getSheets().forEach(function (sh) { cells += sh.getMaxRows() * sh.getMaxColumns(); rows = Math.max(rows, sh.getLastRow()); });
    if (cells < LOG_MAX_CELLS_ && rows < LOG_MAX_ROWS_) return ss;
    return withLock_(20000, function () {
      var P = P_(), cur = P.getProperty('PP_LOG_SHEET_ID');
      if (cur !== ss.getId()) return SpreadsheetApp.openById(cur);   // someone else rotated already
      var old = getJSON_('PP_LOG_OLD', []) || [];
      old.push({ id: cur, until: fmt_(new Date(), 'dd-MM-yyyy') });
      var n = SpreadsheetApp.create('PackProof Upload Log ' + (old.length + 1) + ' (from ' + fmt_(new Date(), 'MMM yyyy') + ')');
      try { DriveApp.getFileById(n.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.EDIT); } catch (e) {}
      P.setProperty('PP_LOG_OLD', JSON.stringify(old.slice(-50)));
      P.setProperty('PP_LOG_ROT_AT', String(Date.now()));
      P.setProperty('PP_LOG_SHEET_ID', n.getId());
      return n;
    });
  } catch (e) { return ss; }
}
// The log book used before the last rotation (only for 10 days after it, for the "no photo" check).
function prevLogBook_() {
  var at = parseInt(P_().getProperty('PP_LOG_ROT_AT') || '0', 10);
  if (!at || Date.now() - at > 10 * 864e5) return null;
  var old = getJSON_('PP_LOG_OLD', []) || [];
  try { return old.length ? SpreadsheetApp.openById(old[old.length - 1].id) : null; } catch (e) { return null; }
}
function getLogSheet_() {
  var props = P_();
  var id = props.getProperty('PP_LOG_SHEET_ID');
  var ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (ss) ss = logRotateIfFull_(ss);
  if (!ss) {
    ss = withLock_(20000, function () {
      var id2 = props.getProperty('PP_LOG_SHEET_ID');
      if (id2) { try { return SpreadsheetApp.openById(id2); } catch (e) {} }
      var n = SpreadsheetApp.create('PackProof Upload Log');
      props.setProperty('PP_LOG_SHEET_ID', n.getId());
      try { DriveApp.getFileById(n.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.EDIT); } catch (e) {}
      return n;
    });
  }
  var sh = ss.getSheetByName('Uploads') || ss.getSheets()[0];
  if (sh.getName() !== 'Uploads' && sh.getLastRow() === 0) sh.setName('Uploads');
  if (sh.getLastColumn() < LOG_HEAD_.length || sh.getRange(1, 6).getValue() !== 'Party Name') {
    sh.getRange(1, 1, 1, LOG_HEAD_.length).setValues([LOG_HEAD_]).setFontWeight('bold');
    sh.setFrozenRows(1);
    try { sh.setColumnWidth(1, 150); sh.setColumnWidth(5, 330); sh.setColumnWidth(6, 200); } catch (e) {}
  }
  return ss;
}
function logDoc(token, docRaw, party) {
  return api_(token, false, function (u) {
    var doc = canonDoc_(docRaw);
    if (!doc) return fail_('No doc');
    C_().remove('cnt:' + doc);
    ['1', '7', '30', '3650'].forEach(function (k) { C_().remove('ov3:' + k); });
    var cnt = countDocPhotos_(doc);
    if (!party) { try { party = orderInfo_(doc).party; } catch (e) {} }
    var at = activeTarget_();
    var sh = getLogSheet_().getSheetByName('Uploads');
    var row = [new Date(), u.name, doc, cnt.count, cnt.folderUrl || '', party || '', at ? at.label : '', cnt.checklist ? 'Yes' : 'No'];
    // Find the DOC's row OUTSIDE the lock (the slow part), so packers don't wait in line.
    var seen = sh.getLastRow(), rowIdx = logRowOf_(sh, doc, seen);
    if (rowIdx > 0) sh.getRange(rowIdx, 1, 1, row.length).setValues([row]);   // same DOC again: update its row
    else withLock_(20000, function () {
      // Inside the lock only look at rows added after our search, then append.
      var last = sh.getLastRow(), r2 = -1;
      if (last > seen) {
        var f = sh.getRange(seen + 1, 3, last - seen, 1).createTextFinder(doc).matchEntireCell(true).findNext();
        if (f) r2 = f.getRow();
      }
      if (r2 > 0) sh.getRange(r2, 1, 1, row.length).setValues([row]);
      else { sh.appendRow(row); r2 = sh.getLastRow(); }
      try { C_().put('lrow:' + doc, String(r2), 21600); } catch (e) {}
    });
    if (cnt.count > 0 && cnt.checklist) clearNoPhoto_(doc);
    // A DOC is complete only with its checklist photo; photos are saved either way.
    return ok_({ count: cnt.count, checklist: !!cnt.checklist });
  });
}
// Row of a DOC in the Uploads tab: remembered in cache (checked before use), else searched.
function logRowOf_(sh, doc, last) {
  if (last < 2) return -1;
  try {
    var r = parseInt(C_().get('lrow:' + doc) || '0', 10);
    if (r >= 2 && r <= last && canonDoc_(sh.getRange(r, 3).getValue()) === doc) return r;
  } catch (e) {}
  var f = sh.getRange(2, 3, last - 1, 1).createTextFinder(doc).matchEntireCell(true).findNext();
  var row = f ? f.getRow() : -1;
  if (row > 0) { try { C_().put('lrow:' + doc, String(row), 21600); } catch (e) {} }
  return row;
}
function getLogSheetUrl(token) {
  return api_(token, false, function () { return ok_({ url: getLogSheet_().getUrl() }); });
}

/* ---------- home counters (shared across all phones) ---------- */
// Per-user counters live in their own property so the team blob stays small.
function userStats_(uid, today) {
  var us = getJSON_('PP_USTATS_' + uid, null) || { total: 0, manifests: 0 };
  if (!us.today || us.today.date !== today) us.today = { date: today, boxes: 0, other: 0, orders: {}, manifests: 0 };
  return us;
}
function bumpStats_(type, doc, uid) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return;
  try {
    var s = getJSON_('PP_STATS', null) || { totalFiles: 0, checklists: 0, today: { date: '', boxes: 0, orders: {} } };
    var today = fmt_(new Date(), 'yyyy-MM-dd');
    if (!s.today || s.today.date !== today) s.today = { date: today, boxes: 0, orders: {} };
    s.totalFiles = (s.totalFiles || 0) + 1;
    if (type === 'box') { s.today.boxes = (s.today.boxes || 0) + 1; s.today.orders[doc] = 1; }
    else s.checklists = (s.checklists || 0) + 1;
    if (uid) {
      var us = userStats_(uid, today);
      us.total = (us.total || 0) + 1;
      if (type === 'box') { us.today.boxes++; us.today.orders[doc] = 1; } else us.today.other++;
      var ok2 = Object.keys(us.today.orders); if (ok2.length > 200) { var t2 = {}; ok2.slice(-200).forEach(function (k) { t2[k] = 1; }); us.today.orders = t2; }
      setJSON_('PP_USTATS_' + uid, us);
    }
    var keys = Object.keys(s.today.orders);
    if (keys.length > 300) { var t = {}; keys.slice(-300).forEach(function (k) { t[k] = 1; }); s.today.orders = t; }
    setJSON_('PP_STATS', s);
  } finally { lock.releaseLock(); }
}
function getHomeStats(token) {
  return api_(token, false, function (u) {
    var s = getJSON_('PP_STATS', null);
    var m = getJSON_('PP_MANIFEST_STATS', null);
    var today = fmt_(new Date(), 'yyyy-MM-dd');
    var r = { totalFiles: 0, checklists: 0, todayBoxes: 0, todayOrders: 0, totalManifests: 0, totalCouriers: 0, todayManifests: 0 };
    if (s) {
      r.totalFiles = s.totalFiles || 0; r.checklists = s.checklists || 0;
      if (s.today && s.today.date === today) { r.todayBoxes = s.today.boxes || 0; r.todayOrders = Object.keys(s.today.orders || {}).length; }
    }
    if (m) {
      r.totalManifests = m.totalManifests || 0; r.totalCouriers = Object.keys(m.couriers || {}).length;
      if (m.today && m.today.date === today) r.todayManifests = m.today.count || 0;
    }
    var at = activeTarget_();
    r.storage = at ? at.label : 'NONE';
    r.storageFull = !at;
    var us = userStats_(u.id, today);
    r.me = { todayBoxes: us.today.boxes, todayOrders: Object.keys(us.today.orders || {}).length, todayOther: us.today.other,
      todayManifests: us.today.manifests || 0, total: us.total || 0, manifests: us.manifests || 0 };
    r.isAdmin = u.role === 'admin';
    return ok_(r);
  });
}

/* =========================================================================
 *  MANIFEST: stats + log sheet + courier list
 * ========================================================================= */
function bumpManifestStats_(courier, uid) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(4000)) return;
  try {
    var s = getJSON_('PP_MANIFEST_STATS', null) || { totalManifests: 0, couriers: {}, today: { date: '', count: 0 } };
    var today = fmt_(new Date(), 'yyyy-MM-dd');
    if (!s.today || s.today.date !== today) s.today = { date: today, count: 0, byCourier: {} };
    s.totalManifests = (s.totalManifests || 0) + 1;
    s.today.count = (s.today.count || 0) + 1;
    s.today.byCourier = s.today.byCourier || {};
    if (courier) { s.couriers[courier] = 1; s.today.byCourier[courier] = (s.today.byCourier[courier] || 0) + 1; }
    if (uid) { var us = userStats_(uid, today); us.manifests = (us.manifests || 0) + 1; us.today.manifests = (us.today.manifests || 0) + 1; setJSON_('PP_USTATS_' + uid, us); }
    setJSON_('PP_MANIFEST_STATS', s);
  } finally { lock.releaseLock(); }
}
function getManifestLogSheet_() {
  var props = P_();
  var id = props.getProperty('PP_MANIFEST_LOG_SHEET_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  return withLock_(20000, function () {
    var id2 = props.getProperty('PP_MANIFEST_LOG_SHEET_ID');
    if (id2) { try { return SpreadsheetApp.openById(id2); } catch (e) {} }
    var ss = SpreadsheetApp.create('PackProof Manifest Log');
    var sh = ss.getSheets()[0];
    sh.setName('Manifests');
    sh.getRange(1, 1, 1, 5).setValues([['Date', 'Time', 'Courier', 'Hyperlink', 'Uploaded By']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    props.setProperty('PP_MANIFEST_LOG_SHEET_ID', ss.getId());
    try { DriveApp.getFileById(ss.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.EDIT); } catch (e) {}
    return ss;
  });
}
function logManifestRow_(courier, packer, url, dateStr) {
  var ss = getManifestLogSheet_();
  var sh = ss.getSheetByName('Manifests') || ss.getSheets()[0];
  sh.appendRow([dateStr || '', fmt_(new Date(), 'HH:mm'), courier || '', url || '', packer || '']);
}
function getManifestLogSheetUrl(token) {
  return api_(token, false, function () { return ok_({ url: getManifestLogSheet_().getUrl() }); });
}
var DEFAULT_COURIERS_ = ['Amazon', 'DTDC', 'Bluedart', 'XpressBees', 'Delhivery', 'Shadowfax', 'Porter'];
function getCourierList(token) {
  return api_(token, false, function () {
    var list = getJSON_('PP_COURIERS', null);
    var m = getJSON_('PP_MANIFEST_STATS', null), today = fmt_(new Date(), 'yyyy-MM-dd');
    var counts = m && m.today && m.today.date === today ? (m.today.byCourier || {}) : {};
    return ok_({ couriers: Array.isArray(list) ? list : DEFAULT_COURIERS_.slice(), today: counts });
  });
}
function removeCourier(token, name) {
  return api_(token, true, function () {
    return withLock_(10000, function () {
      var list = getJSON_('PP_COURIERS', null) || DEFAULT_COURIERS_.slice();
      list = list.filter(function (c) { return c.toLowerCase() !== String(name || '').toLowerCase(); });
      setJSON_('PP_COURIERS', list);
      return ok_({ couriers: list });
    });
  });
}
// Manifests uploaded for a date (default today). Packers see only their own.
function getMyManifests(token, dateIso) {
  return api_(token, false, function (u) {
    if (!P_().getProperty('PP_MANIFEST_LOG_SHEET_ID')) return ok_({ list: [] });
    var ss = getManifestLogSheet_(), sh = ss.getSheetByName('Manifests') || ss.getSheets()[0];
    var last = sh.getLastRow();
    if (last < 2) return ok_({ list: [] });
    var want = resolveManifestDate_(dateIso);
    var start = Math.max(2, last - 600);
    var vals = sh.getRange(start, 1, last - start + 1, 5).getValues(), out = [];
    for (var i = vals.length - 1; i >= 0; i--) {
      var r = vals[i], d = r[0] instanceof Date ? fmt_(r[0], 'dd-MM-yyyy') : String(r[0]);
      if (d !== want) continue;
      if (u.role !== 'admin' && String(r[4]) !== u.name) continue;
      out.push({ date: d, time: r[1] instanceof Date ? fmt_(r[1], 'HH:mm') : String(r[1]), courier: String(r[2]), url: String(r[3]), by: String(r[4]) });
    }
    return ok_({ list: out });
  });
}
function addCourier(token, name, logo) {
  return api_(token, false, function (u) {
    name = cleanName_(name);
    if (!name) return fail_('Courier naam likho');
    if (logo && !validLogo_(logo)) return fail_('Logo PNG/JPG/WEBP chhota hona chahiye (max 40 KB)');
    var out = withLock_(10000, function () {
      var list = getJSON_('PP_COURIERS', null) || DEFAULT_COURIERS_.slice();
      var ex = list.filter(function (c) { return c.toLowerCase() === name.toLowerCase(); })[0];
      if (!ex) list.push(name);
      setJSON_('PP_COURIERS', list);
      return { couriers: list, name: ex || name, existed: !!ex };
    });
    // A packer may give a logo to a NEW courier; changing an existing logo is admin only.
    if (logo && (!out.existed || u.role === 'admin')) catalogEdit_(function (c) { c.logos[out.name.toUpperCase()] = logo; });
    return ok_(out);
  });
}

/* =========================================================================
 *  RESHIP LOG  (courier lost / damaged a shipment → we send it again)
 *  Separate sheet: one row per reship, updated in place on retry.
 * ========================================================================= */
var RESHIP_HEAD_ = ['Date', 'Time', 'Doc Number', 'Party Name', 'Reason', 'Old Courier', 'Old AWB', 'New Courier', 'New AWB',
  'Boxes', 'Photos', 'Remarks', 'Reshipped By', 'Photo Folder', 'Reship ID'];
function getReshipLogSheet_() {
  var s = settings_(), props = P_(), ss = null;
  if (s.reshipSheetId) ss = SpreadsheetApp.openById(s.reshipSheetId);
  else {
    var id = props.getProperty('PP_RESHIP_LOG_SHEET_ID');
    if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
    if (!ss) ss = withLock_(20000, function () {
      var id2 = props.getProperty('PP_RESHIP_LOG_SHEET_ID');
      if (id2) { try { return SpreadsheetApp.openById(id2); } catch (e) {} }
      var n = SpreadsheetApp.create('PackProof Reship Log');
      props.setProperty('PP_RESHIP_LOG_SHEET_ID', n.getId());
      try { DriveApp.getFileById(n.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.EDIT); } catch (e) {}
      return n;
    });
  }
  var sh = ss.getSheetByName('Reship');
  if (!sh) {
    var first = ss.getSheets()[0];
    sh = (first.getLastRow() === 0) ? first : ss.insertSheet('Reship');
    if (sh.getName() !== 'Reship') sh.setName('Reship');
  }
  if (sh.getLastRow() === 0 || sh.getRange(1, 15).getValue() !== 'Reship ID') {
    sh.getRange(1, 1, 1, RESHIP_HEAD_.length).setValues([RESHIP_HEAD_]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
// m = { reshipId, doc, party, reason, oldCourier, oldAwb, newCourier, newAwb, boxes, remarks }
function logReship(token, m) {
  return api_(token, false, function (u) {
    m = m || {};
    var doc = canonDoc_(m.doc);
    if (!doc || !m.reshipId) return fail_('Reship data adhura hai');
    var day = resolveManifestDate_(m.dateStr);
    var files = [], folderUrl = '';
    var rsId = settings_().reshipFolderId;
    var tlist = (rsId ? [{ id: 'reship', kind: 'folder', folderId: rsId, status: 'active' }] : []).concat(targets_());
    tlist.forEach(function (t) {
      if (t.status === 'off') return;
      var spec = t.id === 'reship' ? { base: 'root', parts: [doc, day] } : { base: 'reship', parts: [doc, day] };
      try {
        var r = T_list_(t, spec);
        if (r && r.found) {
          r.files.forEach(function (f) { if (f.name.indexOf('R' + String(m.reshipId).slice(-5)) === 0) files.push(f); });
          if (!folderUrl && files.length) folderUrl = r.folderUrl;
        }
      } catch (e) {}
    });
    if (!files.length) return fail_('Reship photos abhi Drive me nahi mili — upload hone do');
    var party = m.party; if (!party) { try { party = orderInfo_(doc).party; } catch (e) {} }
    var sh = getReshipLogSheet_();
    var row = [day, fmt_(new Date(), 'HH:mm'), doc, party || '', String(m.reason || ''), String(m.oldCourier || ''), String(m.oldAwb || ''),
      String(m.newCourier || ''), String(m.newAwb || ''), parseInt(m.boxes, 10) || files.length, files.length, String(m.remarks || '').slice(0, 300),
      u.name, folderUrl, String(m.reshipId)];
    withLock_(20000, function () {
      var last = sh.getLastRow(), idx = -1;
      if (last > 1) { var f = sh.getRange(2, 15, last - 1, 1).createTextFinder(String(m.reshipId)).matchEntireCell(true).findNext(); if (f) idx = f.getRow(); }
      if (idx > 0) sh.getRange(idx, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
    });
    return ok_({ photos: files.length, folderUrl: folderUrl });
  });
}
function listReships(token, limit) {
  return api_(token, false, function (u) {
    var s = settings_();
    if (!s.reshipSheetId && !P_().getProperty('PP_RESHIP_LOG_SHEET_ID')) return ok_({ list: [] });
    var sh = getReshipLogSheet_(), last = sh.getLastRow();
    if (last < 2) return ok_({ list: [] });
    var start = Math.max(2, last - 300);
    var vals = sh.getRange(start, 1, last - start + 1, RESHIP_HEAD_.length).getValues(), out = [];
    for (var i = vals.length - 1; i >= 0 && out.length < (parseInt(limit, 10) || 30); i--) {
      var r = vals[i];
      if (u.role !== 'admin' && String(r[12]) !== u.name) continue;
      out.push({ date: r[0] instanceof Date ? fmt_(r[0], 'dd-MM-yyyy') : String(r[0]), time: r[1] instanceof Date ? fmt_(r[1], 'HH:mm') : String(r[1]),
        doc: String(r[2]), party: String(r[3]), reason: String(r[4]), oldCourier: String(r[5]), newCourier: String(r[7]), newAwb: String(r[8]),
        photos: parseInt(r[10], 10) || 0, by: String(r[12]), url: String(r[13]) });
    }
    return ok_({ list: out });
  });
}
function getReshipLogSheetUrl(token) {
  return api_(token, false, function () { var sh = getReshipLogSheet_(); return ok_({ url: sh.getParent().getUrl() }); });
}

/* =========================================================================
 *  QR STICKER / ORDER LOOKUP / PDF / RECONCILE / DASHBOARD
 * ========================================================================= */
function getDocFolderUrl(token, docRaw) {
  return api_(token, false, function () {
    var doc = canonDoc_(docRaw);
    if (!doc) return fail_('No doc number');
    var cnt = countDocPhotos_(doc);
    if (cnt.folderUrl) return ok_({ url: cnt.folderUrl, count: cnt.count, doc: doc });
    // No photos yet: create the folder on the active storage so the QR works.
    var t = activeTarget_();
    if (!t) return fail_('Storage full', 'STORAGE_FULL');
    if (t.kind === 'relay') { var r = relay_(t, { action: 'folder', base: 'root', path: [doc] }); return ok_({ url: r.folderUrl, count: 0, doc: doc }); }
    var f = resolveFolder_(t, docSpec_(doc), true);
    return ok_({ url: 'https://drive.google.com/drive/folders/' + f.getId(), count: 0, doc: doc });
  });
}

function lookupOrder(token, docRaw) {
  return api_(token, true, function () {
    var doc = canonDoc_(docRaw);
    if (!doc) return ok_({ found: false });
    var all = listDocAll_(doc);
    var info = {};
    try { info = orderInfo_(doc); } catch (e) {}
    var photos = [], pdfUrl = null;
    all.files.forEach(function (f) {
      if (f.mime === 'application/pdf') { pdfUrl = f.url; return; }
      if (!isProofFile_(f)) return;
      var meta = {}; try { meta = JSON.parse(f.desc || '{}'); } catch (e) {}
      photos.push({ name: f.name, id: f.id, url: f.url, thumb: f.thumb, by: meta.by || '', at: meta.at || '', targetId: f.targetId });
    });
    photos.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var packer = null, date = null;
    try {
      var sh = getLogSheet_().getSheetByName('Uploads');
      var last = sh.getLastRow();
      if (last > 1) {
        var f = sh.getRange(2, 3, last - 1, 1).createTextFinder(doc).matchEntireCell(true).findNext();
        if (f) {
          var rv = sh.getRange(f.getRow(), 1, 1, 2).getValues()[0];
          packer = String(rv[1] || '');
          date = rv[0] instanceof Date ? fmt_(rv[0], 'dd MMM yyyy, HH:mm') : String(rv[0] || '');
        }
      }
    } catch (e) {}
    if (!all.folderUrl && !info.found) return ok_({ found: false, docNo: doc });
    return ok_({ found: true, docNo: doc, folderUrl: all.folderUrl, count: photos.length, photos: photos, pdfUrl: pdfUrl,
      packer: packer, date: date, party: info.party || '', items: info.items || [], totalQty: info.totalQty || 0, status: info.status || null,
      storage: all.targets.join(', ') });
  });
}

function getOrderImagesForPdf(token, docRaw) {
  return api_(token, true, function () {
    var doc = canonDoc_(docRaw);
    var imgs = [];
    targets_().forEach(function (t) { if (t.status !== 'off') imgs = imgs.concat(T_images_(t, docSpec_(doc))); });
    if (!imgs.length) return fail_('Is order ki koi photo nahi mili');
    imgs.sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var info = {}; try { info = orderInfo_(doc); } catch (e) {}
    return ok_({ docNo: doc, images: imgs, party: info.party || '', items: info.items || [] });
  });
}

function listRecentOrders(token, limit, all) {
  return api_(token, false, function (u) {
    limit = parseInt(limit, 10) || 15;
    var id = P_().getProperty('PP_LOG_SHEET_ID');
    if (!id) return ok_({ orders: [] });
    var sh = getLogSheet_().getSheetByName('Uploads');
    var last = sh.getLastRow();
    if (last < 2) return ok_({ orders: [] });
    var start = Math.max(2, last - 400);
    var vals = sh.getRange(start, 1, last - start + 1, 6).getValues();
    var rows = vals.filter(function (r) { return r[2]; }).map(function (r) {
      var ts = r[0] instanceof Date ? r[0].getTime() : (new Date(r[0])).getTime() || 0;
      return { ts: ts, doc: String(r[2]), packer: String(r[1] || ''), photos: parseInt(r[3], 10) || 0, party: String(r[5] || ''),
        date: r[0] instanceof Date ? fmt_(r[0], 'dd MMM, HH:mm') : String(r[0] || '') };
    });
    if (!(all && u.role === 'admin')) rows = rows.filter(function (r) { return r.packer === u.name; });
    rows.sort(function (a, b) { return b.ts - a.ts; });
    return ok_({ orders: rows.slice(0, limit) });
  });
}

function checkDocsStatus(token, docList) {
  return api_(token, true, function () {
    if (!docList || !docList.length) return ok_({ results: [] });
    var map = {};
    try {
      var sh = getLogSheet_().getSheetByName('Uploads'), last = sh.getLastRow();
      var vals = last > 1 ? sh.getRange(2, 3, last - 1, 2).getValues() : [];   // DOC + photos only
      for (var i = 0; i < vals.length; i++) {
        var dn = canonDoc_(vals[i][0]);
        if (dn) map[dn] = Math.max(map[dn] || 0, parseInt(vals[i][1], 10) || 0);
      }
    } catch (e) {}
    var seen = {}, results = [];
    docList.slice(0, 500).forEach(function (raw) {
      var doc = canonDoc_(raw);
      if (!doc || seen[doc]) return;
      seen[doc] = 1;
      var photos = map.hasOwnProperty(doc) ? map[doc] : countDocPhotos_(doc).count;
      results.push({ doc: doc, photos: photos, ok: photos > 0 });
    });
    return ok_({ results: results });
  });
}

function getDashboard(token, rangeDays) {
  return api_(token, true, function () {
    rangeDays = parseInt(rangeDays, 10) || 1;
    var isAll = rangeDays >= 3650;
    if (!P_().getProperty('PP_LOG_SHEET_ID')) return ok_({ empty: true });
    var ush = getLogSheet_().getSheetByName('Uploads'), ulast = ush.getLastRow();
    var values = ulast > 0 ? ush.getRange(1, 1, ulast, 4).getValues() : [];   // date, packer, DOC, photos only
    if (values.length < 2) return ok_({ empty: true });
    var todayKey = fmt_(new Date(), 'yyyy-MM-dd');
    var dayKeys = [], dayLabel = {}, periodSet = {};
    for (var d = 6; d >= 0; d--) {
      var dt = new Date(); dt.setDate(dt.getDate() - d);
      var k = fmt_(dt, 'yyyy-MM-dd'); dayKeys.push(k); dayLabel[k] = fmt_(dt, 'EEE');
    }
    for (var p = 0; p < rangeDays && !isAll; p++) { var pd = new Date(); pd.setDate(pd.getDate() - p); periodSet[fmt_(pd, 'yyyy-MM-dd')] = 1; }
    var week = {}; dayKeys.forEach(function (k) { week[k] = { photos: 0, orders: 0 }; });
    var packers = {}, tot = { orders: 0, photos: 0 }, today = { orders: 0, photos: 0 }, period = { orders: 0, photos: 0 };
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (!row[2]) continue;
      var name = String(row[1] || 'Unknown').trim() || 'Unknown';
      var ph = parseInt(row[3], 10) || 0;
      var key = row[0] instanceof Date ? fmt_(row[0], 'yyyy-MM-dd') : '';
      if (!packers[name]) packers[name] = { name: name, orders: 0, photos: 0, todayOrders: 0, todayPhotos: 0, periodOrders: 0, periodPhotos: 0 };
      var pk = packers[name];
      tot.orders++; tot.photos += ph; pk.orders++; pk.photos += ph;
      if (key === todayKey) { today.orders++; today.photos += ph; pk.todayOrders++; pk.todayPhotos += ph; }
      if (isAll || periodSet[key]) { period.orders++; period.photos += ph; pk.periodOrders++; pk.periodPhotos += ph; }
      if (week[key]) { week[key].photos += ph; week[key].orders++; }
    }
    var arr = Object.keys(packers).map(function (k) { return packers[k]; });
    arr.sort(function (a, b) { return (b.periodPhotos - a.periodPhotos) || (b.photos - a.photos); });
    period.packers = arr.filter(function (x) { return x.periodOrders > 0; }).length;
    period.days = rangeDays; period.all = isAll;
    var userMap = {}; users_().forEach(function (u) { userMap[u.name] = publicUser_(u); });
    arr.forEach(function (x) { var pu = userMap[x.name]; if (pu) { x.gender = pu.gender; x.color = pu.color; x.photo = pu.photo; } });
    return ok_({ totals: tot, today: today, period: period,
      week: dayKeys.map(function (k) { return { label: dayLabel[k], photos: week[k].photos, orders: week[k].orders }; }),
      packers: arr });
  });
}

/* =========================================================================
 *  OVERVIEW  —  order sheet  vs  uploaded proof
 *  An order (doc) is COMPLETE once its proof photos are uploaded.
 *  Everything else in the sheet is PENDING: docs, pieces, SKUs, ageing.
 * ========================================================================= */
function parseSheetDate_(v) {
  if (v instanceof Date) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
  var m = String(v || '').trim().match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);
  if (!m) return null;
  var y = +m[3]; if (y < 100) y += 2000;
  return new Date(y, +m[2] - 1, +m[1]);
}
function dayKey_(d) { return d ? fmt_(d, 'yyyy-MM-dd') : ''; }
function getOverview(token, days) {
  return api_(token, false, function (u) {
    days = parseInt(days, 10) || 30;
    var ck = 'ov3:' + days;
    var hit = C_().get(ck);
    if (hit) { var o = JSON.parse(hit); o.cached = true; return ok_(o); }
    var s = settings_();
    var ss = SpreadsheetApp.openById(s.orderSheetId);
    var meta = orderMeta_(ss);
    if (!meta.data) return fail_('Order sheet me DOC No. + SKU + Qty wala tab nahi mila');
    var m = meta.data, sh = ss.getSheetByName(m.name), last = sh.getLastRow();
    var lc = sh.getLastColumn();
    var vals = last > 1 ? sh.getRange(2, 1, last - 1, lc).getValues() : [];
    var orders = {}, order = [];
    vals.forEach(function (r) {
      var d = canonDoc_(r[m.doc]); if (!d) return;
      var o = orders[d];
      if (!o) {
        var dt = m.date >= 0 ? parseSheetDate_(r[m.date]) : null;
        o = orders[d] = { doc: d, party: m.party >= 0 ? cellStr_(r[m.party]) : '', day: dayKey_(dt), dt: dt ? dt.getTime() : 0,
          time: m.time >= 0 ? cellStr_(r[m.time], 'time') : '', qty: 0, lines: 0, skus: {} };
        order.push(o);
      }
      var q = m.qty >= 0 ? (parseFloat(r[m.qty]) || 0) : 0, sku = m.sku >= 0 ? cellStr_(r[m.sku]) : '';
      o.qty += q; o.lines++;
      if (sku) { o.skus[sku] = o.skus[sku] || { q: 0, p: m.product >= 0 ? cellStr_(r[m.product]) : '' }; o.skus[sku].q += q; }
    });
    // proof uploaded? (upload log: one row per doc)
    var done = {};
    if (P_().getProperty('PP_LOG_SHEET_ID')) {
      var lsh = getLogSheet_().getSheetByName('Uploads'), llast = lsh.getLastRow();
      var lv = llast > 1 ? lsh.getRange(1, 1, llast, 4).getValues() : [];   // date, packer, DOC, photos
      for (var i = 1; i < lv.length; i++) {
        var dd = canonDoc_(lv[i][2]), ph = parseInt(lv[i][3], 10) || 0;
        if (!dd || ph <= 0) continue;
        var at = lv[i][0] instanceof Date ? lv[i][0] : null;
        done[dd] = { photos: ph, packer: String(lv[i][1] || ''), at: at ? at.getTime() : 0, day: at ? dayKey_(at) : '' };
      }
    }
    var status = {};
    if (meta.status) {
      try {
        var ms = meta.status, s2 = ss.getSheetByName(ms.name), l2 = s2.getLastRow();
        if (l2 > 1) s2.getRange(2, 1, l2 - 1, s2.getLastColumn()).getValues().forEach(function (r) {
          var d = canonDoc_(r[ms.doc]); if (!d) return;
          status[d] = { boxes: ms.boxes >= 0 ? (parseInt(r[ms.boxes], 10) || 0) : 0, dispatch: ms.dispatch >= 0 ? cellStr_(r[ms.dispatch]) : '' };
        });
      } catch (e) {}
    }
    var today = new Date(); today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    var todayKey = dayKey_(today), yKey = dayKey_(new Date(today.getTime() - 864e5));
    var from = days >= 3650 ? 0 : today.getTime() - (days - 1) * 864e5;
    var tot = { orders: 0, completed: 0, pending: 0, pendingQty: 0, completedQty: 0, totalQty: 0, pendingLines: 0 };
    var aging = { today: 0, yesterday: 0, older: 0 }, agingQty = { today: 0, yesterday: 0, older: 0 };
    var pend = [], skuAgg = {}, recentDone = [];
    order.forEach(function (o) {
      if (o.dt && o.dt < from) return;
      tot.orders++; tot.totalQty += o.qty;
      var dn = done[o.doc];
      if (dn) { tot.completed++; tot.completedQty += o.qty; recentDone.push({ doc: o.doc, party: o.party, qty: o.qty, photos: dn.photos, packer: dn.packer, at: dn.at }); return; }
      tot.pending++; tot.pendingQty += o.qty; tot.pendingLines += o.lines;
      var age = o.day === todayKey ? 'today' : o.day === yKey ? 'yesterday' : 'older';
      if (!o.day) age = 'older';
      aging[age]++; agingQty[age] += o.qty;
      var ageDays = o.dt ? Math.round((today.getTime() - o.dt) / 864e5) : null;
      pend.push({ doc: o.doc, party: o.party, day: o.day, time: o.time, qty: o.qty, lines: o.lines, age: ageDays,
        boxes: status[o.doc] ? status[o.doc].boxes : 0, dispatch: status[o.doc] ? status[o.doc].dispatch : '' });
      Object.keys(o.skus).forEach(function (k) {
        var a = skuAgg[k] = skuAgg[k] || { sku: k, product: o.skus[k].p, qty: 0, docs: 0 };
        a.qty += o.skus[k].q; a.docs++;
      });
    });
    pend.sort(function (a, b) { return (b.age || 0) - (a.age || 0) || a.doc.localeCompare(b.doc, undefined, { numeric: true }); });
    recentDone.sort(function (a, b) { return b.at - a.at; });
    var skuArr = Object.keys(skuAgg).map(function (k) { return skuAgg[k]; }).sort(function (a, b) { return b.qty - a.qty; });
    tot.pendingSkus = skuArr.length;
    // last 7 days: orders received (by order date) vs packed (by upload date)
    var week = [];
    for (var d = 6; d >= 0; d--) {
      var dt0 = new Date(today.getTime() - d * 864e5), k = dayKey_(dt0);
      week.push({ day: k, label: fmt_(dt0, 'EEE'), received: 0, packed: 0 });
    }
    var wi = {}; week.forEach(function (w, i) { wi[w.day] = i; });
    order.forEach(function (o) { if (wi[o.day] != null) week[wi[o.day]].received++; });
    Object.keys(done).forEach(function (k) { var x = done[k]; if (wi[x.day] != null) week[wi[x.day]].packed++; });
    var packersToday = {};
    Object.keys(done).forEach(function (k) { var x = done[k]; if (x.day === todayKey) packersToday[x.packer] = (packersToday[x.packer] || 0) + 1; });
    var res = { days: days, at: fmt_(new Date(), 'HH:mm'), totals: tot, aging: aging, agingQty: agingQty, week: week,
      pending: pend.slice(0, 400), pendingMore: Math.max(0, pend.length - 400), topSkus: skuArr.slice(0, 25),
      completedToday: Object.keys(done).filter(function (k) { return done[k].day === todayKey; }).length,
      recentDone: recentDone.slice(0, 25), packersToday: packersToday };
    var json = JSON.stringify(res);
    if (json.length < 95000) C_().put(ck, json, 60);
    return ok_(res);
  });
}

/* =========================================================================
 *  ADMIN: SETTINGS + STORAGE
 * ========================================================================= */
function adminGetSettings(token) {
  return api_(token, true, function () {
    var s = settings_();
    var list = targets_().map(function (t) {
      var u = {};
      try { u = T_usage_(t); } catch (e) { u = { error: e.message }; }
      return { id: t.id, label: t.label, kind: t.kind, status: t.status, folderId: t.folderId || '', url: t.url || '',
        sharedDrive: !!t.sharedDrive, usage: u, addedAt: t.addedAt,
        link: t.kind === 'folder' ? 'https://drive.google.com/drive/folders/' + t.folderId : '' };
    });
    return ok_({ settings: s, targets: list, events: getJSON_('PP_STORAGE_EVENTS', []) || [], me: myEmail_(),
      logSheet: P_().getProperty('PP_LOG_SHEET_ID') ? 'yes' : '' });
  });
}

function adminSaveSettings(token, data) {
  return api_(token, true, function () {
    var s = settings_();
    var oldPack = [s.orderSheetId, s.dataTab, s.piTab, s.packingTab].join('|');
    if (data.docPrefix != null) {
      var px = String(data.docPrefix).toUpperCase().replace(/\s+/g, '');
      if (px && !/-$/.test(px)) px += '-';
      if (!/^[A-Z0-9-]{2,14}$/.test(px)) return fail_('Prefix sahi nahi hai (jaise DOC-PI-)');
      s.docPrefix = px;
    }
    if (data.orderSheet != null) {
      var id = extractDriveId_(data.orderSheet);
      if (data.orderSheet && !id) return fail_('Google Sheet ka link sahi nahi hai');
      if (id) { try { SpreadsheetApp.openById(id).getName(); } catch (e) { return fail_('Sheet open nahi hui — script owner ke paas access hai?'); } }
      s.orderSheetId = id;
    }
    if (data.orderTab != null) s.orderTab = String(data.orderTab).trim();
    // Packing tabs (DATA / PI / PACKING) — lets the admin connect a different Google Sheet.
    ['dataTab', 'piTab', 'packingTab'].forEach(function (k) { if (data[k] != null) s[k] = String(data[k]).replace(/\s+/g, ' ').trim().slice(0, 60); });
    if (s.orderSheetId && (data.dataTab != null || data.orderSheet != null)) {
      try {
        var pss = SpreadsheetApp.openById(s.orderSheetId);
        if (!tabByName_(pss, s.dataTab || 'DATA')) return fail_('Sheet me "' + (s.dataTab || 'DATA') + '" tab nahi mila. Tabs: ' + pss.getSheets().map(function (x) { return x.getName().trim(); }).join(', '));
      } catch (e) { if (/tab nahi mila/.test(e.message)) throw e; }
    }
    if (data.allowGallery != null) s.allowGallery = !!data.allowGallery;
    if (data.requireScan != null) s.requireScan = !!data.requireScan;
    if (data.writePI != null) s.writePI = !!data.writePI;
    if (data.eans != null) { // { SKU: 'EAN' } — extra / corrected barcodes set by the admin
      var e2 = {};
      Object.keys(data.eans || {}).forEach(function (k) { var v = String(data.eans[k] || '').replace(/\D/g, ''); if (/^\d{8,14}$/.test(v)) e2[String(k).toUpperCase().slice(0, 40)] = v; });
      if (JSON.stringify(e2).length > 7000) return fail_('Bahut saare EAN — products.json me daalo');
      s.eans = e2;
    }
    if (data.reshipFolder != null) {
      var rf = extractDriveId_(data.reshipFolder);
      if (data.reshipFolder && !rf) return fail_('Reship folder ka link sahi nahi hai');
      if (rf) {
        try { var ff = DriveApp.getFolderById(rf); var pr = ff.createFile('pp-test.txt', 'ok'); pr.setTrashed(true); }
        catch (e) { return fail_('Reship folder me likh nahi pa rahe — ' + myEmail_() + ' ko is folder ka Editor banao'); }
      }
      s.reshipFolderId = rf;
    }
    if (data.manifestFolder != null) {
      var mf = extractDriveId_(data.manifestFolder);
      if (data.manifestFolder && !mf) return fail_('Manifest folder ka link sahi nahi hai');
      if (mf) {
        try { var mff = DriveApp.getFolderById(mf); var mp = mff.createFile('pp-test.txt', 'ok'); mp.setTrashed(true); }
        catch (e) { return fail_('Manifest folder me likh nahi pa rahe — ' + myEmail_() + ' ko is folder ka Editor banao'); }
      }
      s.manifestDriveId = mf;
    }
    if (data.inventorySheet != null) {
      var inv = extractDriveId_(data.inventorySheet);
      if (data.inventorySheet && !inv) return fail_('Inventory sheet ka link sahi nahi hai');
      if (inv) { try { SpreadsheetApp.openById(inv).getName(); } catch (e) { return fail_('Inventory sheet open nahi hui — ' + myEmail_() + ' ke saath Viewer share karo'); } }
      s.inventorySheetId = inv;
    }
    if (data.reshipSheet != null) {
      var rs = extractDriveId_(data.reshipSheet);
      if (data.reshipSheet && !rs) return fail_('Reship sheet ka link sahi nahi hai');
      if (rs) { try { SpreadsheetApp.openById(rs).getName(); } catch (e) { return fail_('Reship sheet open nahi hui — ' + myEmail_() + ' ko Editor banao'); } }
      s.reshipSheetId = rs;
      P_().deleteProperty('PP_RESHIP_LOG_SHEET_ID');
    }
    if (data.statusTab != null) s.statusTab = String(data.statusTab).trim();
    if (data.trainingUrl != null) {
      var tu = String(data.trainingUrl).trim();
      if (tu && !/^https:\/\/[^\s]{6,400}$/.test(tu)) return fail_('Video link https:// se shuru hona chahiye');
      s.trainingUrl = tu;
      // An older phone that only knows one link: keep the video list in step with it.
      if (data.trainings == null && Array.isArray(s.trainings)) {
        if (!tu) s.trainings = [];
        else if (!s.trainings.length || s.trainings[0].u !== tu) s.trainings = [{ t: (s.trainings[0] && s.trainings[0].t) || 'Product guide video', u: tu }].concat(s.trainings.slice(1));
      }
    }
    if (data.trainings != null) {
      if (!Array.isArray(data.trainings)) return fail_('Video list galat hai');
      var tl = [];
      for (var ti = 0; ti < data.trainings.length && tl.length < TRAINING_MAX_; ti++) {
        var tv = data.trainings[ti] || {}, tuu = String(tv.u || '').trim(), ttt = String(tv.t || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!tuu) continue;
        if (!/^https:\/\/[^\s]{6,400}$/.test(tuu)) return fail_('Video ' + (ti + 1) + ' ka link https:// se shuru hona chahiye');
        tl.push({ t: ttt || ('Training video ' + (tl.length + 1)), u: tuu });
      }
      s.trainings = tl;
      s.trainingUrl = tl.length ? tl[0].u : '';   // older phones still see the first video
    }
    if (data.checklist != null) {
      var cl = (Array.isArray(data.checklist) ? data.checklist : []).map(function (x) { return String(x || '').replace(/\s+/g, ' ').trim().slice(0, 80); }).filter(String).slice(0, 10);
      s.checklist = cl;
    }
    setJSON_('PP_SETTINGS', s);
    if ([s.orderSheetId, s.dataTab, s.piTab, s.packingTab].join('|') !== oldPack) {
      // New sheet / tabs: throw away the old pending list so every phone reloads from the new sheet.
      C_().remove('pidx:n'); C_().remove('pidx:meta');
      try { packIndexPut_(buildPackIndex_()); } catch (e) {}
    }
    return ok_({ settings: s });
  });
}

// Quick check that the order sheet + its tabs are detected correctly.
function adminTestOrderSheet(token, sampleDoc) {
  return api_(token, true, function () {
    var s = settings_();
    var ss = SpreadsheetApp.openById(s.orderSheetId);
    C_().remove('ordmeta:' + s.orderSheetId + ':' + s.orderTab + ':' + s.statusTab);
    var meta = orderMeta_(ss);
    var sample = null;
    if (sampleDoc) { C_().remove('ord3:' + canonDoc_(sampleDoc)); sample = orderInfo_(sampleDoc); }
    var pt = packTabs_(ss), pack = { data: pt.data ? pt.data.getName().trim() : '', pi: pt.pi ? pt.pi.getName().trim() : '', packing: pt.packing ? pt.packing.getName().trim() : '' };
    if (pt.data) {
      var dc = dataCols_(headIdx_(pt.data));
      pack.missing = ['doc', 'sku', 'qty'].filter(function (k) { return dc[k] < 0; }).map(function (k) { return { doc: 'DOC No.', sku: 'SKU', qty: 'Qty' }[k]; });
      try { var ix = buildPackIndex_(); pack.pendingDocs = ix.stats.pendingDocs; pack.pendingQty = ix.stats.pendingQty; pack.wait = ix.stats.waitDispatch || 0; } catch (e) { pack.error = e.message; }
    }
    return ok_({ name: ss.getName(), meta: meta, sample: sample, pack: pack, tabs: ss.getSheets().map(function (x) { return x.getName(); }) });
  });
}

// spec = { kind:'folder', link, label }  or  { kind:'relay', url, key, label }
function adminAddTarget(token, spec) {
  return api_(token, true, function () {
    spec = spec || {};
    var label = cleanName_(spec.label) || ('Storage ' + (targets_().length + 1));
    var t = { id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), label: label, kind: spec.kind === 'relay' ? 'relay' : 'folder', status: 'standby', addedAt: Date.now() };
    var warn = '';
    if (t.kind === 'folder') {
      var id = extractDriveId_(spec.link);
      if (!id) return fail_('Drive folder ka link paste karo');
      var f;
      try { f = DriveApp.getFolderById(id); f.getName(); } catch (e) { return fail_('Folder open nahi hua. Is folder ko ' + myEmail_() + ' ke saath "Editor" share karo.'); }
      try { var probe = f.createFile('pp-test.txt', 'ok'); probe.setTrashed(true); }
      catch (e) { return fail_(isQuotaErr_(e) ? 'Is storage me bhi jagah nahi hai' : 'Folder me likhne ki permission nahi (Editor access chahiye)'); }
      t.folderId = id;
      var owner = null; try { owner = f.getOwner(); } catch (e) {}
      if (!owner) { t.sharedDrive = true; }
      else {
        var oe = owner.getEmail();
        warn = oe === myEmail_()
          ? 'Dhyan do: ye folder ISI account (' + oe + ') ka hai, to iski storage bhi wahi 15 GB hai. Nayi jagah ke liye "Dusra Google Account (Relay)" use karo.'
          : 'Dhyan do: ye folder ' + oe + ' ka hai, lekin is app se bani files ' + myEmail_() + ' ki storage use karengi. Us account ki 15 GB use karne ke liye "Dusra Google Account (Relay)" option use karo.';
      }
    } else {
      t.url = String(spec.url || '').trim();
      t.key = String(spec.key || '').trim();
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[-\w]+\/exec/.test(t.url)) return fail_('Relay ka Web App URL (…/exec) paste karo');
      if (t.key.length < 12) return fail_('Relay key kam se kam 12 characters');
      try { var pr = relay_(t, { action: 'ping' }); t.email = pr.email || ''; if (!label || /^Storage \d+$/.test(label)) t.label = pr.email || label; }
      catch (e) { return fail_('Relay se connect nahi hua: ' + e.message); }
    }
    withLock_(20000, function () {
      var list = targets_();
      if (!list.some(function (x) { return x.status === 'active'; })) t.status = 'active';
      list.push(t);
      saveTargets_(list);
    });
    storageEvent_('Nayi storage add hui: "' + t.label + '" (' + (t.status === 'active' ? 'ab active' : 'standby') + ')');
    return ok_({ warning: warn, id: t.id });
  });
}

function adminSetTargetStatus(token, id, status) {
  return api_(token, true, function () {
    if (['active', 'standby', 'full', 'off'].indexOf(status) < 0) return fail_('Bad status');
    return withLock_(20000, function () {
      var list = targets_();
      var t = list.filter(function (x) { return x.id === id; })[0];
      if (!t) return fail_('Storage nahi mili');
      if (status === 'active') list.forEach(function (x) { if (x.status === 'active') x.status = 'standby'; });
      t.status = status;
      saveTargets_(list);
      C_().remove('quota:me'); C_().remove('quota:' + id);
      storageEvent_('Admin ne "' + t.label + '" ko ' + status.toUpperCase() + ' kiya');
      return ok_();
    });
  });
}

function adminRemoveTarget(token, id) {
  return api_(token, true, function () {
    return withLock_(20000, function () {
      var list = targets_();
      var t = list.filter(function (x) { return x.id === id; })[0];
      if (!t) return fail_('Storage nahi mili');
      if (t.status === 'active') return fail_('Active storage remove nahi kar sakte — pehle dusri ko active karo');
      saveTargets_(list.filter(function (x) { return x.id !== id; }));
      storageEvent_('"' + t.label + '" list se hataya (files Drive me safe hain)');
      return ok_();
    });
  });
}

// Maintenance: merges wrongly-named folders ("DOC-PI8138", "doc-pi-8138",
// duplicates) into the one canonical folder, and fixes the log sheet.
// Works in chunks (Apps Script 6-min limit) — run again while more=true.
function adminRepairDocFolders(token) {
  return api_(token, true, function () {
    var startT = Date.now(), fixed = 0, scanned = 0, more = false;
    var prefix = settings_().docPrefix;
    var pfxLetters = prefix.replace(/[^A-Z]/g, '');
    targets_().forEach(function (t) {
      if (t.kind !== 'folder' || more) return;
      var root = DriveApp.getFolderById(t.folderId);
      var tokKey = 'PP_REPAIR_TOKEN_' + t.id;
      var ct = P_().getProperty(tokKey);
      var it = ct ? DriveApp.continueFolderIterator(ct) : root.getFolders();
      while (it.hasNext()) {
        if (Date.now() - startT > 270000) { P_().setProperty(tokKey, it.getContinuationToken()); more = true; return; }
        var f = it.next(); scanned++;
        var name = f.getName();
        if (!/\d/.test(name)) continue;
        var letters = name.toUpperCase().replace(/[^A-Z]/g, '');
        if (letters && letters !== pfxLetters && pfxLetters.indexOf(letters) !== 0) continue; // other series, leave alone
        var canon = canonDoc_(name, prefix);
        if (canon === name) continue;
        var target = findChild_(root, canon);
        if (target) mergeFolderInto_(f, target); else f.setName(canon);
        fixed++;
      }
      P_().deleteProperty(tokKey);
    });
    var rowsFixed = 0;
    if (!more) {
      try {
        var sh = getLogSheet_().getSheetByName('Uploads');
        var last = sh.getLastRow();
        if (last > 1) {
          var rng = sh.getRange(2, 3, last - 1, 1), v = rng.getValues();
          v.forEach(function (r) { var c = canonDoc_(r[0], prefix); if (c && c !== r[0]) { r[0] = c; rowsFixed++; } });
          if (rowsFixed) rng.setValues(v);
        }
      } catch (e) {}
    }
    return ok_({ scanned: scanned, fixed: fixed, rowsFixed: rowsFixed, more: more });
  });
}

// Generates a random key for a new Relay.
function adminNewRelayKey(token) {
  return api_(token, true, function () { return ok_({ key: Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().slice(0, 8) }); });
}

/* =========================================================================
 *  ONE-TIME: run this from the editor if you get locked out (forgot admin
 *  PIN). It sets PIN 1234 for every admin. Change it right after login.
 * ========================================================================= */
function RESET_ADMIN_PIN_TO_1234() {
  var list = usersRead_();
  list.forEach(function (u) { if (u.role === 'admin') { u.salt = Utilities.getUuid(); u.pin = hashPin_('1234', u.salt); u.tv = (u.tv || 0) + 1; u.active = true; } });
  saveUsers_(list);
  Logger.log('Admin PIN reset to 1234 for: ' + list.filter(function (u) { return u.role === 'admin'; }).map(function (u) { return u.name; }).join(', '));
}

// Run once from the editor after pasting the code: asks for all Google
// permissions in one go so the first real upload isn't slowed by it.
function AUTHORIZE_ONCE() {
  DriveApp.getFolderById(DEFAULT_FOLDER_ID).getName();
  SpreadsheetApp.openById(settings_().orderSheetId).getName();
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true });
  Logger.log('OK — permissions granted. Drive used: ' + Math.round(DriveApp.getStorageUsed() / 1e9 * 10) / 10 + ' GB');
}

/* =========================================================================
 *  PACK VERIFY  (v4)  —  DATA tab (what to pack) · PI tab (one row per DOC,
 *  PACKING = Done) · PACKING tab (DATE, DOC NO log)
 *
 *  The app keeps a copy of the PENDING index on the phone, so typing a DOC
 *  number shows its SKUs instantly. The server builds the index once a
 *  minute (one read of each tab, only the needed columns) and keeps it in
 *  the script cache. submitPack re-checks every SKU + qty against the DATA
 *  tab before anything is written, then marks the DOC Done.
 * ========================================================================= */
var PACK_INDEX_TTL_ = 21600;   // cache life (6 h); a 1-minute trigger keeps it fresh
var PACK_FRESH_MS_ = 15000;     // phones sync every 15 s: index younger than this = answer from cache
var PACK_MAX_AGE_MS_ = 600000;  // never trust a copy older than 10 min (dates, "aaj / kal")
var PACK_MOD_SLACK_MS_ = 90000; // Drive's "last edited" time can lag a little: rebuild if the sheet changed near / after the build
function contentVer_(str) {
  try { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, str, Utilities.Charset.UTF_8)).slice(0, 16); }
  catch (e) { return String(Date.now()); }
}
// When was the order sheet last edited? Cheap Drive call, cached 10 s so many phones = one call.
function sheetModAt_() {
  var c = C_(), k = 'pidx:mod', v = c.get(k);
  if (v) return parseInt(v, 10) || 0;
  var t = 0;
  try { t = DriveApp.getFileById(settings_().orderSheetId).getLastUpdated().getTime(); } catch (e) { t = 0; }
  try { c.put(k, String(t), 10); } catch (e) {}
  return t;
}
var PACK_CHUNK_ = 90000;       // CacheService value limit is 100 KB

function tabByName_(ss, want) {
  var w = String(want || '').trim().toUpperCase();
  var all = ss.getSheets();
  for (var i = 0; i < all.length; i++) if (all[i].getName().trim().toUpperCase() === w) return all[i];
  return null;
}
function packTabs_(ss) {
  var s = settings_();
  return { data: tabByName_(ss, s.dataTab || 'DATA'), pi: tabByName_(ss, s.piTab || 'PI'), packing: tabByName_(ss, s.packingTab || 'PACKING') };
}
function headIdx_(sh) {
  var lc = Math.min(sh.getLastColumn(), 40);
  return lc < 1 ? [] : sh.getRange(1, 1, 1, lc).getValues()[0].map(normHead_);
}
function dataCols_(heads) {
  return { date: findCol_(heads, [/^DATE$/]), time: findCol_(heads, [/^TIME$/]), party: findCol_(heads, [/^NAME$/, /^PARTY/, /^CUSTOMER/]),
    doc: findCol_(heads, [/^DOCNO/, /^DOCNUMBER/, /^DOC$/]), product: findCol_(heads, [/^PRODUCT/, /^ITEM/]),
    sku: findCol_(heads, [/^SKU/]), qty: findCol_(heads, [/^QTY/, /^QUANTITY/]) };
}
function piCols_(heads) {
  return { date: findCol_(heads, [/^DATE$/]), time: findCol_(heads, [/^TIME$/]), party: findCol_(heads, [/^NAME$/, /^PARTY/]),
    doc: findCol_(heads, [/^DOCNO/, /^DOCNUMBER/, /^DOC$/]), packing: findCol_(heads, [/^PACKING/]),
    uploads: findCol_(heads, [/^UPLOAD/]), boxes: findCol_(heads, [/^TOTALBOX/, /^BOXES?$/]),
    dispatch: findCol_(heads, [/^DISPATCH$/, /^COURIER/]), dispatchDate: findCol_(heads, [/^DAYDIS/, /^DISPATCHDATE/]) };
}
function packDateStr_(d) { return fmt_(d || new Date(), 'd-MM-yyyy'); } // same style as the PACKING tab

// The order sheet keeps growing for years. The index only needs recent orders, so it reads
// at most the LAST N rows of each tab (rows are added at the bottom). Same result as reading
// everything until a tab passes N rows; after that the read time stays flat instead of growing.
var SCAN_DATA_ROWS_ = 120000, SCAN_PI_ROWS_ = 60000;
function tailRows_(sh, ncols, maxRows) {
  var last = sh.getLastRow(); if (last < 2 || ncols < 1) return [];
  var from = Math.max(2, last - maxRows + 1);
  return sh.getRange(from, 1, last - from + 1, ncols).getValues();
}
// Reads DATA + PI + PACKING once and returns the compact index.
function buildPackIndex_() {
  var t0 = Date.now();
  var s = settings_();
  var ss = SpreadsheetApp.openById(s.orderSheetId);
  var tabs = packTabs_(ss);
  if (!tabs.data) throw new Error('Order sheet me "DATA" tab nahi mila');
  var done = {}, packedAt = {}, dispatchToday = {}, todaySlash = fmt_(new Date(), 'dd/MM/yyyy');
  var piInfo = {}, packDay = {}; // doc -> {c: courier}, doc -> pack date (for "packed, not dispatched")
  if (tabs.pi && tabs.pi.getLastRow() > 1) {
    var pc = piCols_(headIdx_(tabs.pi));
    if (pc.doc >= 0 && pc.packing >= 0) {
      var w = Math.max(pc.doc, pc.packing, pc.dispatch, pc.dispatchDate, pc.date, pc.uploads, pc.party) + 1;
      tailRows_(tabs.pi, w, SCAN_PI_ROWS_).forEach(function (r) {
        var d = canonDoc_(r[pc.doc]);
        if (d && /^done$/i.test(String(r[pc.packing]).trim())) done[d] = 1;
        if (d) {
          var crr = pc.dispatch >= 0 ? String(r[pc.dispatch] || '').trim() : '';
          var ddv = pc.dispatchDate >= 0 ? r[pc.dispatchDate] : '';
          piInfo[d] = { c: crr, dt: pc.date >= 0 ? parseSheetDate_(r[pc.date]) : null,
            up: pc.uploads >= 0 && /^yes$/i.test(String(r[pc.uploads]).trim()) ? 1 : 0,
            p: pc.party >= 0 ? cellStr_(r[pc.party]).slice(0, 60) : '',
            dd: ddv instanceof Date ? fmt_(ddv, 'dd-MM-yyyy') : String(ddv || '').trim().slice(0, 16) };
        }
        // Courier-wise dispatch for today (PI: DISPATCH + DAY DISPATCH, filled by your script).
        if (pc.dispatch >= 0 && pc.dispatchDate >= 0) {
          var dd = r[pc.dispatchDate], ds = dd instanceof Date ? fmt_(dd, 'dd/MM/yyyy') : String(dd).trim();
          var cr = String(r[pc.dispatch] || '').trim().toUpperCase();
          if (ds === todaySlash && cr && cr !== 'NOT FOUND') dispatchToday[cr] = (dispatchToday[cr] || 0) + 1;
        }
      });
    }
  }
  var today = packDateStr_(), todayAlt = fmt_(new Date(), 'dd-MM-yyyy');
  if (tabs.packing && tabs.packing.getLastRow() > 1) {
    tailRows_(tabs.packing, 2, SCAN_PI_ROWS_).forEach(function (r) {
      var d = canonDoc_(r[1]); if (!d) return;
      done[d] = 1;
      var pdt = parseSheetDate_(r[0]); if (pdt) packDay[d] = pdt;
      var ds = r[0] instanceof Date ? packDateStr_(r[0]) : String(r[0]).trim();
      if (ds === today || ds === todayAlt) packedAt[d] = 1;
    });
  }
  var dc = dataCols_(headIdx_(tabs.data));
  if (dc.doc < 0 || dc.sku < 0 || dc.qty < 0) throw new Error('DATA tab me DOC No. / SKU / Qty column nahi mila');
  var last = tabs.data.getLastRow();
  var vals = last > 1 ? tailRows_(tabs.data, Math.max(dc.doc, dc.sku, dc.qty, dc.party, dc.date, dc.time, dc.product) + 1, SCAN_DATA_ROWS_) : [];
  var pending = {}, packedToday = { docs: 0, qty: 0 }, seenToday = {}, todayD = new Date();
  todayD = new Date(todayD.getFullYear(), todayD.getMonth(), todayD.getDate());
  // Packed but not dispatched yet (PI DISPATCH empty / "Not Found"), last WAIT_DAYS_ days.
  var wait = {}, waitFrom = new Date(todayD.getTime() - WAIT_DAYS_ * 864e5);
  Object.keys(done).forEach(function (d) {
    var pi = piInfo[d], c = pi ? String(pi.c).toUpperCase() : '';
    if (c && c !== 'NOT FOUND') return;
    var pd = packDay[d] || (pi && pi.dt) || null;
    if (!pd || pd < waitFrom) return;
    wait[d] = { pd: fmt_(pd, 'dd-MM-yyyy'), a: Math.round((todayD - pd) / 864e5), p: '', q: 0, n: 0, nf: c === 'NOT FOUND' ? 1 : 0 };
  });
  // Already dispatched (courier filled in PI), last WAIT_DAYS_ days: doc -> [courier, dispatch date].
  // Lets every packer see what happened to the DOCs they packed.
  var sent = {}, nSent = 0;
  Object.keys(piInfo).forEach(function (d) {
    var pi = piInfo[d], c = String(pi.c || '').trim(); if (!c || /^not found$/i.test(c) || nSent >= SENT_MAX_) return;
    var dt = packDay[d] || pi.dt; if (!dt || dt < waitFrom) return;
    sent[d] = [c.slice(0, 24), pi.dd || '']; nSent++;
  });
  vals.forEach(function (r) {
    var d = canonDoc_(r[dc.doc]); if (!d) return;
    var q = parseFloat(r[dc.qty]) || 0, sku = cellStr_(r[dc.sku]).toUpperCase();
    var wt = wait[d];
    if (wt) { wt.q += q; wt.n++; if (!wt.p && dc.party >= 0) wt.p = cellStr_(r[dc.party]).slice(0, 60); }
    if (done[d]) {
      if (packedAt[d]) { packedToday.qty += q; if (!seenToday[d]) { seenToday[d] = 1; packedToday.docs++; } }
      return;
    }
    var o = pending[d];
    if (!o) {
      var dt = dc.date >= 0 ? parseSheetDate_(r[dc.date]) : null;
      o = pending[d] = { p: dc.party >= 0 ? cellStr_(r[dc.party]).slice(0, 60) : '', d: dt ? fmt_(dt, 'dd-MM-yyyy') : '',
        t: dc.time >= 0 ? cellStr_(r[dc.time], 'time') : '', a: dt ? Math.round((todayD - dt) / 864e5) : 0, l: [] };
    }
    if (!sku) return;
    var line = null;
    for (var i = 0; i < o.l.length; i++) if (o.l[i][0] === sku) { line = o.l[i]; break; }
    if (line) line[1] += q;
    else o.l.push([sku, q, dc.product >= 0 ? cellStr_(r[dc.product]).slice(0, 90) : '']);
  });
  var st = { pendingDocs: 0, pendingQty: 0, pendingLines: 0, packedTodayDocs: packedToday.docs, packedTodayQty: packedToday.qty, dispatchToday: dispatchToday };
  Object.keys(pending).forEach(function (d) {
    st.pendingDocs++; st.pendingLines += pending[d].l.length;
    pending[d].l.forEach(function (x) { st.pendingQty += x[1]; });
  });
  var wk = Object.keys(wait).sort(function (a, b) { return wait[b].a - wait[a].a; }).slice(0, WAIT_MAX_), w2 = {};
  wk.forEach(function (d) { if (wait[d].n) w2[d] = wait[d]; });
  st.waitDispatch = Object.keys(w2).length;
  st.sentDocs = nSent;
  // Packed in the last NOPHOTO_DAYS_ days but no photo anywhere (PI "Uploads" not Yes and no row in the upload log).
  var logged = loggedDocs_(), nophoto = {}, nNo = 0, npFrom = new Date(todayD.getTime() - NOPHOTO_DAYS_ * 864e5);
  Object.keys(done).forEach(function (d) {
    if (nNo >= NOPHOTO_MAX_ || logged[d] === 1) return;
    var pi = piInfo[d]; if (pi && pi.up && logged[d] !== 'ck') return;
    var pd = packDay[d] || (pi && pi.dt) || null; if (!pd || pd < npFrom) return;
    nophoto[d] = { pd: fmt_(pd, 'dd-MM-yyyy'), a: Math.max(0, Math.round((todayD - pd) / 864e5)), p: pi ? pi.p : '' };
    if (logged[d] === 'ck') nophoto[d].ck = 1;   // photos are there, only the checklist is missing
    nNo++;
  });
  st.noPhoto = nNo;
  var todayList = Object.keys(packedAt);
  // ver changes only when the list itself changes, so phones get a tiny "same" reply most of the time.
  return { ver: contentVer_(JSON.stringify([pending, todayList])), ts: t0, at: fmt_(new Date(), 'HH:mm'), docs: pending, stats: st, today: todayList, wait: w2, sent: sent, nophoto: nophoto };
}
function packIndexGet_() {
  var c = C_(), n = parseInt(c.get('pidx:n') || '0', 10);
  if (!n) return null;
  var keys = [], parts = [];
  for (var i = 0; i < n; i++) keys.push('pidx:' + i);
  var got = c.getAll ? c.getAll(keys) : null;
  for (var j = 0; j < n; j++) { var p = got ? got[keys[j]] : c.get(keys[j]); if (p == null) return null; parts.push(p); }
  try { return JSON.parse(parts.join('')); } catch (e) { return null; }
}
// Small copy of the index head (ver, time, stats, no-photo list). A phone whose
// list is the same gets its reply from this alone: the big list is not read.
function packMeta_(idx) { return { ver: idx.ver, ts: idx.ts, at: idx.at, stats: idx.stats, nophoto: idx.nophoto || {} }; }
function packMetaGet_() {
  try { var m = C_().get('pidx:meta'); return m ? JSON.parse(m) : null; } catch (e) { return null; }
}
function packIndexPut_(idx, ttl) {
  var c = C_(), json = JSON.stringify(idx), n = Math.ceil(json.length / PACK_CHUNK_) || 1;
  for (var i = 0; i < n; i++) c.put('pidx:' + i, json.slice(i * PACK_CHUNK_, (i + 1) * PACK_CHUNK_), (ttl || PACK_INDEX_TTL_) + 30);
  c.put('pidx:n', String(n), ttl || PACK_INDEX_TTL_);
  try { var mj = JSON.stringify(packMeta_(idx)); if (mj.length < PACK_CHUNK_) c.put('pidx:meta', mj, ttl || PACK_INDEX_TTL_); else c.remove('pidx:meta'); } catch (e) {}
}
// Is a copy built at `ts` still good enough to answer from?
function packFreshEnough_(ts) {
  var age = Date.now() - ts;
  if (age < PACK_FRESH_MS_) return true;   // fresh: no sheet read
  // Older: read the sheet again only if someone edited it since (cheap check).
  if (age < PACK_MAX_AGE_MS_) { var mod = sheetModAt_(); if (mod && mod < ts - PACK_MOD_SLACK_MS_) return true; }
  return false;
}
function packIndex_(force) {
  if (!force) {
    var hit = packIndexGet_();
    if (hit && hit.ts) {
      if (packFreshEnough_(hit.ts)) return hit;
    } else if (hit) return hit;
    if (hit) {
      // One phone rebuilds; the others get the current copy meanwhile (no pile-up of sheet reads).
      try { if (C_().get('pidx:building')) return hit; } catch (e) {}
      try { var lk = LockService.getScriptLock(); if (!lk.tryLock(10)) return hit; lk.releaseLock(); } catch (e) { return hit; }
    }
  }
  try { C_().put('pidx:building', '1', 60); } catch (e) {}
  try {
    var idx = buildPackIndex_();
    packIndexPut_(idx);
    return idx;
  } finally { try { C_().remove('pidx:building'); } catch (e) {} }
}
// Time trigger (every minute): rebuilds the index in the background so a
// phone's request never waits for the sheet to be read.
// Apps Script gives triggers ~90 min/day on a free Gmail account. So the
// minute trigger only rebuilds when a phone asked for the list in the last
// 15 minutes (nobody working = no sheet reads, no quota used).
function warmPackIndex() {
  if (!settings_().orderSheetId) return;
  var hit = parseInt(C_().get('pidx:hit') || '0', 10);
  if (!hit || Date.now() - hit > 15 * 60000) return;   // no phone asked in 15 min: skip (saves trigger quota)
  var c = C_();
  if (c.get('pidx:warm')) return;                       // rebuilt < 3 min ago: skip (90 min/day trigger limit)
  c.put('pidx:warm', '1', 180);
  packIndexPut_(buildPackIndex_());
}
function ensurePackTrigger_() {
  var P = PropertiesService.getScriptProperties();
  if (P.getProperty('packTrig') === '2') return;
  try {
    var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'warmPackIndex'; });
    if (!has) ScriptApp.newTrigger('warmPackIndex').timeBased().everyMinutes(1).create();
    P.setProperty('packTrig', '2');
  } catch (e) { /* no trigger permission yet — requests still work, just rebuild on demand */ }
}

// Whole pending index (phones keep it locally). `ver` = what the phone has.
// msgSince (optional): new chat messages come in the same reply (one request, not two).
function getPackIndex(token, ver, fresh, msgSince) {
  return api_(token, false, function (u) {
    ensurePackTrigger_();
    var c = C_();
    try { c.put('pidx:hit', String(Date.now()), 3600); } catch (e) {}
    // "Sync" button: read the sheet now (at most once per 10 s for everyone).
    var now = !!fresh && !c.get('pidx:fresh');
    if (now) { try { c.put('pidx:fresh', '1', 10); c.remove('pidx:mod'); } catch (e) {} }
    // Nothing changed (most 15-second polls): answer from the small head only.
    if (ver && !now) {
      var m = packMetaGet_();
      if (m && m.ts && m.ver === ver && packFreshEnough_(m.ts)) return ok_(syncExtra_(u, { same: true, ver: m.ver, stats: m.stats, at: m.at, nophoto: m.nophoto || {} }, msgSince));
    }
    var idx = packIndex_(now);
    if (ver && ver === idx.ver) return ok_(syncExtra_(u, { same: true, ver: idx.ver, stats: idx.stats, at: idx.at, nophoto: idx.nophoto || {} }, msgSince));
    // The "packed, not dispatched" list is only for the Dispatch screen (getDispatchList).
    return ok_(syncExtra_(u, { ver: idx.ver, ts: idx.ts, at: idx.at, docs: idx.docs, stats: idx.stats, today: idx.today, nophoto: idx.nophoto || {} }, msgSince));
  });
}
function syncExtra_(u, out, msgSince) {
  if (msgSince == null || msgSince === '') return out;
  try {
    var s = Number(msgSince) || 0;
    out.msgs = msgAll_().filter(function (m) { return m.ts > s && msgVisible_(u, m); }).slice(-300);
    out.msgNow = Date.now();
  } catch (e) {}
  return out;
}
// One DOC, straight from the index (fallback when the phone copy is old).
function getPackDoc(token, docRaw) {
  return api_(token, false, function () {
    var doc = canonDoc_(docRaw);
    if (!doc) return fail_('Doc number galat hai');
    var idx = packIndex_(false), o = idx.docs[doc];
    if (!o) { idx = packIndex_(true); o = idx.docs[doc]; }
    if (o) return ok_({ doc: doc, order: o, ver: idx.ver });
    var packed = idx.today.indexOf(doc) >= 0 || isDocPacked_(doc);
    return ok_({ doc: doc, order: null, packed: packed, ver: idx.ver });
  });
}
function isDocPacked_(doc) {
  var ss = SpreadsheetApp.openById(settings_().orderSheetId), tabs = packTabs_(ss);
  if (tabs.pi) {
    var pc = piCols_(headIdx_(tabs.pi)), r = findDocRow_(tabs.pi, pc.doc, doc);
    if (r > 0 && pc.packing >= 0 && /^done$/i.test(String(tabs.pi.getRange(r, pc.packing + 1).getValue()).trim())) return true;
  }
  if (tabs.packing && findDocRow_(tabs.packing, 1, doc) > 0) return true;
  return false;
}
function findDocRow_(sh, col, doc) {
  var last = sh.getLastRow();
  if (col < 0 || last < 2) return -1;
  var f = sh.getRange(2, col + 1, last - 1, 1).createTextFinder(doc).matchEntireCell(true).findNext();
  return f ? f.getRow() : -1;
}

// p = { jobId, doc, lines:[{sku, qty, scans, manual}], boxes, photos }
function submitPack(token, p) {
  return api_(token, false, function (u) {
    p = p || {};
    var doc = canonDoc_(p.doc);
    if (!doc) return fail_('Doc number galat hai');
    if (p.jobId) { var prev = C_().get('pack:' + p.jobId); if (prev) return JSON.parse(prev); }
    var boxes = parseInt(p.boxes, 10) || 0;
    if (boxes < 1) return fail_('Kam se kam 1 box chahiye');
    var s = settings_(), ss = SpreadsheetApp.openById(s.orderSheetId), tabs = packTabs_(ss);
    if (!tabs.data) return fail_('DATA tab nahi mila');
    // 1) What the sheet says must be packed.
    var dc = dataCols_(headIdx_(tabs.data));
    var rows = rowsForDoc_(tabs.data, dc.doc, doc).filter(function (r) { return canonDoc_(r[dc.doc]) === doc; });
    if (!rows.length) return fail_(doc + ' DATA sheet me nahi mila', 'NODOC');
    var need = {}, party = '';
    rows.forEach(function (r) {
      var sku = cellStr_(r[dc.sku]).toUpperCase(); if (!sku) return;
      need[sku] = (need[sku] || 0) + (parseFloat(r[dc.qty]) || 0);
      if (!party && dc.party >= 0) party = cellStr_(r[dc.party]);
    });
    // 2) What the packer counted — must match exactly, SKU by SKU.
    var got = {};
    (p.lines || []).forEach(function (l) { var k = String(l.sku || '').toUpperCase(); if (k) got[k] = (got[k] || 0) + (parseFloat(l.qty) || 0); });
    var bad = [];
    Object.keys(need).forEach(function (k) { if ((got[k] || 0) !== need[k]) bad.push(k + ': chahiye ' + need[k] + ', mila ' + (got[k] || 0)); });
    Object.keys(got).forEach(function (k) { if (!(k in need)) bad.push(k + ': is DOC me nahi hai'); });
    if (bad.length) return fail_('Qty match nahi hui — ' + bad.slice(0, 4).join(' · '), 'MISMATCH');
    // 3) Mark Done (PI) + log (PACKING). Idempotent: already Done = ok.
    // The PACKING search (slow, whole column) runs before the lock; inside the
    // lock only the rows added since are checked, so packers don't queue.
    var packSeen = tabs.packing ? tabs.packing.getLastRow() : 0;
    var packHad = tabs.packing ? findDocRow_(tabs.packing, 1, doc) >= 0 : false;
    var piRow = (tabs.pi && s.writePI) ? findDocRow_(tabs.pi, piCols_(headIdx_(tabs.pi)).doc, doc) : -1;
    var res = withLock_(25000, function () {
      var now = new Date(), already = false;
      // PI is normally filled by its own script (it reads the PACKING tab), so
      // PackProof only writes PI when the admin turns "writePI" on.
      if (tabs.pi && s.writePI) {
        var pc = piCols_(headIdx_(tabs.pi)), r = piRow > 0 ? piRow : findDocRow_(tabs.pi, pc.doc, doc);
        if (r > 0) {
          if (pc.packing >= 0) {
            var cur = String(tabs.pi.getRange(r, pc.packing + 1).getValue()).trim();
            already = /^done$/i.test(cur);
            tabs.pi.getRange(r, pc.packing + 1).setValue('Done');
          }
          if (pc.uploads >= 0 && p.photos) tabs.pi.getRange(r, pc.uploads + 1).setValue('Yes');
          if (pc.boxes >= 0) tabs.pi.getRange(r, pc.boxes + 1).setValue(boxes);
        } else {
          var w = Math.max(pc.date, pc.time, pc.party, pc.doc, pc.packing, pc.uploads, pc.boxes) + 1, row = [];
          for (var i = 0; i < w; i++) row.push('');
          if (pc.date >= 0) row[pc.date] = fmt_(now, 'dd-MM-yyyy');
          if (pc.time >= 0) row[pc.time] = fmt_(now, 'HH:mm');
          if (pc.party >= 0) row[pc.party] = party;
          if (pc.doc >= 0) row[pc.doc] = doc;
          if (pc.packing >= 0) row[pc.packing] = 'Done';
          if (pc.uploads >= 0) row[pc.uploads] = p.photos ? 'Yes' : 'No';
          if (pc.boxes >= 0) row[pc.boxes] = boxes;
          var nr = tabs.pi.getLastRow() + 1;
          ensureRows_(tabs.pi, nr);
          tabs.pi.getRange(nr, 1, 1, w).setNumberFormat('@').setValues([row]);
        }
      }
      var packNow = tabs.packing ? tabs.packing.getLastRow() : 0, inNew = false;
      if (tabs.packing && !packHad && packNow > packSeen) {
        inNew = !!tabs.packing.getRange(packSeen + 1, 2, packNow - packSeen, 1).createTextFinder(doc).matchEntireCell(true).findNext();
      }
      if (tabs.packing && (packHad || inNew)) already = true;
      else if (tabs.packing) {
        var pr = packNow + 1;
        ensureRows_(tabs.packing, pr);
        tabs.packing.getRange(pr, 1, 1, 2).setNumberFormat('@').setValues([[packDateStr_(now), doc]]);
      }
      return { already: already };
    });
    try { logPackAudit_(u, doc, party, p, boxes); } catch (e) {}
    // 4) Update the cached index in place so every phone sees it at once.
    try {
      var idx = packIndexGet_();
      if (idx && idx.docs[doc]) {
        var o = idx.docs[doc], q = 0; o.l.forEach(function (x) { q += x[1]; });
        delete idx.docs[doc];
        idx.stats.pendingDocs--; idx.stats.pendingQty -= q; idx.stats.pendingLines -= o.l.length;
        idx.stats.packedTodayDocs++; idx.stats.packedTodayQty += q;
        if (idx.today.indexOf(doc) < 0) idx.today.push(doc);
        if (idx.wait && !idx.wait[doc]) { idx.wait[doc] = { pd: fmt_(new Date(), 'dd-MM-yyyy'), a: 0, p: o.p || party, q: q, n: o.l.length, nf: 0 }; idx.stats.waitDispatch = (idx.stats.waitDispatch || 0) + 1; }
        idx.ver = String(Date.now());
        packIndexPut_(idx);
      }
    } catch (e) {}
    ['1', '7', '30', '3650'].forEach(function (k) { C_().remove('ov3:' + k); });
    var out = ok_({ doc: doc, already: res.already, boxes: boxes });
    if (p.jobId) C_().put('pack:' + p.jobId, JSON.stringify(out), 21600);
    return out;
  });
}
// Audit trail (who packed what, scanned or typed) in PackProof's own log book.
var PACKLOG_HEAD_ = ['Date', 'Time', 'Packer', 'Doc Number', 'Party', 'SKU', 'Qty', 'Scans', 'Manual', 'Boxes', 'Mode', 'Checklist', 'Time Taken (min)', 'Box Photos', 'Full Box (no photo)'];
function logPackAudit_(u, doc, party, p, boxes) {
  var ss = getLogSheet_(), sh = ss.getSheetByName('Pack Log');
  if (!sh) { sh = ss.insertSheet('Pack Log'); sh.setFrozenRows(1); }
  if (sh.getLastRow() === 0 || sh.getLastColumn() < PACKLOG_HEAD_.length) sh.getRange(1, 1, 1, PACKLOG_HEAD_.length).setValues([PACKLOG_HEAD_]).setFontWeight('bold');
  var now = new Date(), d = fmt_(now, 'dd-MM-yyyy'), t = fmt_(now, 'HH:mm:ss');   // seconds: the audit needs "packed before / after"
  var mode = p.mode === 'swipe' ? 'Swipe' : 'Normal';
  var ck = (Array.isArray(p.checklist) ? p.checklist : []).map(function (x) { return '✓ ' + String(x).slice(0, 80); }).join(' | ');
  var mins = p.secs ? Math.round(parseFloat(p.secs) / 6) / 10 : '';
  var rows = (p.lines || []).map(function (l) {
    return [d, t, u.name, doc, party, String(l.sku || '').toUpperCase(), parseFloat(l.qty) || 0, parseInt(l.scans, 10) || 0, l.manual ? 'Yes' : 'No', boxes, mode, ck, mins, parseInt(p.photos, 10) || 0, parseInt(p.fullBoxes, 10) || 0];
  });
  // Lock: two packers finishing at the same second must not write the same rows.
  if (rows.length) withLock_(20000, function () { var r0 = sh.getLastRow() + 1; ensureRows_(sh, r0 + rows.length - 1); sh.getRange(r0, 1, rows.length, PACKLOG_HEAD_.length).setValues(rows); });
}
// Writing below the sheet's last row fails, so add rows first (in blocks of 500).
function ensureRows_(sh, need) {
  try { var max = sh.getMaxRows(); if (need > max) sh.insertRowsAfter(max, need - max + 500); } catch (e) {}
}

/* =========================================================================
 *  v5 — PRODUCT CATALOG (admin edits on top of the built-in products.json)
 *  Stored as one JSON file in Drive; its version lives in Script Properties
 *  so phones only download it when something changed.
 *    products: { SKU: {name, ean, cases:[..], boxes:[{l,b,h,kg,case}], img, del, isNew, by, at} }
 *    logos:    { COURIER: 'data:image/...' }
 * ========================================================================= */
var DEFAULT_TRAINING_URL_ = 'https://drive.google.com/file/d/1y7Rkf2tyX1VkUO9c3fL6pfJk-leVhr_i/view?usp=sharing';
var DEFAULT_CHECKLIST_ = []; // box checklist is OFF unless the admin adds points
var WAIT_DAYS_ = 30, WAIT_MAX_ = 400;
var CAT_IMG_MAX_ = 60000; // chars of a data URL (~44 KB image)
function validLogo_(s) { return typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) && s.length <= CAT_IMG_MAX_; }
function chunkPut_(key, str, ttl) {
  var c = C_(), n = Math.ceil(str.length / PACK_CHUNK_) || 1, m = {};
  for (var i = 0; i < n; i++) m[key + ':' + i] = str.slice(i * PACK_CHUNK_, (i + 1) * PACK_CHUNK_);
  m[key + ':n'] = String(n);
  try { c.putAll ? c.putAll(m, ttl) : Object.keys(m).forEach(function (k) { c.put(k, m[k], ttl); }); } catch (e) {}
}
function chunkGet_(key) {
  var c = C_(), n = parseInt(c.get(key + ':n') || '0', 10);
  if (!n) return null;
  var parts = [];
  for (var i = 0; i < n; i++) { var p = c.get(key + ':' + i); if (p == null) return null; parts.push(p); }
  return parts.join('');
}
function catalogFolder_() {
  try { return DriveApp.getFolderById(DEFAULT_FOLDER_ID); } catch (e) { return DriveApp.getRootFolder(); }
}
function catalogRead_() {
  var ver = P_().getProperty('PP_CAT_VER') || '0';
  var hit = chunkGet_('cat:' + ver);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var id = P_().getProperty('PP_CAT_FILE'), c = null;
  if (id) { try { c = JSON.parse(DriveApp.getFileById(id).getBlob().getDataAsString()); } catch (e) { c = null; } }
  c = c || {};
  c.ver = c.ver || ver; c.products = c.products || {}; c.logos = c.logos || {};
  chunkPut_('cat:' + c.ver, JSON.stringify(c), 21600);
  return c;
}
function catalogEdit_(fn) {
  return withLock_(20000, function () {
    var c = catalogRead_();
    var r = fn(c);
    c.ver = String(Date.now());
    var str = JSON.stringify(c), props = P_(), id = props.getProperty('PP_CAT_FILE'), f = null;
    if (id) { try { f = DriveApp.getFileById(id); if (f.isTrashed && f.isTrashed()) f = null; } catch (e) { f = null; } }
    if (f && f.setContent) f.setContent(str);
    else {
      if (f) { try { f.setTrashed(true); } catch (e) {} }
      f = catalogFolder_().createFile('PackProof Catalog.json', str);
      props.setProperty('PP_CAT_FILE', f.getId());
    }
    props.setProperty('PP_CAT_VER', c.ver);
    chunkPut_('cat:' + c.ver, str, 21600);
    return r === undefined ? c : r;
  });
}
function cleanSku_(s) { return String(s || '').trim().toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_\-.]/g, '').slice(0, 40); }
function cleanNum_(v, max) { var n = parseFloat(v); return isFinite(n) && n > 0 && n <= max ? Math.round(n * 100) / 100 : 0; }
// Normalises one product row coming from the app (manual form or Excel import).
function cleanProduct_(p) {
  var o = {};
  if (p.name != null) o.name = String(p.name).replace(/\s+/g, ' ').trim().slice(0, 120);
  if (p.ean != null) { var e = String(p.ean).replace(/\D/g, ''); o.ean = /^\d{8,14}$/.test(e) ? e : ''; }
  if (p.cases != null) {
    var cs = (Array.isArray(p.cases) ? p.cases : String(p.cases).split(/[^\d]+/)).map(function (x) { return parseInt(x, 10) || 0; })
      .filter(function (x) { return x > 0 && x <= 100000; });
    o.cases = cs.filter(function (x, i) { return cs.indexOf(x) === i; }).slice(0, 6);
  }
  if (p.boxes != null) {
    o.boxes = (Array.isArray(p.boxes) ? p.boxes : []).slice(0, 8).map(function (b) {
      var x = { l: cleanNum_(b.l, 1000), b: cleanNum_(b.b, 1000), h: cleanNum_(b.h, 1000), kg: cleanNum_(b.kg, 1000) };
      var cc = parseInt(b.case, 10); if (cc > 0 && cc <= 100000) x.case = cc;
      return x;
    }).filter(function (b) { return b.l || b.b || b.h || b.kg; });
  }
  if (p.img != null) { if (p.img === '' || validLogo_(p.img)) o.img = p.img; else throw new Error('Photo bahut badi hai / format galat'); }
  return o;
}
function getCatalog(token, have) {
  return api_(token, false, function () {
    var ver = P_().getProperty('PP_CAT_VER') || '0';
    if (have && String(have) === ver) return ok_({ same: true, ver: ver });
    var c = catalogRead_();
    return ok_({ ver: c.ver, products: c.products, logos: c.logos });
  });
}
// data = {upsert:[{sku,...}], remove:[sku]}
function adminSaveProducts(token, data) {
  return api_(token, true, function (u) {
    data = data || {};
    var up = Array.isArray(data.upsert) ? data.upsert : [], rm = Array.isArray(data.remove) ? data.remove : [];
    if (up.length > 600) return fail_('Ek baar me max 600 rows');
    var clean = [];
    for (var i = 0; i < up.length; i++) {
      var sku = cleanSku_(up[i].sku);
      if (!/^[A-Z0-9][A-Z0-9_\-.]{2,39}$/.test(sku)) return fail_('SKU galat: ' + String(up[i].sku || '(khali)').slice(0, 40));
      try { clean.push([sku, cleanProduct_(up[i])]); } catch (e) { return fail_(sku + ': ' + e.message); }
    }
    var r = catalogEdit_(function (c) {
      var n = 0;
      clean.forEach(function (x) {
        var cur = c.products[x[0]] || {};
        Object.keys(x[1]).forEach(function (k) { cur[k] = x[1][k]; });
        delete cur.del; delete cur.isNew;
        cur.by = u.name; cur.at = fmt_(new Date(), 'dd-MM-yyyy HH:mm');
        c.products[x[0]] = cur; n++;
      });
      rm.forEach(function (s) { var k = cleanSku_(s); if (k) { c.products[k] = { del: 1, by: u.name, at: fmt_(new Date(), 'dd-MM-yyyy HH:mm') }; n++; } });
      return { n: n, ver: c.ver };
    });
    var c2 = catalogRead_();
    return ok_({ saved: r.n, ver: c2.ver, products: c2.products, logos: c2.logos });
  });
}
// Any packer: a SKU the master does not know yet (photo + EAN + name). Admin reviews it later.
function addNewSku(token, p) {
  return api_(token, false, function (u) {
    p = p || {};
    var sku = cleanSku_(p.sku);
    if (!/^[A-Z0-9][A-Z0-9_\-.]{2,39}$/.test(sku)) return fail_('SKU sahi likho (jaise DT_SUN_VITC_30G)');
    var o;
    try { o = cleanProduct_({ name: p.name, ean: p.ean, img: p.img, cases: p.cases }); } catch (e) { return fail_(e.message); }
    if (p.ean && !o.ean) return fail_('EAN 8–14 digit ka hona chahiye');
    if (!o.img && !o.ean) return fail_('Photo ya EAN me se kuch to do');
    var res = catalogEdit_(function (c) {
      var cur = c.products[sku];
      if (cur && !cur.del && !cur.isNew && u.role !== 'admin') {
        // Existing (admin-made) entry: a packer may only fill what is missing.
        ['ean', 'img', 'name'].forEach(function (k) { if (o[k] && !cur[k]) cur[k] = o[k]; });
        if (o.cases && o.cases.length && !(cur.cases && cur.cases.length)) cur.cases = o.cases;
      } else {
        cur = cur && !cur.del ? cur : {};
        Object.keys(o).forEach(function (k) { if (o[k] !== '' && !(Array.isArray(o[k]) && !o[k].length)) cur[k] = o[k]; });
        if (u.role !== 'admin') cur.isNew = 1;
      }
      cur.by = u.name; cur.at = fmt_(new Date(), 'dd-MM-yyyy HH:mm');
      c.products[sku] = cur;
      return { ver: c.ver, p: cur };
    });
    return ok_({ sku: sku, ver: res.ver, product: res.p });
  });
}
function setCourierLogo(token, name, logo) {
  return api_(token, true, function () {
    name = cleanName_(name);
    if (!name) return fail_('Courier naam likho');
    if (logo && !validLogo_(logo)) return fail_('Logo PNG/JPG/WEBP chhota hona chahiye (max 40 KB)');
    var ver = catalogEdit_(function (c) { if (logo) c.logos[name.toUpperCase()] = logo; else delete c.logos[name.toUpperCase()]; return c.ver; });
    return ok_({ ver: ver });
  });
}

/* =========================================================================
 *  v5 — DISPATCH CHECK (packed DOCs that have not left the floor yet)
 *  Role 'dispatch' (or admin). Result goes to the log book, tab "Dispatch Check".
 * ========================================================================= */
var DCHK_HEAD_ = ['Date', 'Time', 'Checked By', 'Doc Number', 'Party', 'Packed On', 'Result', 'Note'];
var SENT_MAX_ = 1500;
function needDispatch_(u) { if (u.role !== 'admin' && u.role !== 'dispatch') throw AuthErr_('Sirf Dispatch / Admin ye dekh sakta hai'); }
function dchkKey_() { return 'dchk:' + fmt_(new Date(), 'yyyyMMdd'); }
function getDispatchList(token) {
  return api_(token, false, function (u) {
    // Read-only list: every logged-in user (packers too) can see dispatch status.
    // Marking Mila / Nahi mila (dispatchCheck) stays Dispatch / Admin only.
    var idx = packIndex_();
    var checks = {}; try { checks = JSON.parse(C_().get(dchkKey_()) || '{}'); } catch (e) {}
    return ok_({ wait: idx.wait || {}, sent: idx.sent || {}, checks: checks, at: idx.at, ts: idx.ts, canCheck: u.role === 'admin' || u.role === 'dispatch' });
  });
}
function dispatchCheck(token, docRaw, found, note) {
  return api_(token, false, function (u) {
    needDispatch_(u);
    var doc = canonDoc_(docRaw);
    if (!doc) return fail_('Doc number galat hai');
    note = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    var idx = packIndexGet_(), w = idx && idx.wait ? idx.wait[doc] : null;
    var now = new Date();
    var checks = withLock_(10000, function () {
      var m = {}; try { m = JSON.parse(C_().get(dchkKey_()) || '{}'); } catch (e) {}
      m[doc] = { f: found ? 1 : 0, by: u.name, t: fmt_(now, 'HH:mm'), n: note };
      C_().put(dchkKey_(), JSON.stringify(m), 21600 * 4);
      return m;
    });
    try {
      var ss = getLogSheet_(), sh = ss.getSheetByName('Dispatch Check');
      if (!sh) { sh = ss.insertSheet('Dispatch Check'); sh.getRange(1, 1, 1, DCHK_HEAD_.length).setValues([DCHK_HEAD_]).setFontWeight('bold'); sh.setFrozenRows(1); }
      sh.appendRow([fmt_(now, 'dd-MM-yyyy'), fmt_(now, 'HH:mm'), u.name, doc, w ? w.p : '', w ? w.pd : '', found ? 'Mila' : 'Nahi mila', note]);
    } catch (e) {}
    return ok_({ doc: doc, check: checks[doc] });
  });
}


/* =========================================================================
 *  v5.4 — PHOTO MISSING + MESSAGES (packer <-> admin)
 * ========================================================================= */
var NOPHOTO_DAYS_ = 7, NOPHOTO_MAX_ = 200;
// DOCs that have at least one photo logged (upload log "Uploads" tab, last 5000 rows).
function loggedDocs_() {
  var m = {}, books = [];
  try { var id = P_().getProperty('PP_LOG_SHEET_ID'); if (id) books.push(SpreadsheetApp.openById(id)); } catch (e) {}
  var pv = prevLogBook_(); if (pv) books.push(pv);
  books.forEach(function (ss) {
    try {
      var sh = ss.getSheetByName('Uploads'); if (!sh) return;
      var last = sh.getLastRow(); if (last < 2) return;
      var from = Math.max(2, last - 4999);
      var wide = sh.getLastColumn() >= 8;
      sh.getRange(from, 3, last - from + 1, wide ? 6 : 2).getValues().forEach(function (r) {
        var d = canonDoc_(r[0]); if (!d || (parseInt(r[1], 10) || 0) <= 0) return;
        var noCk = wide && /^no$/i.test(String(r[5]).trim());
        if (!noCk) m[d] = 1; else if (m[d] !== 1) m[d] = 'ck';
      });
    } catch (e) {}
  });
  return m;
}
/* =========================================================================
 *  v6 — PHOTO MISSING REPORT (admin, any date range)
 *  Packed (PACKING tab / PI "Done") between two dates, but PackProof has no
 *  photo (or no checklist photo) for it. PI "Uploads" = Yes also counts as a
 *  photo (older app). Written to the "Photo Missing" tab of the Upload Log book.
 * ========================================================================= */
var PM_MAX_ = 5000, PM_HEAD_ = ['DOC', 'Party', 'Pack date', 'Courier', 'Dispatch date', 'Kya missing', 'Packer', 'Din'];
function loggedDocsAll_() {
  var m = {}, books = [];
  try { var id = P_().getProperty('PP_LOG_SHEET_ID'); if (id) books.push(SpreadsheetApp.openById(id)); } catch (e) {}
  var pv = prevLogBook_(); if (pv) books.push(pv);
  books.forEach(function (ss) {
    try {
      var sh = ss.getSheetByName('Uploads'); if (!sh) return;
      var last = sh.getLastRow(); if (last < 2) return;
      var wide = sh.getLastColumn() >= 8;
      sh.getRange(2, 3, last - 1, wide ? 6 : 2).getValues().forEach(function (r) {
        var d = canonDoc_(r[0]); if (!d || (parseInt(r[1], 10) || 0) <= 0) return;
        var noCk = wide && /^no$/i.test(String(r[5]).trim());
        if (!noCk) m[d] = 1; else if (m[d] !== 1) m[d] = 'ck';
      });
    } catch (e) {}
  });
  return m;
}
function packersByDoc_() {
  var m = {};
  try {
    var id = P_().getProperty('PP_LOG_SHEET_ID'); if (!id) return m;
    var sh = SpreadsheetApp.openById(id).getSheetByName('Pack Log'); if (!sh) return m;
    tailRows_(sh, 4, 200000).forEach(function (r) { var d = canonDoc_(r[3]); if (d && r[2]) m[d] = String(r[2]).slice(0, 40); });
  } catch (e) {}
  return m;
}
function isoDay_(s) {
  var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
function photoMissing_(from, to) {
  var s = settings_(), ss = SpreadsheetApp.openById(s.orderSheetId), tabs = packTabs_(ss);
  var piInfo = {}, packDay = {}, done = {};
  if (tabs.pi && tabs.pi.getLastRow() > 1) {
    var pc = piCols_(headIdx_(tabs.pi));
    if (pc.doc >= 0) {
      var w = Math.max(pc.doc, pc.packing, pc.dispatch, pc.dispatchDate, pc.date, pc.uploads, pc.party) + 1;
      tailRows_(tabs.pi, w, SCAN_PI_ROWS_).forEach(function (r) {
        var d = canonDoc_(r[pc.doc]); if (!d) return;
        if (pc.packing >= 0 && /^done$/i.test(String(r[pc.packing]).trim())) done[d] = 1;
        var ddv = pc.dispatchDate >= 0 ? r[pc.dispatchDate] : '';
        piInfo[d] = { c: pc.dispatch >= 0 ? String(r[pc.dispatch] || '').trim().slice(0, 30) : '',
          dt: pc.date >= 0 ? parseSheetDate_(r[pc.date]) : null,
          up: pc.uploads >= 0 && /^yes$/i.test(String(r[pc.uploads]).trim()) ? 1 : 0,
          p: pc.party >= 0 ? cellStr_(r[pc.party]).slice(0, 60) : '',
          dd: ddv instanceof Date ? fmt_(ddv, 'dd-MM-yyyy') : String(ddv || '').trim().slice(0, 16) };
      });
    }
  }
  if (tabs.packing && tabs.packing.getLastRow() > 1) {
    tailRows_(tabs.packing, 2, SCAN_PI_ROWS_).forEach(function (r) {
      var d = canonDoc_(r[1]); if (!d) return;
      done[d] = 1; var pdt = parseSheetDate_(r[0]); if (pdt) packDay[d] = pdt;
    });
  }
  var logged = loggedDocsAll_(), packers = packersByDoc_(), rows = [], today = new Date(), more = false;
  today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  var end = new Date(to.getTime() + 864e5 - 1), nDone = 0;
  Object.keys(done).forEach(function (d) {
    var pi = piInfo[d], pd = packDay[d] || (pi && pi.dt) || null;
    if (!pd || pd < from || pd > end) return;
    nDone++;
    if (logged[d] === 1) return;
    if (pi && pi.up && logged[d] !== 'ck') return;
    if (rows.length >= PM_MAX_) { more = true; return; }
    rows.push({ doc: d, party: pi ? pi.p : '', pd: fmt_(pd, 'dd-MM-yyyy'), t: pd.getTime(), c: pi ? pi.c : '', dd: pi ? pi.dd : '',
      miss: logged[d] === 'ck' ? 'checklist' : 'photo', by: packers[d] || '', a: Math.max(0, Math.round((today - pd) / 864e5)) });
  });
  rows.sort(function (a, b) { return a.t - b.t || a.doc.localeCompare(b.doc); });
  return { rows: rows, packed: nDone, more: more };
}
function adminPhotoMissing(token, fromIso, toIso, writeSheet) {
  return api_(token, true, function () {
    var from = isoDay_(fromIso), to = isoDay_(toIso);
    if (!from || !to) return fail_('Tareekh sahi nahi hai');
    if (to < from) { var x = from; from = to; to = x; }
    if (to - from > 400 * 864e5) return fail_('Ek baar me 400 din tak ka report');
    var key = 'pm:' + fmt_(from, 'yyyyMMdd') + ':' + fmt_(to, 'yyyyMMdd'), hit = writeSheet ? null : chunkGet_(key);
    var res = hit ? JSON.parse(hit) : photoMissing_(from, to);
    if (!hit) { try { chunkPut_(key, JSON.stringify(res), 120); } catch (e) {} }
    var url = '';
    if (writeSheet) {
      var ss = getLogSheet_(), sh = ss.getSheetByName('Photo Missing') || ss.insertSheet('Photo Missing');
      sh.clear();
      sh.getRange(1, 1, 1, 1).setValue('Photo missing · pack date ' + fmt_(from, 'dd-MM-yyyy') + ' se ' + fmt_(to, 'dd-MM-yyyy') + ' · ' + res.rows.length + ' DOC · bana ' + fmt_(new Date(), 'dd-MM-yyyy HH:mm')).setFontWeight('bold');
      sh.getRange(2, 1, 1, PM_HEAD_.length).setValues([PM_HEAD_]).setFontWeight('bold');
      if (res.rows.length) {
        ensureRows_(sh, res.rows.length + 2);
        sh.getRange(3, 1, res.rows.length, PM_HEAD_.length).setNumberFormat('@').setValues(res.rows.map(function (r) {
          return [r.doc, r.party, r.pd, r.c, r.dd, r.miss === 'checklist' ? 'Sirf checklist nahi' : 'Photo nahi', r.by, String(r.a)]; }));
      }
      sh.setFrozenRows(2);
      url = ss.getUrl() + '#gid=' + sh.getSheetId();
    }
    return ok_({ rows: res.rows, packed: res.packed, more: res.more, url: url, from: fmt_(from, 'dd-MM-yyyy'), to: fmt_(to, 'dd-MM-yyyy') });
  });
}

// Remove a DOC from the cached "no photo" list as soon as its photos are logged.
function clearNoPhoto_(doc) {
  try {
    var idx = packIndexGet_();
    if (idx && idx.nophoto && idx.nophoto[doc]) {
      delete idx.nophoto[doc]; idx.stats.noPhoto = Object.keys(idx.nophoto).length; idx.ver = String(Date.now());
      packIndexPut_(idx);
    }
  } catch (e) {}
}
function getNoPhotoList(token) {
  return api_(token, false, function () {
    var idx = packIndex_();
    return ok_({ nophoto: idx.nophoto || {}, at: idx.at });
  });
}

// Messages: one conversation per packer (thread id = packer's user id) with all admins.
// NOT saved anywhere: no sheet, no Drive, no Script Properties. They live only in the
// temporary server cache and are dropped automatically after MSG_LIFE_MS_ (6 hours).
var MSG_KEEP_ = 400, MSG_MAX_LEN_ = 500, MSG_LIFE_MS_ = 6 * 3600 * 1000;
function msgAll_() {
  var raw = chunkGet_('msgs'), list = [];
  if (raw) { try { list = JSON.parse(raw) || []; } catch (e) { list = []; } }
  var cut = Date.now() - MSG_LIFE_MS_;
  return list.filter(function (m) { return m && m.ts > cut; });
}
function msgVisible_(u, m) { return u.role === 'admin' || m.t === u.id; }
function sendMessage(token, text, threadId, docRaw) {
  return api_(token, false, function (u) {
    var x = String(text || '').replace(/\r/g, '').trim().slice(0, MSG_MAX_LEN_);
    if (!x) return fail_('Message khaali hai');
    var t, tn;
    if (u.role === 'admin') {
      var tu = users_().filter(function (y) { return y.id === threadId; })[0];
      if (!tu) return fail_('Packer nahi mila');
      t = tu.id; tn = tu.name;
    } else { t = u.id; tn = u.name; }
    var doc = docRaw ? (canonDoc_(docRaw) || '') : '';
    var now = new Date(), m = { i: Utilities.getUuid().slice(0, 12), t: t, tn: tn, u: u.id, n: u.name, r: u.role, x: x, d: doc, ts: now.getTime() };
    withLock_(15000, function () {
      var list = msgAll_(); list.push(m);
      if (list.length > MSG_KEEP_) list = list.slice(list.length - MSG_KEEP_);
      chunkPut_('msgs', JSON.stringify(list), 21600);   // cache only — gone after 6 h
    });
    return ok_({ msg: m });
  });
}
// Names + profile photos for the chat. Admin: everyone. Packer / dispatch: self + admins.
function getMsgPeople(token) {
  return api_(token, false, function (u) {
    var list = users_().filter(function (y) { return u.role === 'admin' || y.id === u.id || y.role === 'admin'; });
    return ok_({ people: list.map(function (y) { var p = publicUser_(y); return { id: p.id, name: p.name, gender: p.gender, role: p.role, color: p.color, photo: p.photo }; }) });
  });
}
function getMessages(token, since) {
  return api_(token, false, function (u) {
    var s = Number(since) || 0;
    var out = msgAll_().filter(function (m) { return m.ts > s && msgVisible_(u, m); });
    return ok_({ msgs: out.slice(-300), now: Date.now() });
  });
}

/* =========================================================================
 *  v6 — INVENTORY AUDIT (phone)
 *  - Reads the Uniware inventory sheet (FG / MM / PM tab). NEVER writes to it.
 *  - Auditor counts shelf by shelf (Shelf + SKU + Batch). Blind: no Expected while counting.
 *  - Expected (per SKU, at the moment a SKU was counted):
 *        with "Pendency" column:  ATP + Pendency − packed after the sheet update
 *        without (FG today):      ATP + pending orders (made before the sheet update)
 *                                 + packed after the update of those orders − all packed after the update
 *    Batch level is an estimate (earliest expiry first); the SKU total is the real check.
 *  - One open audit per tab; a second auditor joins it. Stored as a JSON file in Drive,
 *    report in the "PackProof Audit" book (tabs: Audit Log, Packed, one tab per audit).
 * ========================================================================= */
var AUD_TABS_ = ['FG', 'MM', 'PM'], AUD_KEEP_TABS_ = 24, AUD_LIST_MAX_ = 40, AUD_PEND_DAYS_ = 90;
var AUD_LOG_HEAD_ = ['Audit ID', 'Tab', 'Shuru', 'Shuru kiya', 'Sheet update', 'Hisaab', 'Status', 'Submit', 'Rows', 'Gini', 'Barabar', 'Kam', 'Zyada', 'SKU kam (qty)', 'SKU zyada (qty)', 'Band kiya'];
var AUD_PACK_HEAD_ = ['Audit ID', 'DOC', 'SKU', 'Qty', 'Pack time', 'Shelf (andaza)', 'Batch (andaza)', 'Vendor Batch (andaza)'];
// Not AuthErr_: a wrong role must not log the phone out, only refuse.
function needAudit_(u) { if (u.role !== 'admin' && u.role !== 'auditor') throw new Error('Sirf Auditor / Admin audit kar sakta hai'); }
function skuKey_(x) { return String(x == null ? '' : x).toUpperCase().replace(/\s+/g, ''); }
function numOf_(v) { if (typeof v === 'number') return v; var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '').trim()); return isFinite(n) ? n : NaN; }
function timeOf_(v) {
  if (v instanceof Date) return [v.getHours(), v.getMinutes(), v.getSeconds()];
  var m = String(v || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/); return m ? [+m[1], +m[2], m[3] == null ? -1 : +m[3]] : null;
}
// Sheet date + time -> ms. Times without seconds mean "some time in that minute".
function dayTime_(dv, tv) { var d = parseSheetDate_(dv); if (!d) return 0; var t = timeOf_(tv); if (t) d.setHours(t[0], t[1], Math.max(0, t[2] || 0), 0); return d.getTime(); }
// A pack time from the log: the END of its second / minute, so a count made in the
// same second as the pack is treated as "before the pack" (the item was still on the shelf).
function packTime_(dv, tv) {
  var ms = dayTime_(dv, tv), t = timeOf_(tv); if (!ms) return 0;
  if (tv instanceof Date) { var sec = tv.getSeconds(); return ms + (sec ? 999 : 59999); }
  return ms + (t && t[2] >= 0 ? 999 : 59999);
}
function dayStart_(ms) { var d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
function expMs_(s) { var d = parseSheetDate_(s); return d ? d.getTime() : 9e15; }
function audList_() { return getJSON_('PP_AUDITS', []) || []; }
function audListSave_(l) { setJSON_('PP_AUDITS', l.slice(0, AUD_LIST_MAX_)); }
function audFolder_() {
  try { return getOrCreateChild_(DriveApp.getFolderById(DEFAULT_FOLDER_ID), 'PackProof Audit', false); } catch (e) { return DriveApp.getRootFolder(); }
}
function audRead_(fileId) {
  var hit = chunkGet_('aud:' + fileId);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var a = JSON.parse(DriveApp.getFileById(fileId).getBlob().getDataAsString());
  chunkPut_('aud:' + fileId, JSON.stringify(a), 21600);
  return a;
}
function audWrite_(a) {
  var str = JSON.stringify(a);
  if (a.f) DriveApp.getFileById(a.f).setContent(str);
  else { a.f = audFolder_().createFile('Audit ' + a.id + '.json', '{}').getId(); str = JSON.stringify(a); DriveApp.getFileById(a.f).setContent(str); }
  chunkPut_('aud:' + a.f, str, 21600);
}
function audEntry_(id) { return audList_().filter(function (x) { return x.id === id; })[0] || null; }
function audBook_() {
  var props = P_(), id = props.getProperty('PP_AUDIT_BOOK_ID'), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('PackProof Audit');
    props.setProperty('PP_AUDIT_BOOK_ID', ss.getId());
    try { DriveApp.getFileById(ss.getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    var first = ss.getSheets()[0]; first.setName('Audit Log');
    first.getRange(1, 1, 1, AUD_LOG_HEAD_.length).setValues([AUD_LOG_HEAD_]).setFontWeight('bold'); first.setFrozenRows(1);
  }
  return ss;
}

// Reads one tab of the inventory sheet. Columns are found by name (order can change).
function invRead_(tab) {
  var s = settings_();
  if (!s.inventorySheetId) throw new Error('Inventory sheet set nahi hai (Admin > Order Sheet & App Settings)');
  var ss;
  try { ss = SpreadsheetApp.openById(s.inventorySheetId); } catch (e) { throw new Error('Inventory sheet nahi khuli — ' + myEmail_() + ' ke saath Viewer share karo'); }
  var sh = tabByName_(ss, tab);
  if (!sh) throw new Error('Inventory sheet me "' + tab + '" tab nahi mila');
  var last = sh.getLastRow(), lc = Math.min(sh.getLastColumn(), 30);
  if (last < 1 || lc < 1) throw new Error('"' + tab + '" tab khaali hai');
  var vals = sh.getRange(1, 1, last, lc).getValues(), hd = vals[0].map(normHead_);
  var c = { sku: findCol_(hd, [/^SKUCODE$/, /^SKU/]), name: findCol_(hd, [/^ITEMNAME/, /^NAME$/, /^PRODUCT/, /^ITEM/]),
    shelf: findCol_(hd, [/^SHELF/, /^BIN/, /^LOCATION/]), batch: findCol_(hd, [/^BATCH$/, /^BATCHCODE/, /^BATCHNO/]),
    type: findCol_(hd, [/^TYPE$/, /^INVENTORYTYPE/]), atp: findCol_(hd, [/^AVAILABLE/, /^ATP/, /^QTY$/, /^QUANTITY/]),
    exp: findCol_(hd, [/^BATCHEXPIRY/, /^EXPIRY/]), vb: findCol_(hd, [/^VENDORBATCH/]), img: findCol_(hd, [/^IMAGE/]),
    pend: findCol_(hd, [/^PENDENCY/]) };
  if (c.sku < 0 || c.atp < 0) throw new Error('"' + tab + '" tab me "Sku Code" aur "Available (ATP)" column nahi mila');
  var rows = [], byK = {}, bad = [], skipped = 0;
  for (var i = 1; i < vals.length; i++) {
    var r = vals[i], sku = String(r[c.sku] == null ? '' : r[c.sku]).trim().toUpperCase();
    if (!sku) continue;
    if (c.type >= 0) { var ty = String(r[c.type] || '').trim().toUpperCase(); if (ty && ty.indexOf('GOOD') < 0) { skipped++; continue; } }
    var q = numOf_(r[c.atp]);
    if (!isFinite(q)) { bad.push({ row: i + 1, sku: sku, v: String(r[c.atp]).slice(0, 20) }); q = 0; }
    var shelf = c.shelf >= 0 ? String(r[c.shelf] || '').trim().toUpperCase() : '';
    var batch = c.batch >= 0 ? String(r[c.batch] || '').trim() : '';
    var k = shelf + '|' + skuKey_(sku) + '|' + batch;
    var pend = c.pend >= 0 ? numOf_(r[c.pend]) : NaN;
    if (byK[k]) { byK[k].q += q; if (isFinite(pend)) byK[k].pn = (byK[k].pn || 0) + pend; continue; }
    var img = c.img >= 0 ? String(r[c.img] || '').trim() : '';
    var o = { k: k, sh: shelf, s: sku, n: c.name >= 0 ? cellStr_(r[c.name]).slice(0, 90) : '', b: batch,
      vb: c.vb >= 0 ? cellStr_(r[c.vb]).slice(0, 40) : '', e: c.exp >= 0 ? cellStr_(r[c.exp]) : '', q: q };
    if (isFinite(pend)) o.pn = pend;
    if (/^https:\/\//.test(img)) o.im = img.slice(0, 300);
    byK[k] = o; rows.push(o);
  }
  rows.sort(function (a, b) { return a.sh.localeCompare(b.sh, undefined, { numeric: true }) || a.s.localeCompare(b.s) || expMs_(a.e) - expMs_(b.e); });
  var ver = contentVer_(JSON.stringify(rows.map(function (x) { return [x.k, x.q, x.pn]; })));
  return { rows: rows, bad: bad, skipped: skipped, hasPend: c.pend >= 0, ver: ver, fileId: s.inventorySheetId };
}
// When did the sheet's DATA last change? (opening it or formatting doesn't count)
function invSeen_(tab, inv) {
  var seen = getJSON_('PP_INV_SEEN', {}) || {}, x = seen[tab], now = Date.now();
  if (x && x.v === inv.ver) return x.at;
  var at = now;
  try { var lu = DriveApp.getFileById(inv.fileId).getLastUpdated().getTime(); if (lu && lu <= now) at = lu; } catch (e) {}
  if (x && x.at && at < x.at) at = now;   // data changed after our last look: it can't be older than that
  seen[tab] = { v: inv.ver, at: at };
  setJSON_('PP_INV_SEEN', seen);
  return at;
}

// Order sheet: DOC -> {c: created ms, l: {SKU: qty}}, DOCs packed, pack day (PACKING tab).
function audOrders_() {
  var s = settings_(), ss = SpreadsheetApp.openById(s.orderSheetId), tabs = packTabs_(ss);
  if (!tabs.data) throw new Error('Order sheet me DATA tab nahi mila');
  var done = {}, packDay = {}, docs = {};
  if (tabs.pi && tabs.pi.getLastRow() > 1) {
    var pc = piCols_(headIdx_(tabs.pi));
    if (pc.doc >= 0 && pc.packing >= 0) tailRows_(tabs.pi, Math.max(pc.doc, pc.packing) + 1, SCAN_PI_ROWS_).forEach(function (r) {
      var d = canonDoc_(r[pc.doc]); if (d && /^done$/i.test(String(r[pc.packing]).trim())) done[d] = 1;
    });
  }
  if (tabs.packing && tabs.packing.getLastRow() > 1) tailRows_(tabs.packing, 2, SCAN_PI_ROWS_).forEach(function (r) {
    var d = canonDoc_(r[1]); if (!d) return; done[d] = 1;
    var pd = parseSheetDate_(r[0]); if (pd && (!packDay[d] || pd < packDay[d])) packDay[d] = pd;
  });
  var dc = dataCols_(headIdx_(tabs.data));
  if (dc.doc < 0 || dc.sku < 0 || dc.qty < 0) throw new Error('DATA tab me DOC No. / SKU / Qty column nahi mila');
  tailRows_(tabs.data, Math.max(dc.doc, dc.sku, dc.qty, dc.date, dc.time) + 1, SCAN_DATA_ROWS_).forEach(function (r) {
    var d = canonDoc_(r[dc.doc]); if (!d) return;
    var o = docs[d] || (docs[d] = { c: dc.date >= 0 ? dayTime_(r[dc.date], dc.time >= 0 ? r[dc.time] : '') : 0, l: {} });
    var k = skuKey_(r[dc.sku]); if (!k) return;
    var q = numOf_(r[dc.qty]); if (isFinite(q)) o.l[k] = (o.l[k] || 0) + q;
  });
  return { done: done, packDay: packDay, docs: docs };
}
// Pack Log (PackProof): DOC -> {t: first pack time, l: {SKU: qty}} (a repeated submit is not counted twice).
function packLogByDoc_() {
  var out = {}, id = P_().getProperty('PP_LOG_SHEET_ID'); if (!id) return out;
  var sh = null; try { sh = SpreadsheetApp.openById(id).getSheetByName('Pack Log'); } catch (e) {}
  if (!sh) return out;
  tailRows_(sh, 7, 100000).forEach(function (r) {
    var d = canonDoc_(r[3]); if (!d) return;
    var t = packTime_(r[0], r[1]); if (!t) return;
    var x = out[d];
    if (!x || t < x.t) x = out[d] = { t: t, l: {} };
    if (t !== x.t) return;
    var k = skuKey_(r[5]), q = numOf_(r[6]); if (k && isFinite(q)) x.l[k] = (x.l[k] || 0) + q;
  });
  return out;
}
// Everything packed after the sheet update (sMs) up to untilMs.
//   ev:  [{d, s, q, t, c, nt}]  (nt = time not known, PACKING tab only)
//   amb: DOCs packed on the same day as the sheet update but not by PackProof (time unknown: not counted)
function audPacked_(sMs, untilMs, o) {
  o = o || audOrders_();
  var pl = packLogByDoc_(), ev = [], amb = [], sDay = dayStart_(sMs);
  Object.keys(pl).forEach(function (d) {
    var x = pl[d]; if (x.t <= sMs || x.t > untilMs) return;
    var c = o.docs[d] ? o.docs[d].c : 0;
    Object.keys(x.l).forEach(function (k) { ev.push({ d: d, s: k, q: x.l[k], t: x.t, c: c }); });
  });
  Object.keys(o.done).forEach(function (d) {
    if (pl[d]) return;
    var pd = o.packDay[d], od = o.docs[d]; if (!pd || !od) return;
    var pt = pd.getTime(); if (pt < sDay || pt > untilMs) return;
    if (pt === sDay) { var q = 0; Object.keys(od.l).forEach(function (k) { q += od.l[k]; }); amb.push({ d: d, pd: fmt_(pd, 'dd-MM-yyyy'), q: q, l: od.l }); return; }
    Object.keys(od.l).forEach(function (k) { ev.push({ d: d, s: k, q: od.l[k], t: pt, c: od.c, nt: 1 }); });
  });
  ev.sort(function (a, b) { return a.t - b.t || a.d.localeCompare(b.d); });
  return { ev: ev, amb: amb };
}
// Pending (not packed) order qty per SKU, of orders made before the sheet update.
function audPendingBefore_(sMs, o) {
  var out = {}, from = sMs - AUD_PEND_DAYS_ * 864e5;
  Object.keys(o.docs).forEach(function (d) {
    if (o.done[d]) return;
    var x = o.docs[d]; if (x.c && (x.c > sMs || x.c < from)) return;
    Object.keys(x.l).forEach(function (k) { out[k] = (out[k] || 0) + x.l[k]; });
  });
  return out;
}

function auditHome(token) {
  return api_(token, false, function (u) {
    needAudit_(u);
    var l = audList_().map(function (x) { return { id: x.id, tab: x.tab, st: x.st, at: x.at, by: x.by, sheetAt: x.sheetAt, n: x.n || 0, done: x.done || 0, sum: x.sum || null }; });
    var book = P_().getProperty('PP_AUDIT_BOOK_ID');
    return ok_({ list: l, tabs: AUD_TABS_, admin: u.role === 'admin', book: book ? 'https://docs.google.com/spreadsheets/d/' + book + '/edit' : '' });
  });
}
// Start an audit of one tab (or join the one already open for it).
function auditStart(token, tab) {
  return api_(token, false, function (u) {
    needAudit_(u);
    tab = String(tab || '').trim().toUpperCase();
    if (AUD_TABS_.indexOf(tab) < 0) return fail_('Tab galat hai');
    var open = audList_().filter(function (x) { return x.tab === tab && x.st === 'open'; })[0];
    if (open) return ok_({ audit: audForCount_(audRead_(open.f)), joined: true });
    // Slow reads before the lock.
    var inv = invRead_(tab);
    if (!inv.rows.length) return fail_('"' + tab + '" tab me koi GOOD_INVENTORY row nahi mili');
    var now = Date.now(), sheetAt = invSeen_(tab, inv), mode = inv.hasPend ? 'pend' : 'data', pend = {};
    if (mode === 'pend') {
      // Pendency per SKU: the same number on every batch row = count once, different numbers = add up.
      var seen = {};
      inv.rows.forEach(function (r) { var k = skuKey_(r.s); if (r.pn == null) return; (seen[k] = seen[k] || []).push(r.pn); });
      Object.keys(seen).forEach(function (k) { var a = seen[k], same = a.every(function (v) { return v === a[0]; }); pend[k] = same ? a[0] : a.reduce(function (p, q) { return p + q; }, 0); });
    } else {
      pend = audPendingBefore_(sheetAt, audOrders_());
    }
    return withLock_(20000, function () {
      var l = audList_(), again = l.filter(function (x) { return x.tab === tab && x.st === 'open'; })[0];
      if (again) return ok_({ audit: audForCount_(audRead_(again.f)), joined: true });
      var id = fmt_(new Date(now), 'yyyyMMdd-HHmm') + '-' + tab;
      if (l.some(function (x) { return x.id === id; })) id += '-' + Math.floor(Math.random() * 90 + 10);
      var a = { id: id, tab: tab, st: 'open', at: now, by: u.name, sheetAt: sheetAt, mode: mode, pend: pend,
        rows: inv.rows, bad: inv.bad, skipped: inv.skipped, counts: {}, extra: [], f: '' };
      audWrite_(a);
      l.unshift({ id: id, tab: tab, st: 'open', at: now, by: u.name, sheetAt: sheetAt, f: a.f, n: inv.rows.length, done: 0 });
      audListSave_(l);
      return ok_({ audit: audForCount_(a), joined: false });
    });
  });
}
// What the auditor's phone gets: NO expected numbers (blind count).
function audForCount_(a) {
  return { id: a.id, tab: a.tab, st: a.st, at: a.at, by: a.by, sheetAt: a.sheetAt, mode: a.mode,
    rows: a.rows.map(function (r) { return { k: r.k, sh: r.sh, s: r.s, n: r.n, b: r.b, vb: r.vb, e: r.e, im: r.im || '' }; }),
    counts: a.counts, extra: a.extra, bad: a.bad || [], skipped: a.skipped || 0 };
}
function auditGet(token, id) {
  return api_(token, false, function (u) {
    needAudit_(u);
    var e = audEntry_(id); if (!e) return fail_('Audit nahi mila');
    return ok_({ audit: audForCount_(audRead_(e.f)) });
  });
}
// Save counts. counts = {rowKey: [qty, countedAtMs]} (qty null = remove); extra = [{k, sh, s, b, q, at}] (q null = remove)
function auditSave(token, id, counts, extra) {
  return api_(token, false, function (u) {
    needAudit_(u);
    var e = audEntry_(id); if (!e) return fail_('Audit nahi mila');
    return withLock_(20000, function () {
      var a = audRead_(e.f);
      if (a.st !== 'open') return fail_('Ye audit submit ho chuka hai', 'NOT_OPEN');
      var now = Date.now(), keys = {}; a.rows.forEach(function (r) { keys[r.k] = 1; });
      function when(t) { t = Number(t) || now; return Math.min(now, Math.max(a.at, t)); }
      Object.keys(counts || {}).forEach(function (k) {
        if (!keys[k]) return;
        var v = counts[k]; if (!Array.isArray(v)) v = [v, now];
        if (v[0] === null || v[0] === '') { delete a.counts[k]; return; }
        var q = numOf_(v[0]); if (!isFinite(q) || q < 0 || q > 1e7) return;
        a.counts[k] = { q: Math.round(q * 100) / 100, at: when(v[1]), by: u.name };
      });
      (Array.isArray(extra) ? extra : []).slice(0, 300).forEach(function (x) {
        if (!x || !x.k) return;
        var k = 'x:' + String(x.k).replace(/^x:/, '').slice(0, 24);
        a.extra = a.extra.filter(function (y) { return y.k !== k; });
        if (x.q === null || x.q === '') return;
        var q = numOf_(x.q), sku = String(x.s || '').trim().toUpperCase().slice(0, 60);
        if (!sku || !isFinite(q) || q < 0 || q > 1e7) return;
        a.extra.push({ k: k, sh: String(x.sh || '').trim().toUpperCase().slice(0, 30), s: sku, b: String(x.b || '').trim().slice(0, 40), q: Math.round(q * 100) / 100, at: when(x.at), by: u.name });
      });
      audWrite_(a);
      var l = audList_(); l.forEach(function (x) { if (x.id === id) x.done = Object.keys(a.counts).length; }); audListSave_(l);
      return ok_({ saved: Object.keys(a.counts).length, extra: a.extra.length });
    });
  });
}
// The difference report. Per SKU = real check; per batch = estimate (earliest expiry first).
function audReport_(a) {
  var tMax = a.at;
  Object.keys(a.counts).forEach(function (k) { if (a.counts[k].at > tMax) tMax = a.counts[k].at; });
  a.extra.forEach(function (x) { if (x.at > tMax) tMax = x.at; });
  var o = audOrders_(), pk = audPacked_(a.sheetAt, tMax, o);
  var skus = {}, order = [];
  a.rows.forEach(function (r) {
    var k = skuKey_(r.s), x = skus[k];
    if (!x) { x = skus[k] = { s: r.s, n: r.n, atp: 0, rows: [], cnt: 0, counted: 0, rowsCounted: 0, t: 0, extra: 0 }; order.push(k); }
    x.atp += r.q; x.rows.push(r);
    var c = a.counts[r.k]; if (c) { x.counted += c.q; x.rowsCounted++; if (c.at > x.t) x.t = c.at; }
  });
  a.extra.forEach(function (e) { var x = skus[skuKey_(e.s)]; if (x) { x.counted += e.q; x.extra += e.q; if (e.at > x.t) x.t = e.at; } });
  // Orders made before the sheet update but packed between the update and the audit start (mode "data").
  var preStart = {};
  if (a.mode === 'data') pk.ev.forEach(function (e) { if (e.t <= a.at && (!e.c || e.c <= a.sheetAt)) preStart[e.s] = (preStart[e.s] || 0) + e.q; });
  var packedRows = [];
  order.forEach(function (k) {
    var x = skus[k], base = x.atp + (a.pend[k] || 0) + (preStart[k] || 0), packed = 0, t = x.t || tMax;
    var mine = pk.ev.filter(function (e) { return e.s === k && e.t <= t; });
    mine.forEach(function (e) { packed += e.q; });
    x.pend = (a.pend[k] || 0) + (preStart[k] || 0); x.packed = packed; x.exp = Math.round((base - packed) * 100) / 100;
    x.partial = x.rowsCounted > 0 && x.rowsCounted < x.rows.length;
    x.none = x.rowsCounted === 0 && !x.extra;
    // Batch estimate: start from ATP per row, then add / take the rest earliest expiry first.
    var rs = x.rows.slice().sort(function (p, q) { return expMs_(p.e) - expMs_(q.e) || p.sh.localeCompare(q.sh); });
    var cap = rs.map(function (r) { return r.q; }), net = x.exp - x.atp;
    if (net > 0) cap[0] += net;
    else for (var i = 0; i < rs.length && net < 0; i++) { var take = Math.min(cap[i], -net); if (i === rs.length - 1) take = -net; cap[i] -= take; net += take; }
    rs.forEach(function (r, i) { r._exp = Math.round(cap[i] * 100) / 100; });
    // Packed list with the batch it most likely came from.
    var pool = rs.map(function (r) { return { r: r, left: r.q + 0 }; }); if (pool.length) pool[0].left += x.pend;
    mine.forEach(function (e) {
      var p = pool.filter(function (y) { return y.left > 0; })[0] || pool[pool.length - 1];
      if (p) p.left -= e.q;
      packedRows.push({ d: e.d, s: x.s, q: e.q, t: e.t, nt: e.nt ? 1 : 0, sh: p ? p.r.sh : '', b: p ? p.r.b : '', vb: p ? p.r.vb : '' });
    });
  });
  var rows = [], sum = { rows: a.rows.length, counted: 0, match: 0, short: 0, over: 0, skuShort: 0, skuOver: 0, skuShortQty: 0, skuOverQty: 0, skuMatch: 0, skuPartial: 0, skuNone: 0 };
  a.rows.forEach(function (r) {
    var c = a.counts[r.k], x = skus[skuKey_(r.s)], row = { k: r.k, sh: r.sh, s: r.s, n: r.n, b: r.b, vb: r.vb, e: r.e, atp: r.q, exp: r._exp };
    if (c) {
      row.cnt = c.q; row.diff = Math.round((c.q - r._exp) * 100) / 100; row.by = c.by; row.at = c.at; sum.counted++;
      if (row.diff === 0) sum.match++; else if (row.diff < 0) sum.short++; else sum.over++;
    }
    rows.push(row); delete r._exp; void x;
  });
  a.extra.forEach(function (e) { rows.push({ k: e.k, sh: e.sh, s: e.s, n: (skus[skuKey_(e.s)] || {}).n || '', b: e.b, vb: '', e: '', atp: 0, exp: 0, cnt: e.q, diff: e.q, by: e.by, at: e.at, x: 1 }); });
  var skuRows = order.map(function (k) {
    var x = skus[k], d = x.none ? null : Math.round((x.counted - x.exp) * 100) / 100;
    if (x.none) sum.skuNone++; else if (x.partial) sum.skuPartial++;
    if (d !== null && !x.partial) { if (d === 0) sum.skuMatch++; else if (d < 0) { sum.skuShort++; sum.skuShortQty += -d; } else { sum.skuOver++; sum.skuOverQty += d; } }
    return { s: x.s, n: x.n, atp: x.atp, pend: x.pend, packed: x.packed, exp: x.exp, cnt: x.none ? null : x.counted, diff: d, partial: x.partial ? 1 : 0 };
  });
  // Extra SKUs found on the shelf that are not in the sheet at all.
  a.extra.forEach(function (e) { if (!skus[skuKey_(e.s)]) skuRows.push({ s: e.s, n: '', atp: 0, pend: 0, packed: 0, exp: 0, cnt: e.q, diff: e.q, partial: 0, nosheet: 1 }); });
  sum.skuShortQty = Math.round(sum.skuShortQty * 100) / 100; sum.skuOverQty = Math.round(sum.skuOverQty * 100) / 100;
  return { at: Date.now(), tMax: tMax, sum: sum, skus: skuRows, rows: rows, packed: packedRows, amb: pk.amb.slice(0, 200) };
}
function audTime_(ms) { return ms ? fmt_(new Date(ms), 'dd-MM-yyyy HH:mm') : ''; }
function audWriteBook_(a) {
  var ss = audBook_(), rp = a.report, name = 'A ' + a.id;
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  var out = [];
  out.push(['Audit ' + a.id + ' · ' + a.tab + ' · shuru ' + audTime_(a.at) + ' (' + a.by + ') · sheet update ' + audTime_(a.sheetAt) + ' · hisaab: ' + (a.mode === 'pend' ? 'ATP + Pendency − Packed' : 'ATP + pending orders − Packed'), '', '', '', '', '', '', '', '', '', '', '', '']);
  out.push(['SKU ke hisaab se (pakka)', '', '', '', '', '', '', '', '', '', '', '', '']);
  out.push(['SKU', 'Item', 'ATP (sheet)', 'Pending / Pendency', 'Packed (sheet ke baad)', 'Expected', 'Counted', 'Difference', 'Status', '', '', '', '']);
  rp.skus.forEach(function (x) {
    out.push([x.s, x.n, x.atp, x.pend, x.packed, x.exp, x.cnt == null ? '' : x.cnt, x.diff == null ? '' : x.diff,
      x.nosheet ? 'Sheet me nahi' : x.cnt == null ? 'Nahi gina' : x.partial ? 'Adhura gina' : x.diff === 0 ? 'Barabar' : x.diff < 0 ? 'Kam' : 'Zyada', '', '', '', '']);
  });
  out.push(['', '', '', '', '', '', '', '', '', '', '', '', '']);
  out.push(['Shelf + Batch ke hisaab se (Expected andaza: pehle jaldi expire hone wala batch)', '', '', '', '', '', '', '', '', '', '', '', '']);
  out.push(['Shelf', 'SKU', 'Item', 'Batch', 'Vendor Batch', 'Expiry', 'ATP (sheet)', 'Expected (andaza)', 'Counted', 'Difference', 'Status', 'Gina', 'Time']);
  rp.rows.forEach(function (r) {
    out.push([r.sh, r.s, r.n, r.b, r.vb, r.e, r.atp, r.exp, r.cnt == null ? '' : r.cnt, r.diff == null ? '' : r.diff,
      r.x ? 'List se bahar' : r.cnt == null ? 'Nahi gina' : r.diff === 0 ? 'Barabar' : r.diff < 0 ? 'Kam' : 'Zyada', r.by || '', audTime_(r.at)]);
  });
  ensureRows_(sh, out.length + 5);
  sh.getRange(1, 1, out.length, 13).setValues(out);
  sh.getRange(1, 1).setFontWeight('bold'); sh.getRange(3, 1, 1, 9).setFontWeight('bold'); sh.getRange(rp.skus.length + 6, 1, 1, 13).setFontWeight('bold');
  sh.setFrozenRows(0);
  // Packed list (shared tab, one block per audit).
  var pk = ss.getSheetByName('Packed');
  if (!pk) { pk = ss.insertSheet('Packed'); pk.getRange(1, 1, 1, AUD_PACK_HEAD_.length).setValues([AUD_PACK_HEAD_]).setFontWeight('bold'); pk.setFrozenRows(1); }
  if (rp.packed.length) {
    var pr = rp.packed.map(function (p) { return [a.id, p.d, p.s, p.q, p.nt ? fmt_(new Date(p.t), 'dd-MM-yyyy') + ' (time nahi)' : audTime_(p.t), p.sh, p.b, p.vb]; });
    var r0 = pk.getLastRow() + 1; ensureRows_(pk, r0 + pr.length);
    pk.getRange(r0, 1, pr.length, AUD_PACK_HEAD_.length).setNumberFormat('@').setValues(pr);
  }
  // Audit Log row.
  var lg = ss.getSheetByName('Audit Log');
  if (!lg) { lg = ss.insertSheet('Audit Log', 0); lg.getRange(1, 1, 1, AUD_LOG_HEAD_.length).setValues([AUD_LOG_HEAD_]).setFontWeight('bold'); lg.setFrozenRows(1); }
  audLogRow_(lg, a);
  // Keep the book small: only the newest audit tabs.
  var tabs = ss.getSheets().filter(function (x) { return /^A \d{8}-/.test(x.getName()); });
  tabs.sort(function (p, q) { return q.getName().localeCompare(p.getName()); });
  tabs.slice(AUD_KEEP_TABS_).forEach(function (x) { try { ss.deleteSheet(x); } catch (e) {} });
  return ss.getUrl() + '#gid=' + sh.getSheetId();
}
function audLogRow_(lg, a) {
  var s = a.report ? a.report.sum : {}, row = [a.id, a.tab, audTime_(a.at), a.by, audTime_(a.sheetAt), a.mode === 'pend' ? 'ATP + Pendency' : 'ATP + pending orders',
    a.st === 'closed' ? 'Band' : a.st === 'submitted' ? 'Submit' : 'Khula', audTime_(a.subAt), s.rows || 0, s.counted || 0, s.match || 0, s.short || 0, s.over || 0,
    s.skuShort ? s.skuShort + ' (' + s.skuShortQty + ')' : 0, s.skuOver ? s.skuOver + ' (' + s.skuOverQty + ')' : 0, a.closedBy ? a.closedBy + ' · ' + audTime_(a.closedAt) : ''];
  var last = lg.getLastRow(), at = -1;
  if (last > 1) { var f = lg.getRange(2, 1, last - 1, 1).createTextFinder(a.id).matchEntireCell(true).findNext(); if (f) at = f.getRow(); }
  if (at > 0) lg.getRange(at, 1, 1, row.length).setValues([row]); else lg.appendRow(row);
}
// partial = true: rows not counted are left out ("aaj nahi gini").
function auditSubmit(token, id, partial) {
  return api_(token, false, function (u) {
    needAudit_(u);
    var e = audEntry_(id); if (!e) return fail_('Audit nahi mila');
    var a0 = audRead_(e.f);
    if (a0.st !== 'open') return ok_({ report: a0.report, url: a0.url || '', st: a0.st });
    var left = a0.rows.filter(function (r) { return !a0.counts[r.k]; });
    if (left.length && !partial) return ok_({ uncounted: left.length, need: true });
    if (left.length === a0.rows.length && !a0.extra.length) return fail_('Ek bhi row nahi gini');
    var rep = audReport_(a0);   // slow (reads the order sheet): before the lock
    var a = withLock_(20000, function () {
      var x = audRead_(e.f);
      if (x.st !== 'open') return x;
      if (Object.keys(x.counts).length !== Object.keys(a0.counts).length || x.extra.length !== a0.extra.length) { rep = audReport_(x); }
      x.st = 'submitted'; x.subAt = Date.now(); x.subBy = u.name; x.report = rep;
      audWrite_(x);
      var l = audList_(); l.forEach(function (y) { if (y.id === id) { y.st = 'submitted'; y.done = Object.keys(x.counts).length; y.sum = rep.sum; } }); audListSave_(l);
      return x;
    });
    var url = '';
    try { url = audWriteBook_(a); a.url = url; audWrite_(a); } catch (err) { url = ''; }
    return ok_({ report: a.report, url: url, st: a.st });
  });
}
function auditReport(token, id) {
  return api_(token, false, function (u) {
    needAudit_(u);
    var e = audEntry_(id); if (!e) return fail_('Audit nahi mila');
    var a = audRead_(e.f);
    if (a.st === 'open') return fail_('Audit abhi chal raha hai — submit ke baad report', 'OPEN');
    return ok_({ report: a.report, url: a.url || '', st: a.st, id: a.id, tab: a.tab, at: a.at, by: a.by, sheetAt: a.sheetAt, mode: a.mode,
      subAt: a.subAt, subBy: a.subBy, closedBy: a.closedBy || '', closedAt: a.closedAt || 0 });
  });
}
// Admin: report seen, differences fixed in Uniware.
function auditClose(token, id) {
  return api_(token, true, function (u) {
    var e = audEntry_(id); if (!e) return fail_('Audit nahi mila');
    var a = withLock_(20000, function () {
      var x = audRead_(e.f);
      if (x.st !== 'submitted') return x;
      x.st = 'closed'; x.closedBy = u.name; x.closedAt = Date.now(); audWrite_(x);
      var l = audList_(); l.forEach(function (y) { if (y.id === id) y.st = 'closed'; }); audListSave_(l);
      return x;
    });
    try { var lg = audBook_().getSheetByName('Audit Log'); if (lg) audLogRow_(lg, a); } catch (err) {}
    return ok_({ st: a.st });
  });
}
// Admin: throw away an audit that was started by mistake (only while open).
function auditCancel(token, id) {
  return api_(token, true, function () {
    return withLock_(20000, function () {
      var l = audList_(), e = l.filter(function (x) { return x.id === id; })[0];
      if (!e) return fail_('Audit nahi mila');
      if (e.st !== 'open') return fail_('Submit hua audit hataya nahi ja sakta');
      try { DriveApp.getFileById(e.f).setTrashed(true); } catch (err) {}
      try { C_().remove('aud:' + e.f + ':n'); } catch (err) {}
      audListSave_(l.filter(function (x) { return x.id !== id; }));
      return ok_({});
    });
  });
}
