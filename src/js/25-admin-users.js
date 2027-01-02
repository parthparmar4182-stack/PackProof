/* =====================================================================
 *  ADMIN: USERS
 * ===================================================================== */
var COLORS = ['#1FA38A', '#E07A5F', '#3D5A80', '#8E6CCF', '#D4A017', '#C2185B', '#00838F', '#6D4C41', '#2E7D32', '#5C6BC0'];
SCR.users = {
  build: function (el) {
    el.appendChild(topbar('Users', 'Packers & Admins', 'admin', h('button', { class: 'ib', onclick: function () { userSheet(null); } }, icon('plus'))));
    el.appendChild(h('div', { id: 'us-body' }));
  },
  show: function () { loadUsersAdmin(); }
};
function loadUsersAdmin() {
  var b = clear($('us-body'));
  b.appendChild(h('div', { class: 'sk', style: { height: '64px', marginBottom: '8px' } })); b.appendChild(h('div', { class: 'sk', style: { height: '64px' } }));
  api('adminListUsers').then(function (r) {
    clear(b);
    if (!r.ok) { b.appendChild(h('div', { class: 'empty' }, r.error)); return; }
    drawUsers(r.users);
  });
}
function drawUsers(list) {
  var b = clear($('us-body'));
  S.users = list.filter(function (u) { return u.active; }); ls.set('pp3_users', S.users);
  b.appendChild(h('button', { class: 'btn btn-p', onclick: function () { userSheet(null); } }, icon('plus'), 'Naya User add karo'));
  var wrap = h('div', { class: 'stagger' });
  list.forEach(function (u) {
    wrap.appendChild(h('div', { class: 'list-row', style: { opacity: u.active ? 1 : .55 } },
      h('button', { class: 'urow', onclick: function () { userSheet(u); } }, avatar(u, 46), h('div', { class: 'm' }, h('div', { class: 't' }, u.name + (me() && u.id === me().id ? ' (aap)' : '')),
        h('div', { class: 's' }, roleLabel(u.role) + ' · ' + (u.gender === 'f' ? 'Female' : 'Male') + (u.active ? '' : ' · Disabled')))),
      u.active ? h('button', { class: 'linkbtn', onclick: function () { shareLinkSheet(u); } }, icon('link'), 'Link') : null,
      me() && u.id !== me().id ? h('button', { class: 'ib us-del', 'aria-label': u.name + ' ko hatao', onclick: function () { removeUserConfirm(u); } }, icon('trash')) : null));
  });
  b.appendChild(wrap);
}
function userSheetReopen(d, isNew, pin, orig) { userSheet(orig, d, pin); }
function userSheet(u, draft, pinDraft) {
  var isNew = !u;
  var d = draft || (u ? Object.assign({}, u) : { name: '', gender: 'm', role: 'packer', color: COLORS[(S.users.length + 1) % COLORS.length], active: true });
  if (!draft) d.photoChanged = false;
  openSheet(function (sh) {
    var prev = h('div', { style: { display: 'flex', justifyContent: 'center', margin: '4px 0 14px' } });
    function drawPrev() {
      clear(prev).appendChild(h('div', { class: 'av-edit' }, h('div', { class: 'av-ring big' }, avatar(d, 86)),
        h('button', { class: 'av-cam', onclick: function () {
          var keep = sh.innerHTML ? null : null;
          var st = { name: name.value, pin: pin.value };
          CAP.avFor = d; CAP.avDone = function () { d.name = st.name; userSheetReopen(d, isNew, st.pin, u); };
          pick('gal', 'avatar', {});
        } }, icon('camera'))));
    }
    drawPrev();
    var name = h('input', { class: 'inp', placeholder: 'Naam', value: d.name });
    var gm = h('button', { class: d.gender !== 'f' ? 'on' : '', onclick: function () { d.gender = 'm'; gm.className = 'on'; gf.className = ''; drawPrev(); } }, avatar({ gender: 'm', color: d.color }, 48), 'Male');
    var gf = h('button', { class: d.gender === 'f' ? 'on' : '', onclick: function () { d.gender = 'f'; gf.className = 'on'; gm.className = ''; drawPrev(); } }, avatar({ gender: 'f', color: d.color }, 48), 'Female');
    var sw = h('div', { class: 'swatches' });
    COLORS.forEach(function (c) {
      sw.appendChild(h('button', { class: d.color === c ? 'on' : '', style: { background: c }, onclick: function () {
        d.color = c; Array.prototype.forEach.call(sw.children, function (x) { x.className = ''; }); this.className = 'on'; drawPrev();
        clear(gm); gm.appendChild(avatar({ gender: 'm', color: c }, 48)); gm.appendChild(document.createTextNode('Male'));
        clear(gf); gf.appendChild(avatar({ gender: 'f', color: c }, 48)); gf.appendChild(document.createTextNode('Female'));
      } }));
    });
    var role = h('div', { class: 'seg' });
    [['packer', 'Packer'], ['dispatch', 'Dispatch'], ['auditor', 'Auditor'], ['admin', 'Admin']].forEach(function (x) {
      role.appendChild(h('button', { class: (d.role || 'packer') === x[0] ? 'on' : '', onclick: function () {
        d.role = x[0]; Array.prototype.forEach.call(role.children, function (c) { c.className = ''; }); this.className = 'on';
        if (roleHint) roleHint.textContent = ROLE_HINT[d.role];
      } }, x[1]));
    });
    var roleHint = h('div', { class: 'hint' }, ROLE_HINT[d.role || 'packer']);
    var pin = h('input', { class: 'inp', type: 'tel', inputmode: 'numeric', maxlength: '4', placeholder: isNew ? '4 digit PIN' : 'Naya PIN (reset ke liye, warna khali)', style: { textAlign: 'center', letterSpacing: '6px', fontSize: '18px' } });
    if (pinDraft) pin.value = pinDraft;
    var act = h('button', { class: 'tog' + (d.active ? ' on' : ''), onclick: function () { d.active = !d.active; act.classList.toggle('on', d.active); } });
    sh.appendChild(h('h2', null, isNew ? 'Naya User' : 'User Edit'));
    sh.appendChild(prev);
    sh.appendChild(h('label', { class: 'lb' }, 'Naam')); sh.appendChild(name);
    sh.appendChild(h('label', { class: 'lb' }, 'Gender')); sh.appendChild(h('div', { class: 'gender' }, gm, gf));
    sh.appendChild(h('label', { class: 'lb' }, 'Avatar color')); sh.appendChild(sw);
    sh.appendChild(h('label', { class: 'lb' }, 'Role')); sh.appendChild(role); sh.appendChild(roleHint);
    sh.appendChild(h('label', { class: 'lb' }, d.role === 'admin' ? 'Admin PIN' : 'PIN (optional — packer link se aate hain)')); sh.appendChild(pin);
    if (!isNew) sh.appendChild(h('div', { class: 'sw' }, h('span', null, 'Active (login kar sakta hai)'), act));
    sh.appendChild(h('div', { style: { height: '12px' } }));
    sh.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
      d.name = name.value.trim();
      if (!d.name) { toast('Naam likho', true); return; }
      if (pin.value && !/^\d{4}$/.test(pin.value)) { toast('PIN 4 digit ka', true); return; }
      if (isNew && d.role === 'admin' && !pin.value) { toast('Admin ke liye PIN do', true); return; }
      busy('Save ho raha hai…');
      api('adminSaveUser', { id: d.id, name: d.name, gender: d.gender, role: d.role, color: d.color, active: d.active, pin: pin.value || '', photo: draft || d.photo !== (u && u.photo) ? (d.photo || '') : null }).then(function (r) {
        unbusy();
        if (!r.ok) { toast(r.error, true); return; }
        closeSheet(); toast('Saved ✓'); drawUsers(r.users);
        if (isNew) { var nu = r.users.filter(function (x) { return x.name.toLowerCase() === d.name.toLowerCase(); })[0]; if (nu) setTimeout(function () { shareLinkSheet(nu); }, 450); }
      });
    } }, icon('check'), 'Save'));
    if (!isNew && !(me() && u.id === me().id)) sh.appendChild(h('button', { class: 'btn btn-od btn-sm', onclick: function () {
      confirmBox(u.name + ' ko delete karein?', 'Unki uploaded photos Drive me safe rahengi.', 'Delete', true).then(function (y) {
        if (!y) return;
        api('adminDeleteUser', u.id).then(function (r) { if (!r.ok) { toast(r.error, true); return; } toast('Deleted'); drawUsers(r.users); });
      });
    } }, icon('trash'), 'Delete user'));
  });
}

var ROLE_HINT = { packer: 'Packing, photo, manifest, reship', dispatch: 'Sirf Home + Dispatch check: packed par dispatch baaki DOC floor par check karega', admin: 'Sab kuch + settings' };
function roleLabel(r) { return r === 'admin' ? 'ADMIN' : r === 'dispatch' ? 'DISPATCH' : r === 'auditor' ? 'AUDITOR' : 'PACKER'; }

// Admin: remove any packer in one tap (their phone is logged out at once; photos stay in Drive).
function removeUserConfirm(u) {
  confirmBox(u.name + ' ko hatayein?', 'Is user ka login turant band ho jayega. Unki uploaded photos aur sheet records safe rahenge. Sirf rok na ho to "Active" off bhi kar sakte ho.', 'Haan, hatao', true).then(function (y) {
    if (!y) return;
    busy('Hata rahe hain…');
    api('adminDeleteUser', u.id).then(function (r) { unbusy(); if (!r.ok) { toast(r.error, true); return; } toast('✅ ' + u.name + ' hata diya'); drawUsers(r.users); });
  });
}
