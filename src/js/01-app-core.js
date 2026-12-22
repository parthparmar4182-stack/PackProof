/* =====================================================================
 *  PACKPROOF v3 — client
 *  Design rule: a photo is NEVER kept only in memory. The moment a file
 *  comes back from the camera it is written to IndexedDB; the upload
 *  "outbox" works from IndexedDB, so screen-off, app-kill, reload or a
 *  dead network can never lose a photo.
 * ===================================================================== */
var VERSION = '3.4.0';
var $ = function (id) { return document.getElementById(id); };

function h(tag, attrs) {
  var el = document.createElement(tag);
  if (attrs) for (var k in attrs) {
    var v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
  return el;
}
function add(el, c) {
  if (c == null || c === false) return;
  if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
  el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
}
function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function pad2(n) { n = parseInt(n, 10) || 0; return n < 10 ? '0' + n : '' + n; }
function nowStamp() {
  var d = new Date(), hr = d.getHours(), ap = hr >= 12 ? 'PM' : 'AM', h12 = hr % 12 || 12;
  return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + '  ' + h12 + ':' + pad2(d.getMinutes()) + ' ' + ap;
}
function hhmmss() { var d = new Date(); return pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()); }
function todayISO() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function fmtTime(ts) {
  if (!ts) return '';
  var d = new Date(ts), now = new Date();
  var t = (d.getHours() % 12 || 12) + ':' + pad2(d.getMinutes()) + (d.getHours() >= 12 ? ' PM' : ' AM');
  if (d.toDateString() === now.toDateString()) return 'Aaj ' + t;
  var y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Kal ' + t;
  return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + ' ' + t;
}
function gb(b) { return b ? (b / 1073741824).toFixed(b > 1e10 ? 1 : 2) + ' GB' : '—'; }
function slug(s) { return String(s || '').trim().replace(/\s+/g, '_').replace(/[^\w-]/g, '').slice(0, 24); }
function vib(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
// Server = Apps Script web app. On Netlify we talk to it with fetch();
// if the page is ever served by Apps Script itself, google.script.run works too.
function inGAS() { return typeof google !== 'undefined' && google.script && google.script.run; }
function apiUrl() {
  var c = (window.PACKPROOF_CONFIG && window.PACKPROOF_CONFIG.API_URL) || '';
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(c)) c = '';
  return c || ls.get('pp3_api', '');
}
function hasGAS() { return !!(inGAS() || apiUrl()); }
function online() { return navigator.onLine !== false; }
function greet() { var hr = new Date().getHours(); return hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'; }

var ls = {
  get: function (k, fb) { try { var r = localStorage.getItem(k); return r == null ? fb : JSON.parse(r); } catch (e) { return fb; } },
  set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  raw: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
};

/* ---------- ICONS (stroke, 24x24) ---------- */
var ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  camera: '<path d="M14.5 4h-5L7.5 6.5H4a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8.5a2 2 0 0 0-2-2h-3.5z"/><circle cx="12" cy="13" r="3.6"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L5 21"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  cloud: '<path d="M17.5 19a4.5 4.5 0 1 0-1.4-8.8A6 6 0 0 0 4.5 12 3.5 3.5 0 0 0 6 19z"/><path d="M12 12v6"/><path d="m9 15 3-3 3 3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  sheet: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  truck: '<path d="M2 6h12v10H2z"/><path d="M14 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  boxes: '<path d="M2 12h9v9H2zM13 12h9v9h-9zM7.5 3h9v9h-9z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  drive: '<path d="M22 12H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/><path d="M6 16h.01M10 16h.01"/>',
  alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  wifioff: '<path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.2-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 11 5"/><path d="M12 20h.01"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-9"/>',
  listcheck: '<path d="m3 6 2 2 4-4M3 14l2 2 4-4"/><path d="M13 6h8M13 14h8M13 20h8"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a2.1 2.1 0 0 1-3-3z"/><path d="M14.7 6.3 18 3l3 3-3.3 3.3"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  msg: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
  clip: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14 9l2 2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'
};
function icon(name, cls) {
  var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('class', 'i-' + name + (cls ? ' ' + cls : ''));
  s.innerHTML = ICONS[name] || '';
  var parts = s.children;
  for (var i = 0; i < parts.length; i++) parts[i].setAttribute('pathLength', '1');
  return s;
}

