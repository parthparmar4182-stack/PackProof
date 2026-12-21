/* =====================================================================
 *  OVERVIEW  (order sheet vs uploaded proof)
 *  Complete = proof photos uploaded.  Pending = everything else.
 * ===================================================================== */
S.ov = ls.get('pp3_ov', null);          // last overview (offline copy)
S.ovDays = 30;
function loadOverview(days, cb) {
  days = days || S.ovDays;
  if (!online()) { if (cb) cb(S.ov && S.ov.days === days ? S.ov : null); return; }
  api('getOverview', days).then(function (r) {
    if (!r.ok) { if (cb) cb(null, r.error); return; }
    if (days === 30) { S.ov = r; ls.set('pp3_ov', r); }
    if (cb) cb(r);
  });
}
function fmtN(n) { n = Math.round(Number(n) || 0); return n.toLocaleString('en-IN'); }
function ageLabel(a) { return a == null ? '' : a <= 0 ? tr('Aaj') : a === 1 ? tr('Kal se') : a + tr(' din se'); }

/* ---------- Home card ---------- */
function overviewCard(wrap) {
  clear(wrap);
  var o = S.ov;
  if (!o && !online()) {
    wrap.appendChild(h('div', { class: 'ovcard' }, h('div', { class: 'ov-k' }, tr('Pending to pack · live')), h('div', { class: 'ov-foot' }, tr('Offline — internet aate hi overview dikhega'))));
    return;
  }
  if (!o) {
    wrap.appendChild(h('div', { class: 'ovcard' }, h('div', { class: 'ov-k' }, tr('Pending to pack · live')),
      h('div', { class: 'sk', style: { height: '44px', width: '50%', margin: '10px 0', opacity: .35 } }),
      h('div', { class: 'sk', style: { height: '14px', width: '80%', opacity: .35 } })));
    return;
  }
  var T = o.totals, A = o.aging;
  var old = A.yesterday + A.older;
  var pct = T.orders ? Math.round(T.completed / T.orders * 100) : 0;
  var today = o.week[o.week.length - 1] || { received: 0, packed: 0 };
  var big = h('span', { class: 'ov-big' }, '0');
  var card = h('button', { class: 'ovcard', onclick: function () { go('overview'); } },
    h('div', { class: 'ov-k' }, h('span', { class: 'live' }), tr('Pending to pack · live'), h('span', { class: 'ov-at' }, o.at)),
    h('div', { class: 'ov-main' }, big, h('span', { class: 'ov-u' }, tr('pcs'))),
    h('div', { class: 'ov-chips' },
      h('span', null, h('b', null, fmtN(T.pending)), ' ' + tr('docs')),
      old ? h('span', { class: 'warn' }, h('b', null, fmtN(old)), ' ' + tr('kal se')) : null,
      h('span', null, h('b', null, fmtN(T.pendingSkus)), ' SKUs')),
    h('div', { class: 'ov-foot' }, h('span', null, tr('Aaj aaye') + ': ' + today.received + ' · ' + tr('Pack hue') + ': ' + today.packed),
      h('span', null, pct + '% ' + tr('complete'))),
    h('div', { class: 'ov-bar' }, h('i', { style: { width: '0%' } })));
  wrap.appendChild(card);
  countUpBig(big, T.pendingQty);
  requestAnimationFrame(function () { setTimeout(function () { card.querySelector('.ov-bar i').style.width = pct + '%'; }, 80); });
  // mini chart: last 7 days received vs packed
  wrap.appendChild(weekChart(o.week, true));
}
function countUpBig(el, to) {
  to = Math.round(to || 0); var t0 = performance.now(), d = 900;
  (function f(t) { var p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3); el.textContent = fmtN(to * e); if (p < 1) requestAnimationFrame(f); })(t0);
}
function weekChart(week, mini) {
  var mx = 1;
  week.forEach(function (w) { mx = Math.max(mx, w.received, w.packed); });
  var c = h('div', { class: 'wchart' + (mini ? ' mini' : '') });
  c.appendChild(h('div', { class: 'wc-h' }, h('b', null, tr('Pichle 7 din')), h('span', null, h('i', { class: 'lg r' }), tr('Aaye'), h('i', { class: 'lg p' }), tr('Pack hue'))));
  var bars = h('div', { class: 'wc-bars' });
  week.forEach(function (w, i) {
    var r = h('i', { class: 'r' }), p = h('i', { class: 'p' });
    bars.appendChild(h('div', { class: 'wc-col' }, h('div', { class: 'wc-v' }, w.packed + '/' + w.received), h('div', { class: 'wc-pair' }, r, p), h('div', { class: 'wc-l' + (i === 6 ? ' t' : '') }, i === 6 ? tr('Aaj') : w.label)));
    setTimeout(function () { r.style.height = Math.round(w.received / mx * 100) + '%'; p.style.height = Math.round(w.packed / mx * 100) + '%'; }, 120 + i * 50);
  });
  c.appendChild(bars);
  return c;
}
function donut(pct, label) {
  var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 120 120'); s.setAttribute('class', 'donut');
  s.innerHTML = '<circle cx="60" cy="60" r="50" class="d0"/><circle cx="60" cy="60" r="50" class="d1" stroke-dasharray="314" stroke-dashoffset="314"/>' +
    '<text x="60" y="60" class="dt">' + pct + '%</text><text x="60" y="78" class="ds">' + label + '</text>';
  setTimeout(function () { var c = s.querySelector('.d1'); if (c) c.setAttribute('stroke-dashoffset', String(314 - 314 * pct / 100)); }, 120);
  return s;
}

