/* =====================================================================
   TỔNG QUAN: lối tắt → chi tiêu tháng → việc hôm nay → biểu đồ → cảnh báo
   ===================================================================== */
const HomeS = { month: ymNow() };
Views.home = {
  title: 'Tổng quan', fab: () => Views.tx.form(null), fabLabel: 'Thêm giao dịch', keepScroll: true,
  render() {
    const ym = HomeS.month, txs = monthTx(ym), s = summarize(txs), bt = budgetTotals(ym);
    const isNow = ym === ymNow(), days = dimYm(ym), el = isNow ? new Date().getDate() : (ym < ymNow() ? days : 0);
    const bud = bt.Chi, p = bud ? s.chi / bud : 0, tp = el / days;
    // so cùng kỳ tháng trước: tháng hiện tại chỉ so tới cùng ngày
    const pym = addMonth(ym, -1), cut = ym === ymNow() ? Math.min(new Date().getDate(), dimYm(pym)) : dimYm(pym);
    const prev = summarize(txIn(pym + '-01', pym + '-' + pad(cut)));
    const hb = habitMonthStats(ym);
    // chi theo hạng mục
    const rows = D.categories.filter(c => c.loai === 'Chi').map(c => ({ c, a: s.byCat.get(c.id) || 0, b: budgetOf(c.id, ym) })).filter(x => x.a || x.b).sort((x, y) => (y.a - x.a) || (y.b - x.b));
    // nhịp chi lũy kế
    const cum = [], bl = [], avg3 = [];
    const prevM = [1, 2, 3].map(k => monthTx(addMonth(ym, -k)).filter(t => loaiOf(t) === 'Chi'));
    let run = 0; const byDay = groupBy(s.chiTx, t => +t.tx_date.slice(8));
    for (let d = 1; d <= days; d++) {
      run += sum(byDay.get(d) || [], t => t.amount); cum.push(isNow && d > el ? null : run); bl.push(bud * d / days);
      avg3.push(sum(prevM, arr => sum(arr.filter(t => +t.tx_date.slice(8) <= d), t => t.amount)) / 3);
    }
    // 12 tháng
    const m12 = [...Array(12)].map((_, i) => addMonth(ym, i - 11)), s12 = m12.map(m => summarize(monthTx(m)));
    $('#view').innerHTML =
      '<div class="quick">' + [['tx', 'Ghi giao dịch', 'tx', 'new'], ['todo', 'Việc hôm nay', 'todo'], ['habits', 'Thói quen', 'habit'], ['report', 'Báo cáo', 'report'], ['finance', 'Tài chính', 'money']].map(([v, l, i, n]) => '<button class="qbtn" ' + (n ? 'id="qNew"' : 'data-go="' + v + '"') + '>' + ic(i) + '<span>' + l + '</span></button>').join('') + '</div>' +
      monthNav(ym) +
      '<div class="card"><div class="row"><b>Chi tiêu tháng</b><span class="sp"></span><span class="mute small">' + txs.length + ' giao dịch</span></div>' +
      '<div class="big-num">' + fmt(s.chi) + ' <span class="mute small">/ ' + fmt(bud) + ' đ</span></div>' +
      '<div class="bar"><i class="' + (p > 1 ? 'over' : isNow && p > tp + .05 ? 'near' : '') + '" style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i>' + (isNow ? '<em style="left:' + (tp * 100).toFixed(1) + '%" title="Hôm nay"></em>' : '') + '</div>' +
      '<div class="row small"><span class="mute">' + (bud ? Math.round(p * 100) + '% ngân sách' : 'Chưa có ngân sách cho tháng này') + '</span><span class="sp"></span>' +
      (bud ? (s.chi <= bud ? '<span>Còn ' + fmt(bud - s.chi) + ' đ' + (isNow ? ' · ' + fmtS((bud - s.chi) / (days - el + 1)) + '/ngày' : '') + '</span>' : '<span class="bad">Vượt ' + fmt(s.chi - bud) + ' đ</span>') : '') + '</div></div>' +
      '<div class="kpis">' + kpi('Thu', fmtS(s.thu), 'good') + kpi('Tích lũy', fmtS(s.tl), 'tl') +
      kpi('Thặng dư', fmtS(s.surplus), s.surplus < 0 ? 'bad' : '') + kpi('Tỷ lệ tích lũy (≥ 30%)', s.thu ? Math.round(s.tl / s.thu * 100) + '%' : '–', s.thu && s.tl / s.thu >= .3 ? 'good' : 'warn') +
      kpi(ym === ymNow() ? 'Chi so cùng kỳ tháng trước' : 'Chi so với tháng trước', prev.chi ? (s.chi >= prev.chi ? '+' : '') + Math.round((s.chi / prev.chi - 1) * 100) + '%' : '–', s.chi > prev.chi ? 'warn' : 'good') +
      kpi('Chi "thói quen cần giảm"', fmtS(s.habit), s.habit ? 'warn' : '', s.habit ? '≈ ' + fmtS(s.habit * 12) + '/năm' : '') + '</div>' +
      '<div id="homeTodo"></div>' +
      (hb.n ? '<div class="card link" data-go="habits"><div class="row"><b>Thói quen tháng này</b><span class="sp"></span><b>' + Math.round(hb.avg * 100) + '%</b></div>' + bar(hb.avg, hb.avg >= .8 ? 'good' : hb.avg >= .6 ? 'near' : '') + '<div class="small mute">' + hb.n + ' thói quen · trung bình đạt so với mục tiêu</div></div>' : '') +
      '<div class="card"><h2>Nhịp chi tiêu lũy kế</h2>' + chartLine([...Array(days)].map((_, i) => String(i + 1)), [{ name: 'Thực chi', values: cum }, { name: 'Ngân sách', values: bl, dash: true, color: 'var(--c3)' }, { name: 'TB 3 tháng trước', values: avg3, dash: true, color: 'var(--mute)' }], { marker: isNow ? el - 1 : null }) + '</div>' +
      '<div class="card"><h2>Chi theo hạng mục</h2>' + (rows.length ? rows.slice(0, 14).map(x => { const q = x.b ? x.a / x.b : 0;
        return '<div class="cat"><div class="row"><span class="grow">' + esc(x.c.name) + (x.c.fund_code ? ' <span class="pill">quỹ ' + esc(x.c.fund_code) + '</span>' : '') + (x.c.habit_cost ? ' <span class="warn small">· cần giảm</span>' : '') + '</span><b>' + fmtS(x.a) + '</b><span class="mute small">/ ' + (x.b ? fmtS(x.b) : '–') + '</span></div>' + (x.b ? bar(q) : '') + '</div>'; }).join('') + (rows.length > 14 ? '<div class="small mute" style="margin-top:6px">… và ' + (rows.length - 14) + ' hạng mục khác</div>' : '') : empty('Chưa có khoản chi.')) + '</div>' +
      (s.byGroup.size ? '<div class="card"><h2>Cơ cấu chi theo nhóm</h2>' + chartDonut([...s.byGroup].sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ label: l, value: v }))) + '</div>' : '') +
      '<div class="card"><h2>Thu – Chi – Tích lũy 12 tháng</h2>' + chartBars(m12.map(m => m.slice(5) + '/' + m.slice(2, 4)), [{ name: 'Thu', values: s12.map(x => x.thu), color: 'var(--good)' }, { name: 'Chi', values: s12.map(x => x.chi), color: 'var(--bad)' }, { name: 'Tích lũy', values: s12.map(x => x.tl), color: 'var(--tl)' }]) + '</div>' +
      '<div id="alerts"></div>';
    bindMonth(k => { HomeS.month = addMonth(HomeS.month, k); this.render(); });
    $('#qNew').onclick = () => Views.tx.form(null);
    Views.todo.homeBlock($('#homeTodo'));
    this.alerts(ym, s, bud, rows);
  },
  alerts(ym, s, bud, rows) {
    const red = [], yel = [], today = todayStr();
    // hạng mục có quỹ dự chi còn đủ tiền: khoản lớn đã được san đều → không tính là vượt ngân sách tháng
    const covered = rows.filter(x => x.b && x.a > x.b && fundCovered(x.c, ym)), coveredOver = sum(covered, x => x.a - x.b);
    rows = rows.filter(x => !covered.includes(x));
    if (bud && s.chi - coveredOver > bud) red.push(['Vượt ngân sách chi tháng ' + fmt(s.chi - coveredOver - bud) + ' đ' + (coveredOver ? ' (không tính ' + fmtS(coveredOver) + ' chi từ quỹ dự chi)' : ''), 'finance']);
    rows.filter(x => x.b && x.a > x.b * 1.3).forEach(x => red.push(['"' + x.c.name + '" vượt ' + Math.round((x.a / x.b - 1) * 100) + '% ngân sách', 'tx']));
    rows.filter(x => x.b && x.a > x.b * 1.1 && x.a <= x.b * 1.3).forEach(x => yel.push(['"' + x.c.name + '" vượt ' + Math.round((x.a / x.b - 1) * 100) + '% ngân sách', 'tx']));
    rows.filter(x => !x.b && x.a).slice(0, 3).forEach(x => yel.push(['Chi ngoài ngân sách: ' + x.c.name + ' ' + fmt(x.a) + ' đ', 'tx']));
    if (ym === ymNow()) { const el = new Date().getDate(), days = dimYm(ym); if (bud && s.chi / bud > el / days + .1 && s.chi <= bud) yel.push(['Chi nhanh hơn kế hoạch: đã dùng ' + Math.round(s.chi / bud * 100) + '% ngân sách sau ' + el + '/' + days + ' ngày', 'home']); }
    if (s.thu && s.tl / s.thu < .3 && ym < ymNow()) yel.push(['Tỷ lệ tích lũy ' + Math.round(s.tl / s.thu * 100) + '% (mục tiêu ≥ 30%)', 'report']);
    // việc, mốc
    const od = D.items.filter(it => it.kind !== 'milestone' && itemOpen(it)).map(it => ({ it, d: currentOcc(it, today) })).filter(x => x.d && x.d < today);
    if (od.length) red.push([od.length + ' việc quá hạn: ' + od.slice(0, 2).map(x => x.it.title).join(', ') + (od.length > 2 ? '…' : ''), 'todo']);
    D.items.filter(it => it.kind === 'milestone').forEach(it => { const d = currentOcc(it, today); if (!d || occState(it, d)) return; const k = Core.diffDays(today, d); if (k === 0) red.push(['Hôm nay: ' + it.title, 'todo']); else if (k > 0 && k <= 3) yel.push([it.title + ' – còn ' + k + ' ngày', 'todo']); });
    // công nợ, quỹ, giá
    D.loans.filter(l => l.kind === 'loan' && l.status !== 'closed').forEach(l => { const st = loanStatus(l); if (st.overdue) red.push(['Khoản cho vay ' + l.code + ' (' + (l.counterparty || '') + ') quá hạn ' + st.daysOver + ' ngày, còn ' + fmt(st.remaining) + ' đ', 'finance']); });
    D.loans.filter(l => l.kind === 'advance' && l.status !== 'closed').forEach(l => { const st = loanStatus(l); if (st.overdue) red.push(['Tạm ứng ' + l.code + ' quá hạn nộp quyết toán', 'finance']); });
    if (ym === ymNow() && fundsCfg().asset_id) { const need = fundMonthlyTransfer(ym), done = fundTransferred(ym); if (need - done > 1000) yel.push(['Chưa chuyển đủ tiền quỹ dự chi tháng này: còn ' + fmt(need - done) + ' đ', 'finance']); }
    if (D.savings.length) reconcile().rows.forEach(r => { if (r.diff != null && r.diff < -1000) yel.push(['Tài khoản ' + r.asset.name + ' thiếu ' + fmt(-r.diff) + ' đ so với các quỹ đang gửi (cuối ' + r.ym.slice(5) + '/' + r.ym.slice(0, 4) + ')', 'finance']); });
    D.funds.filter(f => f.active).forEach(f => { const st = fundStatus(f); if (st.balance < 0) yel.push(['Quỹ ' + f.code + ' ' + f.name + ' âm ' + fmt(-st.balance) + ' đ', 'finance']); if (st.next && Core.diffDays(today, st.next.next) <= 30 && st.next.e.amount > st.balance) yel.push(['Quỹ ' + f.code + ': khoản "' + st.next.e.title + '" (' + dShort(st.next.next) + ') cần ' + fmtS(st.next.e.amount) + ', quỹ còn ' + fmtS(st.balance), 'finance']); });
    if (D.holdings.some(h => !h.sold)) { const old = D.price_codes.filter(c => D.holdings.some(h => !h.sold && h.code === c.code)).filter(c => { const p = IDX.priceLatest.get(c.code); return !p || Core.diffDays(p.day, today) > 7; }); if (old.length) yel.push(['Giá ' + old.map(c => c.code).join(', ') + ' chưa cập nhật quá 7 ngày', 'finance']); }
    const lm = addMonth(ymNow(), -1); if (D.assets.length && !hasBalances(lm) && new Date().getDate() >= 3) yel.push(['Chưa nhập số dư tài sản – nợ cuối ' + ymLabel(lm).toLowerCase(), 'finance']);
    const box = (cls, t, arr) => arr.length ? '<div class="card alert ' + cls + '"><h2>' + ic('warn') + ' ' + t + ' <span class="mute small">(' + arr.length + ')</span></h2>' + arr.map(([m, v]) => '<div class="al" data-go="' + v + '">' + esc(m) + '</div>').join('') + '</div>' : '';
    $('#alerts').innerHTML = box('red', 'Cần xử lý ngay', red) + box('yel', 'Cần chú ý', yel) + (!red.length && !yel.length ? '<div class="card"><span class="good">✔ Không có cảnh báo nào.</span></div>' : '');
  }
};
