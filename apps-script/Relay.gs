/****************************************************************************
 *  PACKPROOF RELAY  —  Relay.gs
 *
 *  Kya hai: jab main Google Drive (15 GB) bhar jaye, to ek DUSRE Google
 *  account me ye chhota sa script deploy karo. PackProof app photos ko is
 *  relay ke through us account ki Drive me save karega — us account ki
 *  apni 15 GB use hogi.
 *
 *  Setup (dusre Google account se login karke):
 *   1. script.google.com > New project > is file ka pura code paste karo
 *   2. Neeche RELAY_KEY me wahi key paste karo jo PackProof Admin > Storage
 *      > "Dusra Google Account" me dikh rahi hai
 *   3. (optional) ROOT_FOLDER_ID me us account ka koi folder ID do, warna
 *      "PackProof Storage" naam ka folder apne-aap ban jayega
 *   4. Run > AUTHORIZE_ONCE (permission allow karo)
 *   5. Deploy > New deployment > Web app
 *        Execute as: Me      Who has access: Anyone
 *   6. Web app URL (…/exec) copy karke PackProof Admin me paste karo
 ****************************************************************************/

var RELAY_KEY = 'PASTE-KEY-HERE';
var ROOT_FOLDER_ID = '';

function doGet() {
  return ContentService.createTextOutput('PackProof Relay is running.');
}

function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents);
    if (!req || req.key !== RELAY_KEY || RELAY_KEY === 'PASTE-KEY-HERE') {
      out = { ok: false, error: 'Relay key match nahi hui' };
    } else {
      out = handle_(req);
    }
  } catch (err) {
    var msg = String((err && err.message) || err);
    out = { ok: false, error: msg, code: isQuota_(msg) ? 'QUOTA' : '' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function isQuota_(m) {
  return /storage quota|quota has been exceeded|storageQuotaExceeded|insufficient.{0,20}storage|drive storage|exceeded your storage/i.test(m);
}

function root_() {
  if (ROOT_FOLDER_ID) return DriveApp.getFolderById(ROOT_FOLDER_ID);
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('ROOT_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('PackProof Storage');
  props.setProperty('ROOT_ID', f.getId());
  return f;
}

function child_(parent, name, create) {
  var it = parent.getFoldersByName(name);
  var first = it.hasNext() ? it.next() : null;
  if (first && !it.hasNext()) return first;
  if (!create) return first;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var it2 = parent.getFoldersByName(name);
    var canon = it2.hasNext() ? it2.next() : null;
    if (!canon) {
      canon = parent.createFolder(name);
      try { canon.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
      return canon;
    }
    while (it2.hasNext()) {
      var extra = it2.next(), fs = extra.getFiles();
      while (fs.hasNext()) { try { fs.next().moveTo(canon); } catch (e) {} }
      try { extra.setTrashed(true); } catch (e) {}
    }
    return canon;
  } finally { lock.releaseLock(); }
}

function folder_(req, create) {
  var cache = CacheService.getScriptCache();
  var key = 'f:' + (req.base || 'root') + ':' + (req.path || []).join('/');
  var hit = cache.get(key);
  if (hit) { try { var hf = DriveApp.getFolderById(hit); if (!hf.isTrashed()) return hf; } catch (e) {} }
  var cur = root_();
  if (req.base === 'manifest') cur = child_(cur, 'Courier Manifests', create);
  if (req.base === 'reship') cur = child_(cur, 'Reship', create);
  var path = req.path || [];
  for (var i = 0; i < path.length && cur; i++) cur = child_(cur, String(path[i]), create);
  if (cur) cache.put(key, cur.getId(), 21600);
  return cur;
}

function handle_(req) {
  var a = req.action;
  if (a === 'ping') {
    root_();
    return { ok: true, email: Session.getEffectiveUser().getEmail(), used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() };
  }
  if (a === 'save') {
    var fold = folder_(req, true), replaced = false;
    if (req.replace) {
      var d = fold.getFilesByName(req.filename);
      while (d.hasNext()) { try { d.next().setTrashed(true); replaced = true; } catch (e) {} }
    }
    var file = fold.createFile(Utilities.newBlob(Utilities.base64Decode(req.b64), req.mime || 'image/jpeg', req.filename));
    if (req.desc) { try { file.setDescription(req.desc); } catch (e) {} }
    return { ok: true, id: file.getId(), name: file.getName(), replaced: replaced,
      url: 'https://drive.google.com/file/d/' + file.getId() + '/view',
      folderUrl: 'https://drive.google.com/drive/folders/' + fold.getId() };
  }
  if (a === 'list') {
    var f = folder_(req, false);
    if (!f) return { ok: true, found: false };
    var files = [], it = f.getFiles();
    while (it.hasNext()) {
      var x = it.next();
      files.push({ id: x.getId(), name: x.getName(), mime: x.getMimeType(), desc: x.getDescription() || '',
        url: 'https://drive.google.com/file/d/' + x.getId() + '/view',
        thumb: 'https://drive.google.com/thumbnail?id=' + x.getId() + '&sz=w400', created: x.getDateCreated().getTime() });
    }
    return { ok: true, found: true, files: files, folderUrl: 'https://drive.google.com/drive/folders/' + f.getId() };
  }
  if (a === 'images') {
    var fi = folder_(req, false), imgs = [];
    if (fi) {
      var it2 = fi.getFiles();
      while (it2.hasNext()) {
        var y = it2.next(), mime = y.getMimeType();
        if (!/^image\//.test(mime) || /-ITEMS/.test(y.getName())) continue;
        imgs.push({ name: y.getName(), mime: mime, dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(y.getBlob().getBytes()) });
      }
    }
    return { ok: true, images: imgs };
  }
  if (a === 'folder') {
    var ff = folder_(req, true);
    return { ok: true, folderUrl: 'https://drive.google.com/drive/folders/' + ff.getId() };
  }
  if (a === 'del') {
    DriveApp.getFileById(req.fileId).setTrashed(true);
    return { ok: true };
  }
  return { ok: false, error: 'Unknown action' };
}

function AUTHORIZE_ONCE() {
  root_();
  Logger.log('OK. Account: ' + Session.getEffectiveUser().getEmail() + '  Used: ' +
    Math.round(DriveApp.getStorageUsed() / 1e9 * 10) / 10 + ' GB of ' + Math.round(DriveApp.getStorageLimit() / 1e9) + ' GB');
}