/* ---------- Overview screen ---------- */
SCR.overview = {
  build: function (el) {
    el.appendChild(topbar(tr('Overview'), tr('Orders vs uploaded proof'), 'home', h('button', { class: 'ib', onclick: function () { drawOverview(true); } }, icon('refresh'))));
    var seg = h('div', { class: 'seg', id: 'ov-seg' });
    [[1, 'Aaj'], [7, '7 din'], [30, '30 din'], [3650, 'Sab']].forEach(function (x) {
      seg.appendChild(h('button', { 'data-d': x[0], onclick: function () { S.ovDays = x[0]; drawOverview(true); } }, x[1]));
    });
    el.appendChild(seg);
    el.appendChild(h('div', { id: 'ov-body' }));
  },
  show: function () { drawOverview(true); }
};
function drawOverview(reload) {
  Array.prototype.forEach.call($('ov-seg').children, function (b) { b.classList.toggle('on', +b.getAttribute('data-d') === S.ovDays); });
  var b = clear($('ov-body'));
  b.appendChild(h('div', { class: 'kgrid' }, [1, 2, 3, 4, 5, 6].map(function () { return h('div', { class: 'sk', style: { height: '78px' } }); })));
  b.appendChild(h('div', { class: 'sk', style: { height: '170px', marginTop: '12px' } }));
  loadOverview(S.ovDays, function (o, err) {
    clear(b);
    if (!o) { b.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '📊'), err || tr('Overview ke liye internet chahiye'))); return; }
    renderOverview(b, o);
  });
}
function kpi(v, l, cls, ic) {
  var n = h('b', null, '0');
  setTimeout(function () { countUpBig(n, v); }, 50);
  return h('div', { class: 'kp ' + (cls || '') }, h('span', { class: 'kpi-i' }, icon(ic)), n, h('small', null, l));
}
function renderOverview(b, o) {
  var T = o.totals, A = o.aging, AQ = o.agingQty;
  var pct = T.orders ? Math.round(T.completed / T.orders * 100) : 0;
  b.appendChild(h('div', { class: 'kgrid stagger' },
    kpi(T.orders, tr('Total orders'), '', 'clip'),
    kpi(T.completed, tr('Complete (photo ho gayi)'), 'ok', 'check'),
    kpi(T.pending, tr('Pending docs'), 'warn', 'clock'),
    kpi(T.pendingQty, tr('Pending pcs'), 'warn', 'box'),
    kpi(T.pendingSkus, tr('Pending SKUs'), '', 'listcheck'),
    kpi(o.completedToday || 0, tr('Aaj complete'), 'ok', 'chart')));
  b.appendChild(h('div', { class: 'card ov-split' }, donut(pct, tr('complete')),
    h('div', { class: 'ov-leg' },
      h('div', null, h('i', { class: 'dot ok' }), tr('Complete'), h('b', null, fmtN(T.completed) + ' · ' + fmtN(T.completedQty) + ' pcs')),
      h('div', null, h('i', { class: 'dot warn' }), tr('Pending'), h('b', null, fmtN(T.pending) + ' · ' + fmtN(T.pendingQty) + ' pcs')),
      h('div', { class: 'ov-age' },
        ageBar(tr('Aaj ke'), A.today, AQ.today, T.pending, 'a0'),
        ageBar(tr('Kal ke'), A.yesterday, AQ.yesterday, T.pending, 'a1'),
        ageBar(tr('Purane (2+ din)'), A.older, AQ.older, T.pending, 'a2')))));
  b.appendChild(weekChart(o.week, false));
  // pending list
  var q = h('input', { class: 'inp', placeholder: tr('Doc ya party se dhundo…') });
  var list = h('div');
  b.appendChild(h('div', { class: 'sec' }, tr('Upload baaki — Pending docs') + ' (' + fmtN(T.pending) + ')', isAdmin() ? h('button', { onclick: function () { exportPending(o); } }, '⬇ CSV') : null));
  b.appendChild(q); b.appendChild(list);
  var limit = 40;
  function drawList() {
    clear(list);
    var s = q.value.trim().toLowerCase();
    var arr = o.pending.filter(function (p) { return !s || (p.doc + ' ' + p.party).toLowerCase().indexOf(s) >= 0; });
    if (!arr.length) { list.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '🎉'), tr('Koi pending order nahi!'))); return; }
    arr.slice(0, limit).forEach(function (p, i) {
      list.appendChild(h('button', { class: 'pend', style: { animationDelay: Math.min(i, 12) * 0.03 + 's' }, onclick: function () { setDoc(p.doc); go('capture'); } },
        h('div', { class: 'pd-age ' + (p.age >= 2 ? 'a2' : p.age === 1 ? 'a1' : 'a0') }, p.age == null ? '–' : p.age <= 0 ? tr('Aaj') : p.age + 'd'),
        h('div', { class: 'm' }, h('div', { class: 't' }, p.doc), h('div', { class: 's' }, (p.party || '—') + (p.dispatch ? ' · 🚚 ' + p.dispatch : ''))),
        h('div', { class: 'pd-q' }, h('b', null, fmtN(p.qty)), h('small', null, p.lines + ' SKU' + (p.boxes ? ' · ' + p.boxes + ' box' : '')))));
    });
    if (arr.length > limit) list.appendChild(h('button', { class: 'btn btn-g btn-sm', onclick: function () { limit += 60; drawList(); } }, tr('Aur dikhao') + ' (' + (arr.length - limit) + ')'));
    if (o.pendingMore) list.appendChild(h('div', { class: 'hint center' }, '+' + o.pendingMore + ' ' + tr('aur purane (Sab me dekho)')));
  }
  q.addEventListener('input', function () { limit = 40; drawList(); });
  drawList();
  // top pending SKUs
  b.appendChild(h('div', { class: 'sec' }, tr('Sabse zyada pending SKUs')));
  var mx = o.topSkus.length ? o.topSkus[0].qty : 1;
  o.topSkus.slice(0, 12).forEach(function (x) {
    b.appendChild(h('div', { class: 'skr' }, h('div', { class: 'm' }, h('div', { class: 'sku-t' }, x.sku), h('div', { class: 's' }, x.product + ' · ' + x.docs + ' docs'),
      h('div', { class: 'sbar ok' }, h('i', { style: { width: Math.round(x.qty / mx * 100) + '%' } }))), h('div', { class: 'pd-q' }, h('b', null, fmtN(x.qty)), h('small', null, 'pcs'))));
  });
  // recently completed
  if (o.recentDone.length) {
    b.appendChild(h('div', { class: 'sec' }, tr('Abhi complete hue')));
    o.recentDone.slice(0, 10).forEach(function (x) {
      b.appendChild(h('div', { class: 'list-row' }, h('div', { class: 'ri ok' }, icon('check')),
        h('div', { class: 'm' }, h('div', { class: 't' }, x.doc + (x.party ? ' · ' + x.party : '')), h('div', { class: 's' }, x.packer + ' · ' + fmtTime(x.at))),
        h('span', { class: 'badge b-ok' }, x.photos + ' 📷')));
    });
  }
  if (isAdmin() && o.packersToday && Object.keys(o.packersToday).length) {
    b.appendChild(h('div', { class: 'sec' }, tr('Aaj kisne kitne orders complete kiye')));
    Object.keys(o.packersToday).sort(function (a, c) { return o.packersToday[c] - o.packersToday[a]; }).forEach(function (n) {
      b.appendChild(h('div', { class: 'list-row' }, h('div', { class: 'ri' }, icon('user')), h('div', { class: 'm' }, h('div', { class: 't' }, n)), h('b', { style: { color: 'var(--brand)', fontSize: '18px' } }, o.packersToday[n])));
    });
  }
  b.appendChild(h('div', { class: 'hint center' }, tr('Updated') + ' ' + o.at + (o.cached ? ' · cache' : '')));
}
function ageBar(l, n, q, tot, cls) {
  return h('div', { class: 'agb' }, h('span', null, l), h('div', { class: 'agt' }, h('i', { class: cls, style: { width: (tot ? Math.round(n / tot * 100) : 0) + '%' } })), h('b', null, n + ' · ' + fmtN(q) + ' pcs'));
}
function exportPending(o) {
  var rows = [['Doc', 'Party', 'Order date', 'Age (days)', 'Pcs', 'SKU lines', 'Boxes', 'Dispatch']];
  o.pending.forEach(function (p) { rows.push([p.doc, p.party, p.day, p.age, p.qty, p.lines, p.boxes, p.dispatch]); });
  var csv = rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
  downloadBlob(new Blob([csv], { type: 'text/csv' }), 'PackProof_Pending_' + todayISO() + '.csv');
}
