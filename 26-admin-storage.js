/* =====================================================================
 *  ADMIN: STORAGE (multi Drive / multi account, auto switch)
 * ===================================================================== */
SCR.storage = {
  build: function (el) {
    el.appendChild(topbar('Storage', 'Drive full hone par auto-switch', 'admin', h('button', { class: 'ib', onclick: function () { loadStorage(); } }, icon('refresh'))));
    el.appendChild(h('div', { id: 'stg-body' }));
  },
  show: function () { loadStorage(); }
};
function loadStorage() {
  var b = clear($('stg-body'));
  b.appendChild(h('div', { class: 'sk', style: { height: '120px', marginBottom: '10px' } })); b.appendChild(h('div', { class: 'sk', style: { height: '120px' } }));
  api('adminGetSettings').then(function (r) {
    clear(b);
    if (!r.ok) { b.appendChild(h('div', { class: 'empty' }, r.error)); return; }
    S.appEmail = r.me;
    var active = r.targets.filter(function (t) { return t.status === 'active'; })[0];
    if (!active) b.appendChild(h('div', { class: 'banner err' }, icon('alert', 'ico'), h('div', null, h('b', null, 'Koi active storage nahi!'), ' Uploads ruk gaye hain. Neeche storage add karo ya kisi ko Active karo.')));
    b.appendChild(h('div', { class: 'banner info' }, icon('drive', 'ico'), h('div', null, 'Uploads ', h('b', null, active ? '"' + active.label + '"' : '—'), ' me ja rahe hain. Jab ye full hoga, app apne-aap agli ', h('b', null, 'Standby'), ' storage par switch karega.')));
    r.targets.forEach(function (t) { b.appendChild(targetCard(t, r.me)); });
    b.appendChild(h('button', { class: 'btn btn-p', onclick: addTargetSheet }, icon('plus'), 'Nayi Storage add karo'));
    if (r.events && r.events.length) {
      b.appendChild(h('div', { class: 'sec' }, 'Storage history'));
      var c = h('div', { class: 'card', style: { padding: '6px 14px' } });
      r.events.slice(0, 12).forEach(function (e) { c.appendChild(h('div', { class: 'ev' }, h('small', null, e.at), e.msg)); });
      b.appendChild(c);
    }
    b.appendChild(h('div', { class: 'hint' }, 'App account: ' + r.me));
  });
}
function targetCard(t, myMail) {
  var u = t.usage || {}, pct = u.limit ? Math.min(100, u.used / u.limit * 100) : 0;
  var badge = { active: ['b-ok', 'ACTIVE'], standby: ['b-brand', 'STANDBY'], full: ['b-err', 'FULL'], off: ['b-mute', 'OFF'] }[t.status] || ['b-mute', t.status];
  var card = h('div', { class: 'tgt' + (t.status === 'active' ? ' active' : '') },
    h('div', { class: 'tt' }, h('div', { class: 'mi', style: { width: '36px', height: '36px', borderRadius: '11px', background: 'var(--brandSoft)', color: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center' } }, icon(t.kind === 'relay' ? 'users' : 'folder')),
      h('b', null, t.label), h('span', { class: 'badge ' + badge[0] }, badge[1])),
    h('div', { class: 'ts' }, t.kind === 'relay' ? 'Dusra account: ' + (u.email || '?') : (t.sharedDrive ? 'Shared Drive folder' : 'Folder · ' + (u.email || myMail))));
  if (u.error) card.appendChild(h('div', { class: 'banner err', style: { margin: '0 0 8px', padding: '8px 10px', fontSize: '12px' } }, u.error));
  else if (u.limit) {
    card.appendChild(h('div', { class: 'ub' }, h('i', { class: pct > 97 ? 'full' : pct > 85 ? 'hi' : '', style: { width: pct + '%' } })));
    card.appendChild(h('div', { class: 'ul' }, h('span', null, gb(u.used) + ' used'), h('span', null, gb(u.limit - u.used) + ' khali / ' + gb(u.limit))));
  } else card.appendChild(h('div', { class: 'ul' }, h('span', null, t.sharedDrive ? 'Shared Drive — org storage' : 'Usage pata nahi')));
  var acts = h('div', { class: 'ta' });
  if (t.status !== 'active') acts.appendChild(h('button', { style: { color: 'var(--ok)' }, onclick: function () { setTargetStatus(t, 'active'); } }, 'Active karo'));
  if (t.status === 'full' || t.status === 'off') acts.appendChild(h('button', { onclick: function () { setTargetStatus(t, 'standby'); } }, 'Standby'));
  if (t.status === 'standby') acts.appendChild(h('button', { onclick: function () { setTargetStatus(t, 'off'); } }, 'Off'));
  if (t.link) acts.appendChild(h('button', { onclick: function () { openUrl(t.link); } }, 'Kholo'));
  if (t.status !== 'active') acts.appendChild(h('button', { style: { color: 'var(--err)' }, onclick: function () {
    confirmBox('"' + t.label + '" list se hatayein?', 'Sirf app ki list se hategi. Drive me files safe rahengi (lekin purane orders ka lookup is storage se nahi hoga).', 'Hatao', true).then(function (y) {
      if (y) api('adminRemoveTarget', t.id).then(function (r) { if (!r.ok) toast(r.error, true); loadStorage(); });
    });
  } }, 'Remove'));
  card.appendChild(acts);
  return card;
}
function setTargetStatus(t, st) {
  busy('Update ho raha hai…');
  api('adminSetTargetStatus', t.id, st).then(function (r) {
    unbusy();
    if (!r.ok) { toast(r.error, true); return; }
    if (st === 'active') { S.storageFull = false; Outbox.retryNow(S.jobs.filter(function (j) { return j.status === 'blocked'; }).map(function (j) { return j.id; })); }
    toast('Updated ✓'); loadStorage();
  });
}
function addTargetSheet() {
  var kind = 'relay';
  openSheet(function (sh) {
    sh.appendChild(h('h2', null, 'Nayi Storage'));
    var seg = h('div', { class: 'seg' });
    var b1 = h('button', { class: 'on', onclick: function () { kind = 'relay'; b1.className = 'on'; b2.className = ''; draw(); } }, icon('users'), 'Dusra Google Account');
    var b2 = h('button', { onclick: function () { kind = 'folder'; b2.className = 'on'; b1.className = ''; draw(); } }, icon('folder'), 'Drive Folder link');
    seg.appendChild(b1); seg.appendChild(b2);
    sh.appendChild(seg);
    var body = h('div'); sh.appendChild(body);
    var key = '';
    function draw() {
      clear(body);
      var label = h('input', { class: 'inp', placeholder: 'Naam (jaise "Drive 2 - packproof2@gmail")' });
      if (kind === 'folder') {
        var link = h('input', { class: 'inp', placeholder: 'https://drive.google.com/drive/folders/…' });
        body.appendChild(h('div', { class: 'banner warn' }, icon('alert', 'ico'), h('div', null,
          h('b', null, 'Zaroori baat: '), 'Google ka niyam hai — file jo account banata hai, storage usi account ki lagti hai. Ye app ', h('b', null, S.appEmail || 'script wale account'),
          ' se chalta hai, isliye ', h('b', null, 'dusre Gmail ka normal folder jodne se nayi jagah NAHI milti'), '. Ye option sirf Shared Drive (Google Workspace) ya folder badalne ke liye hai. Nayi 15 GB ke liye "Dusra Google Account" use karo.')));
        body.appendChild(h('label', { class: 'lb' }, 'Folder link')); body.appendChild(link);
        body.appendChild(h('label', { class: 'lb' }, 'Naam')); body.appendChild(label);
        body.appendChild(h('button', { class: 'btn btn-p', onclick: function () { submit({ kind: 'folder', link: link.value, label: label.value }); } }, icon('plus'), 'Add karo'));
      } else {
        var url = h('input', { class: 'inp', placeholder: 'https://script.google.com/macros/s/…/exec' });
        var keyBox = h('div', { class: 'code mono' }, key || 'Key ban rahi hai…');
        if (!key) api('adminNewRelayKey').then(function (r) { if (r.ok) { key = r.key; keyBox.textContent = key; } });
        body.appendChild(h('div', { class: 'banner info' }, icon('drive', 'ico'), h('div', null, 'Isse ', h('b', null, 'dusre Gmail ki puri 15 GB'), ' milti hai. Jitne chahe utne accounts jod sakte ho — ek bharega to app agle par chala jayega.')));
        body.appendChild(h('ol', { class: 'steps' },
          h('li', null, 'Dusre Gmail se ', h('b', null, 'script.google.com'), ' kholo → New project'),
          h('li', null, 'Neeche "Relay code copy" dabao aur pura code paste karo'),
          h('li', null, 'Code ki line ', h('span', { class: 'mono' }, "RELAY_KEY = '…'"), ' me ye key paste karo:'),
          h('li', { style: { listStyle: 'none', marginLeft: '-20px' } }, keyBox, h('button', { class: 'chip', onclick: function () { copyText(key); } }, '📋 Key copy')),
          h('li', null, 'Run → ', h('span', { class: 'mono' }, 'AUTHORIZE_ONCE'), ' (permission Allow karo)'),
          h('li', null, 'Deploy → New deployment → Web app → Execute as: ', h('b', null, 'Me'), ', Who has access: ', h('b', null, 'Anyone')),
          h('li', null, 'Web app URL copy karke yahan paste karo')));
        body.appendChild(h('button', { class: 'btn btn-soft btn-sm', onclick: function () { copyText($('relay-src').textContent.trim()); } }, icon('copy'), 'Relay code copy karo'));
        body.appendChild(h('label', { class: 'lb' }, 'Relay Web App URL')); body.appendChild(url);
        body.appendChild(h('label', { class: 'lb' }, 'Naam (optional)')); body.appendChild(label);
        body.appendChild(h('button', { class: 'btn btn-p', onclick: function () { submit({ kind: 'relay', url: url.value.trim(), key: key, label: label.value }); } }, icon('plus'), 'Connect karo'));
      }
    }
    function submit(spec) {
      busy('Check ho raha hai…');
      api('adminAddTarget', spec).then(function (r) {
        unbusy();
        if (!r.ok) { toast(r.error, true); return; }
        closeSheet();
        if (r.warning) openSheet(function (s2) { s2.appendChild(h('h2', null, 'Add ho gaya — lekin dhyan do')); s2.appendChild(h('div', { class: 'banner warn' }, r.warning)); s2.appendChild(h('button', { class: 'btn btn-p', onclick: closeSheet }, 'Samajh gaya')); });
        else toast('Storage add ho gayi ✓');
        loadStorage();
      });
    }
    draw();
  });
}
