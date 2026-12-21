/* =====================================================================
 *  ADMIN: ORDER SHEET & DOC FORMAT
 * ===================================================================== */
SCR.sheetcfg = {
  build: function (el) { el.appendChild(topbar('Order Sheet & Doc', null, 'admin')); el.appendChild(h('div', { id: 'sc-body' })); },
  show: function () {
    var b = clear($('sc-body'));
    b.appendChild(h('div', { class: 'sk', style: { height: '240px' } }));
    api('adminGetSettings').then(function (r) {
      clear(b);
      if (!r.ok) { b.appendChild(h('div', { class: 'empty' }, r.error)); return; }
      var s = r.settings;
      var px = h('input', { class: 'inp mono', value: s.docPrefix });
      var sl = h('input', { class: 'inp', value: s.orderSheetId ? 'https://docs.google.com/spreadsheets/d/' + s.orderSheetId + '/edit' : '', placeholder: 'Google Sheet link' });
      var ot = h('input', { class: 'inp', value: s.orderTab || '', placeholder: 'Auto (jis tab me DOC No. + SKU + Qty ho)' });
      var stt = h('input', { class: 'inp', value: s.statusTab || '', placeholder: 'Auto (jis tab me DOC No. + TOTAL BOX ho)' });
      var rsf = h('input', { class: 'inp', value: s.reshipFolderId ? 'https://drive.google.com/drive/folders/' + s.reshipFolderId : '', placeholder: 'Reship photos ka Drive folder link' });
      var rss = h('input', { class: 'inp', value: s.reshipSheetId ? 'https://docs.google.com/spreadsheets/d/' + s.reshipSheetId + '/edit' : '', placeholder: 'Khali = app khud "PackProof Reship Log" banayega' });
      var gal = !!s.allowGallery;
      var galT = h('button', { class: 'tog' + (gal ? ' on' : ''), onclick: function () { gal = !gal; galT.classList.toggle('on', gal); } });
      var sample = h('input', { class: 'inp', inputmode: 'numeric', placeholder: 'Test ke liye doc number (jaise 7468)' });
      var out = h('div');
      b.appendChild(h('div', { class: 'card' },
        h('h3', null, 'Doc Number Format'),
        h('div', { class: 'hint', style: { margin: '0 0 10px' } }, 'Packer sirf number likhega, ye prefix apne-aap lagega. Isse "DOC-PI8138" jaisi galti kabhi nahi hogi.'),
        h('label', { class: 'lb' }, 'Prefix'), px));
      b.appendChild(h('div', { class: 'card' },
        h('h3', null, 'Order Google Sheet'),
        h('div', { class: 'hint', style: { margin: '0 0 10px' } }, 'Columns: Name · DOC No. · Product · SKU · Qty. Sheet script wale account ke paas khulni chahiye.'),
        h('label', { class: 'lb' }, 'Sheet link'), sl,
        h('label', { class: 'lb' }, 'Order tab naam (optional)'), ot,
        h('label', { class: 'lb' }, 'Status tab naam (optional — Total Box, Dispatch)'), stt));
      b.appendChild(h('div', { class: 'card' }, h('h3', null, '🔁 Reship'),
        h('div', { class: 'hint', style: { margin: '0 0 10px' } }, 'Reship ki photos is alag folder me jayengi (andar Doc → Date folder). Record alag Google Sheet me.'),
        h('label', { class: 'lb' }, 'Reship Drive folder'), rsf,
        h('label', { class: 'lb' }, 'Reship log Google Sheet (optional)'), rss));
      b.appendChild(h('div', { class: 'card' }, h('h3', null, 'Photo rules'),
        h('div', { class: 'sw', style: { borderBottom: 0 } }, h('span', null, 'Packers Gallery se purani photo upload kar sakein'), galT),
        h('div', { class: 'hint', style: { margin: 0 } }, 'Band rakhna best hai: proof hamesha live camera se hoga aur photo phone ki Gallery me save nahi hogi.')));
      b.appendChild(h('button', { class: 'btn btn-p', onclick: function () {
        busy('Save…');
        api('adminSaveSettings', { docPrefix: px.value, orderSheet: sl.value, orderTab: ot.value, statusTab: stt.value, allowGallery: gal, reshipFolder: rsf.value.trim(), reshipSheet: rss.value.trim() }).then(function (x) {
          unbusy();
          if (!x.ok) { toast(x.error, true); return; }
          S.settings.docPrefix = x.settings.docPrefix; S.settings.allowGallery = !!x.settings.allowGallery; ls.set('pp3_settings', S.settings);
          S.orderLive = {}; toast('Saved ✓'); loadOrderIndex();
        });
      } }, icon('check'), 'Save'));
      b.appendChild(h('div', { class: 'card' }, h('h3', null, 'Test karo'), sample,
        h('button', { class: 'btn btn-soft btn-sm', onclick: function () {
          clear(out).appendChild(h('div', { class: 'sk', style: { height: '80px' } }));
          api('adminTestOrderSheet', sample.value ? canonDoc(S.settings.docPrefix + sample.value.replace(/\D/g, '')) : '').then(function (x) {
            clear(out);
            if (!x.ok) { out.appendChild(h('div', { class: 'banner err' }, x.error)); return; }
            var m = x.meta || {};
            out.appendChild(h('div', { class: 'banner ' + (m.data ? 'info' : 'err') }, h('div', null,
              h('b', null, x.name), h('div', null, 'Order tab: ' + (m.data ? m.data.name : '❌ nahi mila')), h('div', null, 'Status tab: ' + (m.status ? m.status.name : '— (optional)')),
              h('div', { style: { fontSize: '12px', marginTop: '4px' } }, 'Tabs: ' + x.tabs.join(', ')))));
            if (x.sample) {
              var w = h('div'); out.appendChild(w);
              drawOrder(w, x.sample.doc, Object.assign({ uploaded: { count: 0, boxes: [] } }, x.sample), false);
            }
          });
        } }, icon('search'), 'Test')));
      b.appendChild(out);
    });
  }
};
