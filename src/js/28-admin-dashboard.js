/* =====================================================================
 *  ADMIN: DASHBOARD
 * ===================================================================== */
SCR.dash = {
  build: function (el) {
    el.appendChild(topbar('Dashboard', null, 'admin', h('button', { class: 'ib', onclick: function () { loadDash(); } }, icon('refresh'))));
    var seg = h('div', { class: 'seg', id: 'dash-seg' });
    [[1, 'Aaj'], [7, '7 Din'], [30, '30 Din'], [3650, 'Sab']].forEach(function (x) {
      seg.appendChild(h('button', { 'data-d': x[0], onclick: function () { S.dashDays = x[0]; loadDash(); } }, x[1]));
    });
    el.appendChild(seg);
    el.appendChild(h('div', { id: 'dash-body' }));
  },
  show: function () { S.dashDays = S.dashDays || 1; loadDash(); }
};
function loadDash() {
  var seg = $('dash-seg').children;
  for (var i = 0; i < seg.length; i++) seg[i].classList.toggle('on', +seg[i].getAttribute('data-d') === S.dashDays);
  var b = clear($('dash-body'));
  b.appendChild(h('div', { class: 'kpis' }, h('div', { class: 'sk', style: { flex: 1, height: '86px' } }), h('div', { class: 'sk', style: { flex: 1, height: '86px' } }), h('div', { class: 'sk', style: { flex: 1, height: '86px' } })));
  b.appendChild(h('div', { class: 'sk', style: { height: '150px', margin: '14px 0' } }));
  api('getDashboard', S.dashDays).then(function (r) {
    clear(b);
    if (!r.ok) { b.appendChild(h('div', { class: 'empty' }, r.error)); return; }
    if (r.empty) { b.appendChild(h('div', { class: 'empty' }, h('div', { class: 'big' }, '📊'), 'Abhi tak koi order log nahi hua')); return; }
    var p = r.period, lbl = p.all ? 'All-time' : p.days === 1 ? 'Aaj' : p.days + ' din';
    var k1 = h('div', { class: 'v' }, 0), k2 = h('div', { class: 'v' }, 0), k3 = h('div', { class: 'v' }, 0);
    b.appendChild(h('div', { class: 'kpis stagger' }, h('div', { class: 'kpi' }, k1, h('div', { class: 'l' }, lbl + ' Orders')),
      h('div', { class: 'kpi' }, k2, h('div', { class: 'l' }, lbl + ' Photos')), h('div', { class: 'kpi' }, k3, h('div', { class: 'l' }, 'Packers'))));
    countUp(k1, p.orders); countUp(k2, p.photos); countUp(k3, p.packers);
    b.appendChild(h('div', { class: 'sec' }, 'Pichle 7 din (photos)'));
    var ch = h('div', { class: 'chart' }), mx = 1;
    r.week.forEach(function (w) { if (w.photos > mx) mx = w.photos; });
    r.week.forEach(function (w, i) {
      var bar = h('div', { class: 'bar' });
      ch.appendChild(h('div', { class: 'bw' }, h('div', { class: 'bv' }, w.photos || ''), bar, h('div', { class: 'bl' + (i === 6 ? ' t' : '') }, i === 6 ? 'Aaj' : w.label)));
      setTimeout(function () { bar.style.height = Math.round(w.photos / mx * 100) + '%'; }, 60 + i * 40);
    });
    b.appendChild(ch);
    b.appendChild(h('div', { class: 'sec' }, '🏆 Leaderboard · ' + lbl));
    var medals = ['🥇', '🥈', '🥉'];
    r.packers.slice(0, 15).forEach(function (pk, i) {
      var val = p.all ? pk.photos : pk.periodPhotos;
      b.appendChild(h('div', { class: 'list-row' }, h('div', { style: { width: '28px', textAlign: 'center', fontWeight: 800 } }, medals[i] || '#' + (i + 1)),
        avatar({ gender: pk.gender, color: pk.color || '#9AA' }, 40),
        h('div', { class: 'm' }, h('div', { class: 't' }, pk.name), h('div', { class: 's' }, (p.all ? pk.orders : pk.periodOrders) + ' orders · total ' + pk.photos + ' photos')),
        h('div', { style: { fontSize: '20px', fontWeight: 800, color: 'var(--brand)' } }, val)));
    });
    b.appendChild(h('div', { class: 'hint', style: { textAlign: 'center', marginTop: '12px' } }, 'All-time: ' + r.totals.orders + ' orders · ' + r.totals.photos + ' photos'));
  });
}
