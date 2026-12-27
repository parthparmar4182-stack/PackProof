/* =====================================================================
 *  IMAGE PIPELINE  (resize + enhance + stamp)  — memory-light
 * ===================================================================== */
function decode(file) {
  if (window.createImageBitmap) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(file); }).catch(function () { return decodeImg(file); });
  }
  return decodeImg(file);
}
function decodeImg(file) {
  return new Promise(function (res, rej) {
    var u = URL.createObjectURL(file), img = new Image();
    img.onload = function () { res({ width: img.naturalWidth, height: img.naturalHeight, _img: img, close: function () { URL.revokeObjectURL(u); } }); };
    img.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Photo read nahi hui')); };
    img.src = u;
  });
}
function toBlob(canvas, type, q) {
  return new Promise(function (res, rej) {
    if (canvas.toBlob) canvas.toBlob(function (b) { b ? res(b) : rej(new Error('Photo save nahi hui (phone memory?)')); }, type, q);
    else { try { var d = canvas.toDataURL(type, q); fetch(d).then(function (r) { return r.blob(); }).then(res, rej); } catch (e) { rej(e); } }
  });
}
// 1280 px is plenty to read a label / AWB and is ~40% smaller than 1600 px = faster upload.
var MAX_SIDE = 1280, JPEG_Q = 0.78;
// stamp = {l1:left-top, r1:right-top, l2:left-bottom, r2:right-bottom}
function processImage(file, stamp) {
  return decode(file).then(function (bmp) {
    var src = bmp._img || bmp, w = bmp.width, hgt = bmp.height;
    var sc = Math.min(1, MAX_SIDE / Math.max(w, hgt));
    var W = Math.round(w * sc), H = Math.round(hgt * sc);
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    try { ctx.filter = 'contrast(1.08) saturate(1.06) brightness(1.03)'; } catch (e) {}
    ctx.drawImage(src, 0, 0, W, H);
    try { ctx.filter = 'none'; } catch (e) {}
    try { bmp.close && bmp.close(); } catch (e) {}
    if (stamp) drawStamp(ctx, W, H, stamp);
    return finishCanvas(cv);
  });
}
function drawStamp(ctx, W, H, st) {
  var f1 = Math.max(14, Math.round(W / 46)), f2 = Math.max(11, Math.round(W / 68)), pad = Math.round(W / 60);
  var bandH = f1 + f2 + pad * 2.2;
  var g = ctx.createLinearGradient(0, H - bandH * 1.6, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.62)');
  ctx.fillStyle = g; ctx.fillRect(0, H - bandH * 1.6, W, bandH * 1.6);
  ctx.textBaseline = 'alphabetic'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 6;
  var y2 = H - pad, y1 = y2 - f2 - pad * 0.45;
  ctx.fillStyle = '#fff'; ctx.font = '800 ' + f1 + 'px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText(st.l1 || '', pad, y1);
  ctx.textAlign = 'right'; ctx.fillText(st.r1 || '', W - pad, y1);
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '600 ' + f2 + 'px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText(st.l2 || '', pad, y2);
  ctx.textAlign = 'right'; ctx.fillText(st.r2 || '', W - pad, y2);
  ctx.shadowBlur = 0;
}
function finishCanvas(cv) {
  return toBlob(cv, 'image/jpeg', JPEG_Q).then(function (blob) {
    var tw = 220, sc = tw / cv.width, tc = document.createElement('canvas');
    tc.width = tw; tc.height = Math.max(1, Math.round(cv.height * sc));
    tc.getContext('2d').drawImage(cv, 0, 0, tc.width, tc.height);
    return toBlob(tc, 'image/jpeg', 0.7).then(function (thumb) {
      var out = { blob: blob, thumb: thumb, w: cv.width, h: cv.height };
      cv.width = cv.height = 1; tc.width = tc.height = 1; // free GPU memory right away
      return out;
    });
  });
}
// Stack two (already stamped) photos into one tall image — "layers" of a box.
function mergeBlobs(topBlob, bottomBlob) {
  return Promise.all([decode(topBlob), decode(bottomBlob)]).then(function (b) {
    var W = Math.max(b[0].width, b[1].width), gap = Math.max(6, Math.round(W * .01));
    var h0 = Math.round(b[0].height * W / b[0].width), h1 = Math.round(b[1].height * W / b[1].width);
    var scale = Math.min(1, 4200 / (h0 + h1 + gap));
    var cv = document.createElement('canvas'); cv.width = Math.round(W * scale); cv.height = Math.round((h0 + h1 + gap) * scale);
    var ctx = cv.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(b[0]._img || b[0], 0, 0, cv.width, Math.round(h0 * scale));
    ctx.drawImage(b[1]._img || b[1], 0, Math.round((h0 + gap) * scale), cv.width, Math.round(h1 * scale));
    b.forEach(function (x) { try { x.close && x.close(); } catch (e) {} });
    return finishCanvas(cv);
  });
}
function blobToB64(blob) {
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { var s = String(r.result); res(s.slice(s.indexOf(',') + 1)); };
    r.onerror = function () { rej(new Error('Photo read error')); };
    r.readAsDataURL(blob);
  });
}

/* ---------- WAKE LOCK (screen stays on while uploading) ---------- */
var wake = null;
function wakeOn() {
  try { if (wake || !('wakeLock' in navigator) || document.hidden) return;
    navigator.wakeLock.request('screen').then(function (l) { wake = l; l.addEventListener('release', function () { wake = null; }); }).catch(function () {});
  } catch (e) {}
}
function wakeOff() { try { if (wake) { wake.release(); wake = null; } } catch (e) {} }