/* ---------- AVATARS (male / female) ---------- */
function shade(hex, amt) {
  var n = parseInt(hex.slice(1), 16), r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
function avatarSVG(gender, color, size) {
  color = color || '#1FA38A';
  var skin = '#F2C9A6', skinD = '#E0AE88', hair = '#2A211D', shirt = shade(color, -45);
  var g = gender === 'f';
  var back = g ? '<path d="M18.5 31C17.5 17 24.5 11.5 32 11.5S46.5 17 45.5 31c-.2 7 1.6 12.5 4 16.5H39.5c1.6-5 2-10.5 1.5-15.5h-18c-.5 5-.1 10.5 1.5 15.5H14.5c2.4-4 4.2-9.5 4-16.5z" fill="' + hair + '"/>' : '';
  var front = g
    ? '<path d="M20.5 28.5C21.5 18.5 27 15.5 33 16c6 .5 10 4 10.6 12.5-2.8-5-7-7.2-12.6-6.8-4.6.3-8 2.6-10.5 6.8z" fill="' + hair + '"/><circle cx="20.6" cy="34.5" r="1.3" fill="#F5C542"/><circle cx="43.4" cy="34.5" r="1.3" fill="#F5C542"/>'
    : '<path d="M20.4 29c-1.2-11 5-15.6 11.8-15.6 7.4 0 12.6 4.4 11.4 15.4-1.4-4.6-3.6-7.4-6.8-7.8-3.6 2-9.6 2.6-13.2 1.4-1.6 1.6-2.6 3.8-3.2 6.6z" fill="' + hair + '"/>';
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' + size + '" height="' + size + '">' +
    '<circle cx="32" cy="32" r="32" fill="' + color + '"/>' +
    '<clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#c)">' + back +
    '<path d="M10 66c1.5-12 10.5-18 22-18s20.5 6 22 18z" fill="' + shirt + '"/>' +
    '<path d="M27.5 40h9v8.5c-1.4 2-7.6 2-9 0z" fill="' + skinD + '"/>' +
    '<ellipse cx="32" cy="31" rx="11.2" ry="12.6" fill="' + skin + '"/>' + front +
    '<circle cx="27.6" cy="32" r="1.35" fill="#2A211D"/><circle cx="36.4" cy="32" r="1.35" fill="#2A211D"/>' +
    '<path d="M28.6 37.2q3.4 2.6 6.8 0" stroke="#B5654A" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
    '<ellipse cx="25" cy="35.6" rx="1.8" ry="1" fill="#F0A8A0" opacity=".6"/><ellipse cx="39" cy="35.6" rx="1.8" ry="1" fill="#F0A8A0" opacity=".6"/>' +
    '</g></svg>';
  return svg;
}
function avatar(user, size) {
  var img = new Image(size, size);
  img.className = 'av';
  img.alt = (user && user.name) || '';
  img.style.width = img.style.height = size + 'px';
  if (user && user.photo) { img.src = user.photo; img.style.objectFit = 'cover'; img.style.background = user.color || '#ccc'; }
  else img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(avatarSVG(user && user.gender, user && user.color, size));
  return img;
}

/* ---------- UI PRIMITIVES ---------- */
var toastT = null;
function toast(msg, isErr) {
  var el = $('toast');
  el.textContent = msg;
  el.className = 'show' + (isErr ? ' err' : '');
  clearTimeout(toastT);
  toastT = setTimeout(function () { el.className = ''; }, isErr ? 3600 : 2400);
}
function busy(t) { $('busy-t').textContent = t || 'Please wait…'; $('busy').className = 'show'; }
function unbusy() { $('busy').className = ''; }
function lightbox(src) { if (!src) return; $('lb-img').src = src; $('lightbox').className = 'show'; }

var sheetOnClose = null;
function openSheet(build, onClose) {
  var sh = clear($('sheet'));
  sh.appendChild(h('div', { class: 'grab' }));
  build(sh);
  sheetOnClose = onClose || null;
  $('sheetbg').className = 'show';
  requestAnimationFrame(function () { sh.className = 'show'; });
}
function closeSheet() {
  $('sheet').className = ''; $('sheetbg').className = '';
  var f = sheetOnClose; sheetOnClose = null;
  if (f) f();
}
function confirmBox(title, msg, okText, danger) {
  return new Promise(function (res) {
    var done = false;
    openSheet(function (sh) {
      sh.appendChild(h('h2', null, title));
      if (msg) sh.appendChild(h('div', { class: 'sh-sub' }, msg));
      sh.appendChild(h('button', { class: 'btn ' + (danger ? 'btn-d' : 'btn-p'), onclick: function () { done = true; closeSheet(); res(true); } }, okText || 'OK'));
      sh.appendChild(h('button', { class: 'btn btn-g', onclick: function () { closeSheet(); } }, 'Cancel'));
    }, function () { if (!done) res(false); });
  });
}
function ripple(e) {
  var b = e.target && e.target.closest ? e.target.closest('.btn') : null;
  if (!b || b.disabled) return;
  var r = b.getBoundingClientRect(), s = Math.max(r.width, r.height);
  var sp = h('span', { class: 'ripple' });
  sp.style.width = sp.style.height = s + 'px';
  sp.style.left = ((e.clientX || r.left + r.width / 2) - r.left - s / 2) + 'px';
  sp.style.top = ((e.clientY || r.top + r.height / 2) - r.top - s / 2) + 'px';
  b.appendChild(sp);
  setTimeout(function () { sp.remove(); }, 650);
}
function countUp(el, to) {
  to = parseInt(to, 10) || 0;
  var from = parseInt(el.textContent, 10) || 0;
  if (el._t) clearInterval(el._t);
  if (from === to) { el.textContent = to; return; }
  var i = 0;
  el._t = setInterval(function () { i++; el.textContent = Math.round(from + (to - from) * i / 18); if (i >= 18) { clearInterval(el._t); el.textContent = to; } }, 22);
}
function confetti(big) {
  try {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var old = $('confetti'); if (old) old.remove();
    var cv = h('canvas', { id: 'confetti' }); document.body.appendChild(cv);
    var W = cv.width = innerWidth, H = cv.height = innerHeight, ctx = cv.getContext('2d');
    var cols = ['#1FA38A', '#2B2522', '#E07A5F', '#F5C542', '#3D5A80', '#7FD8C3'], P = [];
    for (var i = 0; i < (big ? 150 : 90); i++) P.push({ x: W / 2 + (Math.random() - .5) * W * .5, y: -20 - Math.random() * 90, vx: (Math.random() - .5) * 7,
      vy: 3 + Math.random() * 5, s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[i % cols.length], k: Math.random() < .5 });
    var t0 = Date.now();
    (function fr() {
      var t = Date.now() - t0; ctx.clearRect(0, 0, W, H);
      P.forEach(function (p) {
        p.vy += .12; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= .99;
        ctx.save(); ctx.globalAlpha = t > 1900 ? Math.max(0, (2400 - t) / 500) : 1; ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
        if (p.k) ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .6); else { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 6.3); ctx.fill(); }
        ctx.restore();
      });
      if (t < 2400) requestAnimationFrame(fr); else cv.remove();
    })();
  } catch (e) {}
}
function loadScript(url) {
  loadScript.c = loadScript.c || {};
  if (!loadScript.c[url]) loadScript.c[url] = new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = url; s.onload = res; s.onerror = function () { delete loadScript.c[url]; rej(new Error('Library load nahi hui — internet check karo')); };
    document.head.appendChild(s);
  });
  return loadScript.c[url];
}
function openUrl(u) { try { window.open(u, '_blank'); } catch (e) { location.href = u; } }
function copyText(t) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { toast('Copied ✓'); }, function () { fallbackCopy(t); });
  fallbackCopy(t);
}
function fallbackCopy(t) {
  var ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = t; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast('Copied ✓'); } catch (e) { toast('Copy nahi hua', true); } ta.remove();
}
function downloadBlob(blob, name) {
  var u = URL.createObjectURL(blob), a = h('a', { href: u, download: name });
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 1500);
}

