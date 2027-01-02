// Minimal in-memory mock of the Apps Script services Code.gs / Relay.gs use.
const crypto = require('crypto');
const vm = require('vm');
const fs = require('fs');

function iter(arr) { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++], getContinuationToken: () => 'tok' + i }; }
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], DAY = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function fmt(d, f) {
  const p = n => String(n).padStart(2, '0');
  return f.replace(/yyyy|MMM|MM|dd|d|HH|mm|ss|EEE/g, t => ({ yyyy: d.getFullYear(), MMM: MON[d.getMonth()], MM: p(d.getMonth() + 1), dd: p(d.getDate()), d: d.getDate(),
    HH: p(d.getHours()), mm: p(d.getMinutes()), ss: p(d.getSeconds()), EEE: DAY[d.getDay()] })[t]);
}
function makeBlob(data, mime, name) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(Array.isArray(data) ? data.map(x => x & 255) : String(data));
  return { _buf: buf, getBytes: () => Array.from(buf), getDataAsString: () => buf.toString('utf8'), getContentType: () => mime || 'application/octet-stream', getName: () => name };
}

function makeEnv(opts) {
  opts = opts || {};
  const props = {}, cache = {};
  let idc = 0; const nid = () => (opts.idPrefix || 'id') + String(++idc).padStart(24, '0');
  const drive = { folders: {}, files: {}, used: opts.used || 0, limit: opts.limit || 15e9, email: opts.email || 'main@gmail.com' };
  function Folder(name, parent, id) {
    const f = { id: id || nid(), name, parent, trashed: false, owner: opts.sharedDrive ? null : drive.email };
    drive.folders[f.id] = f;
    const api = {
      getId: () => f.id, getName: () => f.name, setName: n => { f.name = n; return api; }, isTrashed: () => f.trashed, setTrashed: t => { f.trashed = t; },
      getOwner: () => f.owner ? { getEmail: () => f.owner } : null, setSharing: () => api,
      getFoldersByName: n => iter(Object.values(drive.folders).filter(x => x.parent === f.id && x.name === n && !x.trashed).map(x => x.api)),
      getFolders: () => iter(Object.values(drive.folders).filter(x => x.parent === f.id && !x.trashed).map(x => x.api)),
      getFiles: () => iter(Object.values(drive.files).filter(x => x.parent === f.id && !x.trashed).map(x => x.api)),
      getFilesByName: n => iter(Object.values(drive.files).filter(x => x.parent === f.id && x.name === n && !x.trashed).map(x => x.api)),
      createFolder: n => Folder(n, f.id).api,
      createFile: (a, b) => {
        const blob = typeof a === 'string' ? makeBlob(b, 'text/plain', a) : a;
        if (drive.used + blob._buf.length > drive.limit) throw new Error('Exception: The user\'s Drive storage quota has been exceeded.');
        drive.used += blob._buf.length;
        return File(blob, f.id).api;
      },
      moveTo: dest => { f.parent = dest.getId(); }
    };
    f.api = api; return f;
  }
  function File(blob, parent) {
    const f = { id: nid(), name: blob.getName(), parent, blob, trashed: false, desc: '', created: new Date() };
    drive.files[f.id] = f;
    const api = { getId: () => f.id, getName: () => f.name, setTrashed: t => { f.trashed = t; }, isTrashed: () => f.trashed, setDescription: d => { f.desc = d; },
      getDescription: () => f.desc, getMimeType: () => f.blob.getContentType(), getDateCreated: () => f.created, getBlob: () => f.blob, setContent: c => { f.blob = makeBlob(c, 'text/plain', f.name); return api; }, moveTo: d => { f.parent = d.getId(); }, setSharing: () => api };
    f.api = api; return f;
  }
  const root = Folder('My Drive', null, 'root');
  const DriveApp = {
    _drive: drive, _Folder: Folder, Access: {}, Permission: {},
    getFolderById: id => { const f = drive.folders[id]; if (!f) throw new Error('No item with the given ID could be found'); return f.api; },
    getFileById: id => { const f = drive.files[id] || Object.values(drive.files).find(x => x.ssid === id);
      if (!f && opts.mod && opts.mod[id]) return { getLastUpdated: () => opts.mod[id]() };
      if (!f) throw new Error('No file'); return f.api; },
    getRootFolder: () => root.api, createFolder: n => root.api.createFolder(n),
    getStorageUsed: () => drive.used, getStorageLimit: () => drive.limit,
    continueFolderIterator: () => iter([])
  };
  // spreadsheets
  const books = opts.books || {};
  function Sheet(name, rows) {
    const sh = { name, rows: rows || [] };
    const width = () => Math.max(0, ...sh.rows.map(r => r.length));
    function Range(r, c, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      const rg = {
        getRow: () => r,
        getValues: () => { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = (sh.rows[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined ? '' : v); } out.push(row); } return out; },
        getValue: () => rg.getValues()[0][0],
        setValues: v => { for (let i = 0; i < v.length; i++) { sh.rows[r - 1 + i] = sh.rows[r - 1 + i] || []; for (let j = 0; j < v[i].length; j++) sh.rows[r - 1 + i][c - 1 + j] = v[i][j]; } return rg; },
        setFontWeight: () => rg, setNumberFormat: () => rg,
        setValue: v => rg.setValues([[v]]),
        createTextFinder: text => {
          let rx = false, mc = false, whole = false;
          const tf = { useRegularExpression: b => { rx = b; return tf; }, matchCase: b => { mc = b; return tf; }, matchEntireCell: b => { whole = b; return tf; },
            findAll: () => {
              const out = [];
              for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
                const v = String(((sh.rows[r - 1 + i] || [])[c - 1 + j]) ?? '');
                let hit;
                if (rx) hit = new RegExp(text, mc ? '' : 'i').test(v);
                else if (whole) hit = mc ? v === text : v.toLowerCase() === String(text).toLowerCase();
                else hit = (mc ? v : v.toLowerCase()).includes(mc ? text : String(text).toLowerCase());
                if (hit) out.push(Range(r + i, c + j));
              }
              return out;
            },
            findNext: () => tf.findAll()[0] || null };
          return tf;
        }
      };
      return rg;
    }
    const api = { getName: () => sh.name, setName: n => { sh.name = n; }, getLastRow: () => sh.rows.length, getLastColumn: () => width(), getMaxRows: () => Math.max(1000, sh.rows.length), getMaxColumns: () => Math.max(26, width()),
      getRange: (r, c, nr, nc) => Range(r, c, nr, nc), getDataRange: () => Range(1, 1, sh.rows.length || 1, width() || 1),
      appendRow: row => { sh.rows.push(row.slice()); }, clear: () => { sh.rows.length = 0; return api; }, getSheetId: () => sh.sid || (sh.sid = Math.floor(Math.random() * 1e9)), insertRowsAfter: () => api, setFrozenRows: () => {}, setColumnWidth: () => {}, _rows: sh.rows, getParent: () => api._book };
    sh.api = api; return api;
  }
  function Book(name, sheets) {
    const b = { id: nid(), name, sheets };
    const api = { getId: () => b.id, getName: () => b.name, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + b.id, getSheets: () => b.sheets,
      getSheetByName: n => b.sheets.find(s => s.getName() === n) || null,
      insertSheet: (n, at) => { const sh = Sheet(n, []); sh._book = api; if (at === 0) b.sheets.unshift(sh); else b.sheets.push(sh); return sh; },
      deleteSheet: sh => { const i = b.sheets.indexOf(sh); if (i >= 0) b.sheets.splice(i, 1); } };
    b.sheets.forEach(sh => { sh._book = api; });
    b.api = api; return b;
  }
  const bookById = {};
  Object.keys(books).forEach(id => { const bk = Book(books[id].name, books[id].sheets.map(s => Sheet(s.name, s.rows))); bk.id = id; bookById[id] = bk; });
  const SpreadsheetApp = {
    openById: id => { const b = bookById[id]; if (!b) throw new Error('Spreadsheet not found ' + id); return b.api; },
    create: n => { const b = Book(n, [Sheet('Sheet1', [])]); bookById[b.id] = b; drive.files[b.id] = { id: b.id, name: n, api: { setSharing: () => {}, getLastUpdated: () => new Date() }, ssid: b.id }; return b.api; },
    _books: bookById
  };
  const Utilities = {
    getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(String(s)).digest()).map(x => x > 127 ? x - 256 : x),
    computeHmacSha256Signature: (v, k) => Array.from(crypto.createHmac('sha256', k).update(String(v)).digest()).map(x => x > 127 ? x - 256 : x),
    base64Encode: b => Buffer.from(typeof b === 'string' ? Buffer.from(b) : b.map(x => x & 255)).toString('base64'),
    base64EncodeWebSafe: b => Buffer.from(typeof b === 'string' ? Buffer.from(b) : b.map(x => x & 255)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64DecodeWebSafe: s => Array.from(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
    base64Decode: s => Array.from(Buffer.from(s, 'base64')),
    newBlob: (d, m, n) => makeBlob(Array.isArray(d) ? Buffer.from(d.map(x => x & 255)) : d, m, n),
    formatDate: (d, tz, f) => fmt(d, f)
  };
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
    ScriptApp: (function () { var trig = []; return { _trig: trig, getProjectTriggers: () => trig.slice(),
      newTrigger: (fn) => ({ timeBased: () => ({ everyMinutes: () => ({ create: () => { trig.push({ getHandlerFunction: () => fn }); } }) }) }) }; })(),
    LockService: { getScriptLock: () => ({ waitLock: () => {}, tryLock: () => true, releaseLock: () => {}, hasLock: () => true }) },
    Session: { getScriptTimeZone: () => 'Asia/Kolkata', getEffectiveUser: () => ({ getEmail: () => drive.email }) },
    Logger: { log: () => {} }, Utilities, DriveApp, SpreadsheetApp,
    HtmlService: {}, ContentService: { createTextOutput: t => ({ _t: t, setMimeType() { return this; }, getContent() { return this._t; } }), MimeType: { JSON: 'json' } },
    UrlFetchApp: { fetch: (url, o) => { if (!opts.fetch) throw new Error('no network'); return opts.fetch(url, o); } },
    console, _props: props, _cache: cache, _drive: drive
  };
  vm.createContext(ctx);
  return ctx;
}
function load(ctx, file) { vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file }); return ctx; }
module.exports = { makeEnv, load };
