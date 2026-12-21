/* =====================================================================
 *  ADMIN: MISSING PROOF CHECK
 * ===================================================================== */
SCR.recon = {
  build: function (el) {
    el.appendChild(topbar('Missing Proof Check', null, 'admin'));
    var ta = h('textarea', { class: 'inp mono', placeholder: 'DOC-PI-7468\n7453\nDOC-PI-7445 …' });
    var out = h('div');
    el.appendChild(h('div', { class: 'banner info' }, icon('listcheck', 'ico'), h('div', null, 'Doc numbers paste karo (line / comma / space se alag). Jin orders ki photo nahi hai wo ', h('b', null, 'lal'), ' dikhenge.')));
    el.appendChild(ta);
    el.appendChild(h('div', { class: 'row', style: { marginBottom: '14px' } },
      h('button', { class: 'btn btn-p btn-sm', onclick: function () {
        var docs = ta.value.split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) { return /^\d+$/.test(x) ? S.settings.docPrefix + x : x; });
        if (!docs.length) { toast('Doc numbers paste karo', true); return; }
        clear(out).appendChild(h('div', { class: 'sk', style: { height: '90px' } }));
        api('checkDocsStatus', docs).then(function (r) {
          clear(out);
          if (!r.ok) { out.appendChild(h('div', { class: 'empty' }, r.error)); return; }
          var res = r.results.sort(function (a, b) { return (a.ok === b.ok) ? 0 : a.ok ? 1 : -1; }), miss = res.filter(function (x) { return !x.ok; }).length;
          out.appendChild(h('div', { class: 'kpis' }, h('div', { class: 'kpi' }, h('div', { class: 'v', style: { color: 'var(--err)' } }, miss), h('div', { class: 'l' }, 'BINA PHOTO')),
            h('div', { class: 'kpi' }, h('div', { class: 'v', style: { color: 'var(--ok)' } }, res.length - miss), h('div', { class: 'l' }, 'PHOTO HAI'))));
          out.appendChild(h('button', { class: 'btn btn-g btn-sm', style: { margin: '10px 0' }, onclick: function () {
            var csv = 'Doc,Status,Photos\r\n' + res.map(function (x) { return x.doc + ',' + (x.ok ? 'Uploaded' : 'MISSING') + ',' + x.photos; }).join('\r\n');
            downloadBlob(new Blob([csv], { type: 'text/csv' }), 'MissingProof_' + todayISO() + '.csv');
          } }, icon('download'), 'Excel/CSV download'));
          res.forEach(function (x) { out.appendChild(h('div', { class: 'rc' + (x.ok ? '' : ' miss') }, h('span', null, x.ok ? '✅' : '❌'), h('span', { class: 'd' }, x.doc), h('span', null, x.ok ? x.photos + ' photo' : 'NO PHOTO'))); });
        });
      } }, icon('search'), 'Check karo'),
      h('button', { class: 'btn btn-g btn-sm', onclick: function () { ta.value = ''; clear(out); } }, 'Clear')));
    el.appendChild(out);
  }
};