/* ---------- DOC NUMBER (mirror of server canonDoc_) ---------- */
function canonDoc(raw, prefix) {
  prefix = (prefix || S.settings.docPrefix || 'DOC-PI-').toUpperCase();
  var s = String(raw == null ? '' : raw).toUpperCase().replace(/\s+/g, '');
  if (!s) return '';
  var m = s.match(/^(.*?)(\d+)$/);
  if (!m) return s.replace(/[^A-Z0-9-]/g, '');
  var letters = m[1].replace(/[^A-Z]/g, ''), digits = m[2].replace(/^0+(?=\d)/, ''), pl = prefix.replace(/[^A-Z]/g, '');
  if (!letters || letters === pl || pl.indexOf(letters) === 0 || (pl.length > letters.length && pl.slice(-letters.length) === letters)) return prefix + digits;
  return m[1].split(/[^A-Z]+/).filter(String).join('-') + '-' + digits;
}

/* ---------- STATE ---------- */
var S = {
  sess: ls.get('pp3_sess', null),          // {token, user}
  users: ls.get('pp3_users', []),
  settings: ls.get('pp3_settings', { docPrefix: 'DOC-PI-' }),
  ui: ls.get('pp3_ui', {}),                 // persisted work-in-progress (survives reload)
  hist: ls.get('pp3_hist', []),
  orderCache: ls.get('pp3_orders', {}),     // doc -> info (offline copy)
  oidx: ls.get('pp3_oidx', []),             // recent doc index from sheet
  screen: '', stack: [], jobs: [], stats: null, authLost: false, lang: ls.get('pp3_lang', 'hi')
};
S.ui = Object.assign({ doc: '', type: 'box', boxNo: 1, customLbl: 'Checklist', customNum: 0, bulkDoc: '', bulkStart: 1,
  mCourier: '', mDate: '', screen: '', at: 0, batch: null, theme: 'light' }, S.ui);
