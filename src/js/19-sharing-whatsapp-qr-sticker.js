/* =====================================================================
 *  SHARING: WhatsApp + QR sticker
 * ===================================================================== */
function waShare(doc, party, items) {
  var links = items.filter(function (x) { return x.url; }).map(function (x) { return '📦 ' + x.label + ': ' + x.url; }).join('\n');
  if (!links) { toast('Abhi koi link nahi — upload hone do', true); return; }
  var msg = '✅ *Dermatouch · PackProof*\n\n📄 *' + doc + '*' + (party ? '\n🏪 ' + party : '') + '\n👷 ' + (me() ? me().name : '') + '\n\n' + links;
  openUrl('https://wa.me/?text=' + encodeURIComponent(msg));
}
function qrSticker(doc) {
  var cv = h('canvas', { style: { width: '100%', maxWidth: '300px', borderRadius: '14px', boxShadow: 'var(--shadow2)', display: 'block', margin: '0 auto 14px' } });
  var st = h('div', { class: 'empty' }, h('div', { class: 'spin', style: { margin: '0 auto 10px', color: 'var(--brand)', width: '34px', height: '34px' } }), 'Sticker ban raha hai…');
  var acts = h('div', { class: 'hidden' });
  openSheet(function (sh) { sh.appendChild(h('h2', null, 'QR Sticker · ' + doc)); sh.appendChild(st); sh.appendChild(cv); sh.appendChild(acts); });
  cv.style.display = 'none';
  Promise.all([loadScript('https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'), api('getDocFolderUrl', doc), loadMasks()]).then(function (res) {
    var r = res[1];
    if (!r.ok) { st.textContent = '⚠️ ' + r.error; return; }
    drawQr(cv, r.doc || doc, r.url, r.count, partyOf(doc));
    st.remove(); cv.style.display = 'block'; acts.className = '';
    var data = cv.toDataURL('image/png');
    acts.appendChild(h('div', { class: 'row' },
      h('button', { class: 'btn btn-p btn-sm', onclick: function () {
        var w = window.open('', '_blank'); if (!w) { toast('Pop-up allow karo', true); return; }
        w.document.write('<html><head><title>QR ' + doc + '</title><style>@page{margin:8mm}body{margin:0;display:flex;justify-content:center;align-items:center;height:100vh}img{width:340px}</style></head><body><img src="' + data + '" onload="setTimeout(function(){print()},300)"></body></html>'); w.document.close();
      } }, '🖨️ Print'),
      h('button', { class: 'btn btn-g btn-sm', onclick: function () { fetch(data).then(function (x) { return x.blob(); }).then(function (bb) { downloadBlob(bb, 'QR_' + doc + '.png'); }); } }, '💾 Save'),
      h('button', { class: 'btn btn-g btn-sm', onclick: function () {
        fetch(data).then(function (x) { return x.blob(); }).then(function (bb) {
          var f = new File([bb], 'QR_' + doc + '.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: doc }).catch(function () {});
          else openUrl('https://wa.me/?text=' + encodeURIComponent(doc + ' proof photos: ' + r.url));
        });
      } }, '📤 Share')));
  }, function (e) { st.textContent = '⚠️ ' + e.message; });
}
var MASKS = null;
var WORD_PNG = 'data:image/png;base64,{{WORD_B64}}', TAG_PNG = 'data:image/png;base64,{{TAG_B64}}';
function loadMasks() {
  if (MASKS) return Promise.resolve(MASKS);
  function ld(src) {
    return new Promise(function (res) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src; });
  }
  return Promise.all([ld(WORD_PNG), ld(TAG_PNG)]).then(function (a) { MASKS = { word: a[0], tag: a[1] }; return MASKS; });
}
function tinted(img, color, w, hh) {
  var c = document.createElement('canvas'); c.width = w; c.height = hh;
  var x = c.getContext('2d'); x.drawImage(img, 0, 0, w, hh); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, w, hh);
  return c;
}
function drawQr(cv, doc, url, count, party) {
  var W = 660, H = 900; cv.width = W; cv.height = H;
  var c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#F1F8F6'; c.fillRect(0, 0, W, 170);
  // logo
  c.save(); c.translate(W / 2 - 34, 24); c.scale(68 / 506, 68 / 508); c.translate(20, 20);
  c.strokeStyle = '#2B2522'; c.lineWidth = 26; c.lineJoin = 'round'; c.lineCap = 'round';
  c.stroke(new Path2D('M466 232 H0 V0 H232 A233.5 233.5 0 0 1 232 467 H0 L222 232')); c.restore();
  if (MASKS && MASKS.word) c.drawImage(tinted(MASKS.word, '#2B2522', 300, 33), W / 2 - 150, 104);
  if (MASKS && MASKS.tag) c.drawImage(tinted(MASKS.tag, '#1FA38A', 250, 13), W / 2 - 125, 146);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#231F1C'; c.font = '800 46px Arial'; c.fillText(doc, W / 2, 222);
  if (party) { c.fillStyle = '#5A6461'; c.font = '600 24px Arial'; c.fillText(String(party).slice(0, 38), W / 2, 264); }
  var qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  var n = qr.getModuleCount(), size = 400, x0 = (W - size) / 2, y0 = 298, cell = size / n;
  c.fillStyle = '#161616';
  for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) c.fillRect(x0 + k * cell, y0 + r * cell, cell + .6, cell + .6);
  c.fillStyle = '#1FA38A'; c.font = '800 26px Arial'; c.fillText('SCAN · PACKING PROOF PHOTOS', W / 2, y0 + size + 46);
  c.fillStyle = '#7C8784'; c.font = '20px Arial';
  c.fillText((count != null ? count + ' photos  •  ' : '') + new Date().toLocaleDateString('en-GB'), W / 2, y0 + size + 84);
  c.fillStyle = '#1FA38A'; c.fillRect(0, H - 14, W, 14);
}
