/* =====================================================================
 *  IN-APP CAMERA
 *  On Netlify the page can open the camera itself (live preview). The
 *  browser never leaves the app, so the phone can't kill it while the
 *  camera is open — that was the main reason photos used to disappear.
 *  Falls back to the phone's own camera app if not allowed.
 * ===================================================================== */
var CAM = { stream: null, opts: null, facing: 'environment', torch: false, busy: false, count: 0 };
function camSupported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && !inGAS() && window.isSecureContext !== false; }
function openCamera(opts) {
  if (!camSupported() || ls.get('pp3_nocam', false)) return false;
  CAM.opts = opts; CAM.count = 0; CAM.facing = opts.facing || 'environment'; CAM.torch = false;
  var c = $('cam');
  $('cam-t').textContent = opts.title || ''; $('cam-s').textContent = opts.sub || '';
  clear($('cam-strip'));
  $('cam-done').classList.toggle('hidden', opts.mode !== 'multi');
  $('cam-done').querySelector('b').textContent = '0';
  $('cam-sq').classList.toggle('hidden', !opts.square);
  $('cam-gal').style.visibility = opts.gallery ? '' : 'hidden';
  c.className = 'show';
  startStream().catch(function (e) {
    closeCamera(true);
    toast('Camera allow nahi hua — phone ka camera khol rahe hain', true);
    if (opts.fallback) opts.fallback();
  });
  return true;
}
function startStream() {
  stopStream();
  var cons = { audio: false, video: { facingMode: { ideal: CAM.facing }, width: { ideal: 1920 }, height: { ideal: 1440 } } };
  return navigator.mediaDevices.getUserMedia(cons).then(function (st) {
    CAM.stream = st;
    var v = $('cam-v'); v.srcObject = st; v.classList.toggle('mirror', CAM.facing === 'user');
    return v.play().catch(function () {});
  }).then(function () {
    var tr = CAM.stream && CAM.stream.getVideoTracks()[0], caps = tr && tr.getCapabilities ? tr.getCapabilities() : {};
    $('cam-torch').classList.toggle('hidden', !caps.torch);
  });
}
function stopStream() { if (CAM.stream) { CAM.stream.getTracks().forEach(function (t) { t.stop(); }); CAM.stream = null; } }
function closeCamera(silent) {
  stopStream();
  $('cam').className = '';
  var o = CAM.opts; CAM.opts = null;
  if (!silent && o && o.onDone) o.onDone(CAM.count);
}
function shutter() {
  if (CAM.busy || !CAM.stream) return;
  var v = $('cam-v');
  if (!v.videoWidth) return;
  CAM.busy = true;
  vib(18);
  var fl = $('cam-flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
  var sb = $('cam-shut'); sb.classList.add('snap'); setTimeout(function () { sb.classList.remove('snap'); }, 260);
  var w = v.videoWidth, hh = v.videoHeight, cv = document.createElement('canvas');
  var sq = CAM.opts && CAM.opts.square, sx = 0, sy = 0, sw = w, sh = hh;
  if (sq) { var m = Math.min(w, hh); sx = (w - m) / 2; sy = (hh - m) / 2; sw = sh = m; }
  cv.width = sw; cv.height = sh;
  var x = cv.getContext('2d');
  if (CAM.facing === 'user') { x.translate(sw, 0); x.scale(-1, 1); }
  x.drawImage(v, sx, sy, sw, sh, 0, 0, sw, sh);
  toBlob(cv, 'image/jpeg', 0.92).then(function (blob) {
    cv.width = cv.height = 1;
    var o = CAM.opts;
    if (!o) return;
    var p = o.onShot(blob);
    if (o.mode !== 'multi') { closeCamera(true); return p; }
    return Promise.resolve(p).then(function (info) {
      CAM.count++;
      $('cam-done').querySelector('b').textContent = CAM.count;
      var th = h('div', { class: 'cam-th' }, h('img', { src: URL.createObjectURL(blob) }), info && info.tag ? h('span', null, info.tag) : null);
      var strip = $('cam-strip'); strip.appendChild(th); strip.scrollLeft = 99999;
      if (info && info.sub) $('cam-s').textContent = info.sub;
    });
  }).catch(function (e) { toast((e && e.message) || 'Photo save nahi hui', true); }).then(function () { CAM.busy = false; });
}
function wireCamera() {
  $('cam-shut').addEventListener('click', shutter);
  $('cam-x').addEventListener('click', function () { closeCamera(false); });
  $('cam-done').addEventListener('click', function () { closeCamera(false); });
  $('cam-flip').addEventListener('click', function () { CAM.facing = CAM.facing === 'user' ? 'environment' : 'user'; startStream().catch(function () {}); });
  $('cam-torch').addEventListener('click', function () {
    var tr = CAM.stream && CAM.stream.getVideoTracks()[0]; if (!tr) return;
    CAM.torch = !CAM.torch; this.classList.toggle('on', CAM.torch);
    tr.applyConstraints({ advanced: [{ torch: CAM.torch }] }).catch(function () {});
  });
  $('cam-gal').addEventListener('click', function () {
    var o = CAM.opts; closeCamera(true);
    if (o && o.gallery) o.gallery();
  });
  document.addEventListener('visibilitychange', function () {
    if (!CAM.opts) return;
    if (document.hidden) stopStream(); else startStream().catch(function () {});
  });
}
