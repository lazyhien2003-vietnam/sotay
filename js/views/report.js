/* =====================================================================
   BÁO CÁO ĐÁNH GIÁ THEO KỲ: chỉ số chính, nhận xét tự động, theo tháng,
   hạng mục so ngân sách, cơ cấu, tài sản – nợ, quỹ, thói quen, sách,
   việc – mốc, thay đổi hệ thống. Xuất PDF (in) và Excel.
   ===================================================================== */
const RpS = { per: 'm1', cmp: 'prev', from: '', to: '' };
const loadScript = src => new Promise((res, rej) => { if ([...document.scripts].some(s => s.src.endsWith(src))) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Không tải được ' + src)); document.head.appendChild(s); });
function periodRange(per, from, to) {
  const t = todayStr(), m = ymNow(), y = +t.slice(0, 4), q = Math.floor((+t.slice(5, 7) - 1) / 3);
  const me = ym => ym + '-' + pad(dimYm(ym));
  const qs = (yy, qq) => [yy + '-' + pad(qq * 3 + 1) + '-01', me(yy + '-' + pad(qq * 3 + 3))];
  switch (per) {
    case 'm0': return [m + '-01', me(m), 'Tháng ' + m.slice(5) + '/' + y, 'month'];
    case 'm1': { const p = addMonth(m, -1); return [p + '-01', me(p), 'Tháng ' + p.slice(5) + '/' + p.slice(0, 4), 'month']; }
    case 'q0': return qs(y, q).concat(['Quý ' + (q + 1) + '/' + y, 'quarter']);
    case 'q1': { const yy = q ? y : y - 1, qq = q ? q - 1 : 3; return qs(yy, qq).concat(['Quý ' + (qq + 1) + '/' + yy, 'quarter']); }
    case 'h6': { const s = addMonth(m, -5); return [s + '-01', me(m), '6 tháng ' + s.slice(5) + '/' + s.slice(0, 4) + ' – ' + m.slice(5) + '/' + y, 'custom']; }
    case 'y0': return [y + '-01-01', y + '-12-31', 'Năm ' + y, 'year'];
    case 'y1': return [(y - 1) + '-01-01', (y - 1) + '-12-31', 'Năm ' + (y - 1), 'year'];
    default: return [from || m + '-01', to || t, 'Từ ' + dFull(from) + ' đến ' + dFull(to), 'custom'];
  }
}
function compareRange(a, b, kind, cmp) {
  if (cmp === 'none') return null;
  const shiftY = s => (+s.slice(0, 4) - 1) + s.slice(4);
  if (cmp === 'yoy') { let e = shiftY(b); if (e.slice(5) === '02-29') e = e.slice(0, 8) + '28'; return [shiftY(a), e, 'Cùng kỳ năm trước']; }
  const months = (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)) + 1;
  if (kind !== 'custom' && a.slice(8) === '01') { const s = addMonth(a.slice(0, 7), -months); const e = addMonth(s, months - 1); return [s + '-01', e + '-' + pad(dimYm(e)), 'Kỳ liền trước']; }
  const n = Core.diffDays(a, b) + 1; return [addDays(a, -n), addDays(a, -1), 'Kỳ liền trước'];
}
function buildReport(a, b) {
  const txs = txIn(a, b), s = summarize(txs), months = [];
  for (let ym = a.slice(0, 7); ym <= b.slice(0, 7); ym = addMonth(ym, 1)) months.push(ym);
  const budChi = sum(D.categories.filter(c => c.loai === 'Chi'), c => budgetRange(c.id, a, b));
  const cats = D.categories.filter(c => c.loai === 'Chi').map(c => ({ c, a: s.byCat.get(c.id) || 0, b: budgetRange(c.id, a, b) })).filter(x => x.a || x.b).sort((x, y) => y.a - x.a);
  const perMonth = months.map(ym => { const ms = summarize(txIn(ym + '-01' > a ? ym + '-01' : a, ym + '-31' < b ? ym + '-' + pad(dimYm(ym)) : b)); return { ym, thu: ms.thu, chi: ms.chi, tl: ms.tl, bud: sum(D.categories.filter(c => c.loai === 'Chi'), c => budgetOf(c.id, ym)) }; });
  const days = Core.diffDays(a, b) + 1;
  const lmA = addMonth(a.slice(0, 7), -1), lmB = b.slice(0, 7) <= ymNow() ? b.slice(0, 7) : ymNow();
  const nwA = hasBalances(lmA) ? netWorth(lmA) : null, nwB = hasBalances(lmB) ? netWorth(lmB) : (hasBalances(addMonth(lmB, -1)) ? netWorth(addMonth(lmB, -1)) : null);
  const hbMonths = months.filter(m => m <= ymNow()).map(m => habitMonthStats(m)).filter(x => x.n);
  const hbMap = new Map(); hbMonths.forEach(ms => ms.list.forEach(x => { const o = hbMap.get(x.h.id) || { h: x.h, c: 0, t: 0 }; o.c += x.c; o.t += x.t; hbMap.set(x.h.id, o); }));
  const books = D.books.filter(x => x.finished && x.finished >= a && x.finished <= b);
  const pages = sum(D.reading_logs.filter(l => l.day >= a && l.day <= b), l => Math.max(0, l.to_page - l.from_page));
  const acts = D.items.filter(i => i.kind === 'action' && i.due_date && i.due_date >= a && i.due_date <= b);
  const todosDone = D.items.filter(i => i.kind === 'todo' && i.done_at && i.done_at.slice(0, 10) >= a && i.done_at.slice(0, 10) <= b).length + D.item_occurrences.filter(o => o.status === 'done' && o.occ_date >= a && o.occ_date <= b).length;
  return { a, b, days, s, budChi, cats, perMonth, nwA, nwB, lmA, lmB, hb: [...hbMap.values()], cig: metricAvg('cigarettes', a, b), weight: metricAvg('weight', a, b), books, pages, acts, todosDone,
    savings: D.savings.filter(x => x.active !== false).map(x => { const endYm = b.slice(0, 7) < ymNow() ? b.slice(0, 7) : ymNow(), t = savingStatus(x, endYm); return { x, t, inP: sum(t.inTx.filter(y => y.tx_date >= a), y => +y.amount) }; }),
    funds: D.funds.filter(f => f.active).map(f => ({ f, st: fundStatus(f, b.slice(0, 7) < ymNow() ? b.slice(0, 7) : ymNow()) })), top: s.chiTx.slice().sort((x, y) => y.amount - x.amount).slice(0, 10) };
}
function insights(R, C) {
  const out = [], s = R.s;
  if (s.thu) out.push([s.tl / s.thu >= .3 ? 'good' : 'warn', 'Tỷ lệ tích lũy ' + Math.round(s.tl / s.thu * 100) + '% (mục tiêu ≥ 30%).']);
  if (s.surplus < 0) out.push(['bad', 'Thâm hụt ' + fmt(-s.surplus) + ' đ (thu < chi + tích lũy).']);
  if (R.budChi) out.push([s.chi > R.budChi ? 'bad' : 'good', 'Đã chi ' + Math.round(s.chi / R.budChi * 100) + '% ngân sách kỳ (' + fmtS(s.chi) + ' / ' + fmtS(R.budChi) + ').']);
  const over = R.cats.filter(x => x.b && x.a > x.b * 1.1); if (over.length) out.push(['warn', 'Vượt ngân sách > 10%: ' + over.slice(0, 5).map(x => x.c.name + ' (+' + Math.round((x.a / x.b - 1) * 100) + '%)').join(', ') + '.']);
  const mo = R.perMonth.filter(m => m.bud && m.chi > m.bud); if (mo.length && R.perMonth.length > 1) out.push(['warn', mo.length + '/' + R.perMonth.length + ' tháng vượt ngân sách chi: ' + mo.map(m => m.ym.slice(5) + '/' + m.ym.slice(2, 4)).join(', ') + '.']);
  const nob = R.cats.filter(x => !x.b && x.a); if (nob.length) out.push(['warn', 'Chi ngoài ngân sách ' + fmtS(sum(nob, x => x.a)) + ' ở ' + nob.length + ' hạng mục.']);
  if (C) { const d = R.cats.map(x => ({ c: x.c, d: x.a - (C.s.byCat.get(x.c.id) || 0) })).sort((p, q) => q.d - p.d); if (d[0] && d[0].d > 0) out.push(['', 'Tăng mạnh nhất so với ' + C.label.toLowerCase() + ': ' + d[0].c.name + ' +' + fmtS(d[0].d) + '.']); const dn = d[d.length - 1]; if (dn && dn.d < 0) out.push(['good', 'Giảm mạnh nhất: ' + dn.c.name + ' ' + fmtS(dn.d) + '.']); }
  if (s.habit) out.push(['warn', 'Chi "thói quen cần giảm" ' + fmtS(s.habit) + ' ≈ ' + fmtS(s.habit / R.days * 365) + '/năm.']);
  if (R.nwA && R.nwB) out.push([R.nwB.net >= R.nwA.net ? 'good' : 'bad', 'Tài sản ròng ' + (R.nwB.net >= R.nwA.net ? 'tăng ' : 'giảm ') + fmtS(Math.abs(R.nwB.net - R.nwA.net)) + ' (cuối ' + R.lmA.slice(5) + '/' + R.lmA.slice(2, 4) + ' → cuối ' + R.lmB.slice(5) + '/' + R.lmB.slice(2, 4) + ').']);
  if (R.hb.length) { const avg = sum(R.hb, x => Math.min(1, x.c / x.t)) / R.hb.length; out.push([avg >= .8 ? 'good' : avg >= .6 ? 'warn' : 'bad', 'Thói quen đạt trung bình ' + Math.round(avg * 100) + '% mục tiêu.']); }
  if (R.cig) out.push([R.cig.avg <= 0 ? 'good' : 'warn', 'Thuốc lá trung bình ' + fmtD(R.cig.avg, 1) + ' điếu/ngày (' + R.cig.n + ' ngày có ghi).']);
  return out;
}
const chg = (cur, prev) => prev == null || !prev ? '' : '<span class="small ' + (cur >= prev ? 'up' : 'down') + '">' + (cur >= prev ? '▲' : '▼') + Math.abs(Math.round((cur / prev - 1) * 100)) + '%</span>';

Views.report = {
  title: 'Báo cáo', parent: 'more',
  render() {
    const [a, b, label, kind] = periodRange(RpS.per, RpS.from, RpS.to), cr = compareRange(a, b, kind, RpS.cmp);
    const R = buildReport(a, b), C = cr ? Object.assign(buildReport(cr[0], cr[1]), { label: cr[2] }) : null, s = R.s;
    this.last = { R, C, label };
    const K = (l, v, pv, cls) => kpi(l, fmtS(v) + ' ' + (C ? chg(v, pv) : ''), cls, C ? 'kỳ so sánh: ' + fmtS(pv) : '');
    $('#view').innerHTML = '<div class="card noprint"><div class="chips">' + [['m0', 'Tháng này'], ['m1', 'Tháng trước'], ['q0', 'Quý này'], ['q1', 'Quý trước'], ['h6', '6 tháng'], ['y0', 'Năm nay'], ['y1', 'Năm trước'], ['c', 'Tùy chọn']].map(([k, l]) => '<span class="chip' + (RpS.per === k ? ' on' : '') + '" data-per="' + k + '">' + l + '</span>').join('') + '</div>' +
      (RpS.per === 'c' ? '<div class="two"><div><label class="l">Từ ngày</label><input class="f" type="date" id="rF" value="' + (RpS.from || a) + '"></div><div><label class="l">Đến ngày</label><input class="f" type="date" id="rT" value="' + (RpS.to || b) + '"></div></div>' : '') +
      '<div class="row" style="margin-top:8px;gap:8px"><select class="f" id="rC" style="max-width:60%"><option value="prev"' + (RpS.cmp === 'prev' ? ' selected' : '') + '>So với kỳ liền trước</option><option value="yoy"' + (RpS.cmp === 'yoy' ? ' selected' : '') + '>So với cùng kỳ năm trước</option><option value="none"' + (RpS.cmp === 'none' ? ' selected' : '') + '>Không so sánh</option></select><span class="sp"></span><button class="btn" id="rPdf">PDF / In</button><button class="btn" id="rXls">Excel</button></div></div>' +
      '<div id="rp"><div class="rp-head"><h2>Báo cáo đánh giá – ' + esc(label) + '</h2><div class="small mute">' + dFull(a) + ' – ' + dFull(b) + ' · ' + R.days + ' ngày' + (C ? ' · so với ' + C.label.toLowerCase() + ' (' + dFull(cr[0]) + ' – ' + dFull(cr[1]) + ')' : '') + ' · lập ' + dFull(todayStr()) + '</div></div>' +
      '<div class="kpis">' + K('Tổng thu', s.thu, C && C.s.thu, 'good') + K('Chi tiêu', s.chi, C && C.s.chi, 'bad') + K('Tích lũy', s.tl, C && C.s.tl, 'tl') + K('Thặng dư', s.surplus, C && C.s.surplus, s.surplus < 0 ? 'bad' : '') +
      kpi('Tỷ lệ tích lũy', s.thu ? Math.round(s.tl / s.thu * 100) + '%' : '–', s.thu && s.tl / s.thu >= .3 ? 'good' : 'warn') + kpi('Chi / ngân sách', R.budChi ? Math.round(s.chi / R.budChi * 100) + '%' : '–', s.chi > R.budChi ? 'bad' : 'good', 'ngân sách ' + fmtS(R.budChi)) + kpi('Chi bình quân/ngày', fmtS(s.chi / R.days)) + kpi('Tài sản ròng', R.nwB ? fmtS(R.nwB.net) : '–', '', R.nwA && R.nwB ? (R.nwB.net >= R.nwA.net ? '+' : '') + fmtS(R.nwB.net - R.nwA.net) + ' trong kỳ' : '') + '</div>' +
      '<div class="card"><h2>Nhận xét</h2>' + insights(R, C).map(([c, t]) => '<div class="ins ' + c + '">' + esc(t) + '</div>').join('') + '</div>' +
      (R.perMonth.length > 1 ? '<div class="card"><h2>Diễn biến theo tháng</h2>' + chartBars(R.perMonth.map(m => m.ym.slice(5) + '/' + m.ym.slice(2, 4)), [{ name: 'Thu', values: R.perMonth.map(m => m.thu), color: 'var(--good)' }, { name: 'Chi', values: R.perMonth.map(m => m.chi), color: 'var(--bad)' }, { name: 'Tích lũy', values: R.perMonth.map(m => m.tl), color: 'var(--tl)' }], { line: { name: 'Ngân sách chi', values: R.perMonth.map(m => m.bud) } }) + '</div>' : '') +
      '<div class="card"><h2>Chi so với ngân sách theo hạng mục</h2><table class="tbl"><tr><th>Hạng mục</th><th>Thực chi</th><th>Ngân sách</th><th>%</th>' + (C ? '<th>Kỳ so sánh</th>' : '') + '</tr>' + R.cats.map(x => '<tr><td>' + esc(x.c.name) + '</td><td>' + fmt(x.a) + '</td><td>' + (x.b ? fmt(x.b) : '–') + '</td><td class="' + (x.b && x.a > x.b ? 'bad' : '') + '">' + (x.b ? Math.round(x.a / x.b * 100) + '%' : '') + '</td>' + (C ? '<td>' + fmt(C.s.byCat.get(x.c.id) || 0) + '</td>' : '') + '</tr>').join('') + '<tr class="tot"><td>Tổng</td><td>' + fmt(s.chi) + '</td><td>' + fmt(R.budChi) + '</td><td>' + (R.budChi ? Math.round(s.chi / R.budChi * 100) + '%' : '') + '</td>' + (C ? '<td>' + fmt(C.s.chi) + '</td>' : '') + '</tr></table></div>' +
      (s.byGroup.size ? '<div class="card"><h2>Cơ cấu chi theo nhóm</h2>' + chartDonut([...s.byGroup].sort((x, y) => y[1] - x[1]).map(([l, v]) => ({ label: l, value: v }))) + '</div>' : '') +
      '<div class="card"><h2>10 khoản chi lớn nhất</h2><table class="tbl wrap">' + R.top.map(t => '<tr><td>' + dFull(t.tx_date) + '</td><td>' + esc(t.description || catOf(t).name) + '</td><td>' + esc(catOf(t).name) + '</td><td>' + fmt(t.amount) + '</td></tr>').join('') + '</table>' +
      (s.byAcc.size ? '<h2 style="margin-top:12px">Chi theo tài khoản</h2><table class="tbl">' + [...s.byAcc].sort((x, y) => y[1] - x[1]).map(([k, v]) => '<tr><td>' + esc(k) + '</td><td>' + fmt(v) + '</td></tr>').join('') + '</table>' : '') + '</div>' +
      (R.nwA || R.nwB ? '<div class="card"><h2>Tài sản – nợ</h2><table class="tbl"><tr><th></th><th>Cuối ' + R.lmA.slice(5) + '/' + R.lmA.slice(0, 4) + '</th><th>Cuối ' + R.lmB.slice(5) + '/' + R.lmB.slice(0, 4) + '</th></tr>' + [['Thanh khoản', x => x.g.liquid], ['Dài hạn', x => x.g.longterm], ['Phải thu', x => x.g.receivable], ['Tổng tài sản', x => x.assets], ['Tổng nợ', x => x.debt], ['Tài sản ròng', x => x.net]].map(([l, f]) => '<tr' + (l === 'Tài sản ròng' ? ' class="tot"' : '') + '><td>' + l + '</td><td>' + (R.nwA ? fmt(f(R.nwA)) : '–') + '</td><td>' + (R.nwB ? fmt(f(R.nwB)) : '–') + '</td></tr>').join('') + '</table></div>' : '') +
      (R.funds.length ? '<div class="card"><h2>Quỹ dự chi</h2><table class="tbl"><tr><th>Quỹ</th><th>Đã trích</th><th>Đã chi</th><th>Số dư</th></tr>' + R.funds.map(x => '<tr><td>' + esc(x.f.code + ' ' + x.f.name) + '</td><td>' + fmt(x.st.alloc) + '</td><td>' + fmt(x.st.spent) + '</td><td class="' + (x.st.balance < 0 ? 'bad' : '') + '">' + fmt(x.st.balance) + '</td></tr>').join('') + '</table></div>' : '') +
      (R.savings.length ? '<div class="card"><h2>Quỹ tích lũy</h2><table class="tbl"><tr><th>Quỹ</th><th>Trích trong kỳ</th><th>Đang có</th><th>Nợ còn</th></tr>' + R.savings.map(({ x, t, inP }) => '<tr><td>' + esc(x.code + ' ' + x.name) + '</td><td>' + fmt(inP) + '</td><td>' + (t.direct ? '–' : fmt(t.balance)) + '</td><td>' + (t.debt != null ? fmt(t.debt) : '') + '</td></tr>').join('') + '</table></div>' : '') +
      (R.hb.length || R.cig || R.weight ? '<div class="card"><h2>Thói quen & sức khỏe</h2>' + R.hb.map(x => { const p = Math.min(1, x.c / x.t); return '<div class="cat"><div class="row small"><span class="grow">' + esc(x.h.name) + '</span><span class="mute">' + x.c + '/' + x.t + '</span><b>' + Math.round(p * 100) + '%</b></div>' + bar(p, p >= .8 ? 'good' : p >= .6 ? 'near' : 'over') + '</div>'; }).join('') +
        (R.cig ? '<div class="small" style="margin-top:8px">Thuốc lá: TB ' + fmtD(R.cig.avg, 1) + ' điếu/ngày</div>' : '') + (R.weight ? '<div class="small">Cân nặng: ' + fmtD(R.weight.first, 1) + ' → ' + fmtD(R.weight.last, 1) + ' kg</div>' : '') + '</div>' : '') +
      '<div class="card"><h2>Sách, hành động, việc</h2><div class="small">Sách đọc xong: <b>' + R.books.length + '</b>' + (R.books.length ? ' (' + esc(R.books.map(x => x.title).join('; ')) + ')' : '') + ' · số trang: ' + fmt(R.pages) + '</div>' +
        '<div class="small">Hành động có hạn trong kỳ: ' + R.acts.length + ' – hoàn thành ' + R.acts.filter(x => x.status === 'done').length + ', quá hạn ' + R.acts.filter(x => x.status !== 'done' && x.due_date < todayStr()).length + '</div><div class="small">Việc đã xong: ' + R.todosDone + '</div></div>' +
      '<div class="card" id="rpLog"><h2>Thay đổi hệ thống trong kỳ</h2><div class="small mute">Đang tải…</div></div></div>';
    $$('[data-per]').forEach(c => c.onclick = () => { RpS.per = c.dataset.per; this.render(); });
    if ($('#rF')) { $('#rF').onchange = e => { RpS.from = e.target.value; this.render(); }; $('#rT').onchange = e => { RpS.to = e.target.value; this.render(); }; }
    $('#rC').onchange = e => { RpS.cmp = e.target.value; this.render(); };
    $('#rPdf').onclick = () => window.print();
    $('#rXls').onclick = () => this.excel();
    this.loadLog(a, b);
  },
  async loadLog(a, b) {
    const box = $('#rpLog'); if (!box) return;
    if (!navigator.onLine) { box.innerHTML = '<h2>Thay đổi hệ thống trong kỳ</h2><div class="small mute">Cần có mạng để xem nhật ký.</div>'; return; }
    try {
      const { data, error } = await Sync.client().from('change_log').select('*').gte('at', a + 'T00:00:00+07:00').lte('at', b + 'T23:59:59+07:00').order('at', { ascending: false }).limit(200);
      if (error) throw error;
      this.last.log = data;
      box.innerHTML = '<h2>Thay đổi hệ thống trong kỳ <span class="mute small">(' + data.length + ')</span></h2>' + (data.length ? data.slice(0, 40).map(r => '<div class="small">' + new Date(r.at).toLocaleString('vi-VN') + ' · ' + esc(TBL_L[r.tbl] || r.tbl) + ' · ' + esc(r.label || '') + ' – ' + esc(describeChanges(r)) + '</div>').join('') : '<div class="small mute">Không có thay đổi ngân sách, hạng mục, quỹ… trong kỳ.</div>');
    } catch (e) { box.innerHTML = '<h2>Thay đổi hệ thống trong kỳ</h2><div class="small mute">Chưa đọc được nhật ký (' + esc(e.message || e) + ').</div>'; }
  },
  async excel() {
    try { await loadScript('vendor/xlsx.full.min.js'); } catch (e) { return toast(e.message, 'bad'); }
    const { R, C, label } = this.last, s = R.s, wb = XLSX.utils.book_new();
    const add = (name, rows, w) => { const ws = XLSX.utils.aoa_to_sheet(rows); if (w) ws['!cols'] = w.map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, name); };
    add('Tóm tắt', [['Báo cáo đánh giá – ' + label], ['Từ', dFull(R.a), 'Đến', dFull(R.b)], [], ['Chỉ số', 'Kỳ này', C ? C.label : ''], ['Tổng thu', s.thu, C && C.s.thu], ['Chi tiêu', s.chi, C && C.s.chi], ['Tích lũy', s.tl, C && C.s.tl], ['Thặng dư', s.surplus, C && C.s.surplus], ['Tỷ lệ tích lũy', s.thu ? s.tl / s.thu : ''], ['Ngân sách chi', R.budChi], ['Chi thói quen cần giảm', s.habit], ['Tài sản ròng cuối kỳ', R.nwB ? R.nwB.net : ''], [], ['Nhận xét']].concat(insights(R, C).map(x => [x[1]])), [30, 18, 18, 18]);
    add('Theo tháng', [['Tháng', 'Thu', 'Chi', 'Tích lũy', 'Ngân sách chi']].concat(R.perMonth.map(m => [m.ym.slice(5) + '/' + m.ym.slice(0, 4), m.thu, m.chi, m.tl, m.bud])), [10, 15, 15, 15, 15]);
    add('Hạng mục', [['Hạng mục', 'Nhóm', 'Thực chi', 'Ngân sách', '% ngân sách', C ? C.label : '']].concat(R.cats.map(x => [x.c.name, x.c.nhom, x.a, Math.round(x.b), x.b ? x.a / x.b : '', C ? C.s.byCat.get(x.c.id) || 0 : ''])), [32, 18, 15, 15, 12, 15]);
    add('Nhóm & tài khoản', [['Nhóm', 'Chi']].concat([...s.byGroup]).concat([[], ['Tài khoản', 'Chi']]).concat([...s.byAcc]), [30, 15]);
    add('Giao dịch', [['Ngày', 'Hạng mục', 'Loại', 'Mô tả', 'Số tiền', 'Tài khoản', 'Mã liên kết', 'Ghi chú']].concat(txIn(R.a, R.b).sort((x, y) => x.tx_date.localeCompare(y.tx_date)).map(t => [t.tx_date, catOf(t).name, catOf(t).loai, t.description, +t.amount, (byId('accounts', t.account_id) || {}).name, t.link_code, t.note])), [11, 28, 10, 36, 14, 14, 12, 24]);
    add('Thói quen', [['Thói quen', 'Đạt', 'Mục tiêu', '%']].concat(R.hb.map(x => [x.h.name, x.c, x.t, x.c / x.t])), [36, 8, 10, 8]);
    add('Quỹ tích lũy', [['Mã', 'Quỹ', 'Trích trong kỳ', 'Đang có', 'Nợ còn']].concat(R.savings.map(({ x, t, inP }) => [x.code, x.name, inP, t.direct ? '' : t.balance, t.debt != null ? t.debt : ''])), [8, 32, 15, 15, 15]);
    add('Quỹ dự chi', [['Quỹ', 'Tên', 'Đã trích', 'Đã chi', 'Số dư']].concat(R.funds.map(x => [x.f.code, x.f.name, x.st.alloc, x.st.spent, x.st.balance])), [8, 32, 15, 15, 15]);
    XLSX.writeFile(wb, 'Bao_cao_' + R.a + '_' + R.b + '.xlsx');
  }
};
const TBL_L = { savings: 'Quỹ tích lũy', accounts: 'Tài khoản', categories: 'Hạng mục', budgets: 'Ngân sách', habits: 'Thói quen', funds: 'Quỹ', fund_events: 'Lịch chi quỹ', assets: 'Khoản mục tài sản', loans: 'Cho vay / tạm ứng', price_codes: 'Mã giá', insurance: 'Bảo hiểm', goals: 'KPI', phases: 'Giai đoạn', settings: 'Cài đặt' };
const FIELD_L = { amount: 'số tiền', valid_from: 'từ tháng', name: 'tên', loai: 'loại', nhom: 'nhóm', fund_code: 'mã quỹ', habit_cost: 'thói quen cần giảm', deleted: 'xóa', target: 'mục tiêu', valid_to: 'ngừng từ', annual_override: 'ngân sách năm', opening_balance: 'số dư đầu', principal: 'gốc', due_date: 'hạn', active: 'áp dụng', targets: 'chỉ tiêu', actuals: 'thực tế', value: 'giá trị', note: 'ghi chú', code: 'mã' };
function describeChanges(r) {
  if (r.op === 'insert') return 'thêm mới';
  if (r.op === 'delete') return 'xóa';
  const v = x => x == null ? '(trống)' : typeof x === 'number' ? fmt(x) : typeof x === 'object' ? JSON.stringify(x).slice(0, 40) : String(x).slice(0, 40);
  return Object.entries(r.changes || {}).map(([k, [o, n]]) => (FIELD_L[k] || k) + ': ' + v(o) + ' → ' + v(n)).join('; ');
}