function saveUI() { S.ui.at = Date.now(); ls.set('pp3_ui', S.ui); }
function me() { return S.sess && S.sess.user; }
function isAdmin() { return me() && me().role === 'admin'; }
// "Sirf apna data": a job / history row belongs to the logged-in person.
function mineJob(j) { var u = me(); return !!u && (!j.userId || j.userId === u.id); }
function mineHist(r) { var u = me(); return !!u && (r.uid ? r.uid === u.id : (!r.by || r.by === u.name)); }

/* ---------- SERVER CALLS ---------- */
function gs(fn, args, ms) {
  if (!inGAS()) return fetchApi(fn, args, ms);
  return new Promise(function (res, rej) {
    var done = false, t = setTimeout(function () { if (!done) { done = true; rej(new Error('Server ne time par jawab nahi diya')); } }, ms || 60000);
    var r = google.script.run
      .withSuccessHandler(function (v) { if (done) return; done = true; clearTimeout(t); res(v); })
      .withFailureHandler(function (e) { if (done) return; done = true; clearTimeout(t); rej(e instanceof Error ? e : new Error((e && e.message) || String(e))); });
    r[fn].apply(r, args || []);
  });
}
function fetchApi(fn, args, ms, url) {
  url = url || apiUrl();
  if (!url) return Promise.reject(new Error('Server URL set nahi hai'));
  var ctrl = window.AbortController ? new AbortController() : null;
  var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 60000);
  return fetch(url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ fn: fn, args: args || [] }), signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) {
      if (!r.ok) throw new Error('Server error ' + r.status);
      return r.text();
    }).then(function (txt) {
      clearTimeout(t);
      try { return JSON.parse(txt); } catch (e) { throw new Error('Server ka jawab samajh nahi aaya — Apps Script deployment "Anyone" access ke saath hai?'); }
    }, function (e) {
      clearTimeout(t);
      throw new Error(e && e.name === 'AbortError' ? 'Server ne time par jawab nahi diya' : (online() ? 'Server se connect nahi hua' : 'Internet nahi hai'));
    });
}
// authenticated call: always resolves to {ok,...}
function api(fn) {
  var args = Array.prototype.slice.call(arguments, 1);
  var token = S.sess && S.sess.token;
  return gs(fn, [token].concat(args)).then(function (r) {
    r = r || { ok: false, error: 'Khali jawab' };
    if (r.code === 'AUTH') onAuthLost(r.error);
    return r;
  }, function (e) { return { ok: false, error: e.message || 'Network error', net: true }; });
}
function onAuthLost(msg) {
  if (S.authLost) return;
  S.authLost = true;
  Outbox.paused = true;
  toast(msg || 'Login again', true);
  setTimeout(function () { logout(true); }, 900);
}
