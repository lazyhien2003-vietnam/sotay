/* =====================================================================
   DỮ LIỆU TRONG BỘ NHỚ + CÁC PHÉP TÍNH (ngân sách theo kỳ, quỹ, công nợ,
   vàng – ngoại tệ, tài sản ròng, thói quen, KPI)
   ===================================================================== */
const D = {};
const IDX = {};
const SORTERS = {
  categories: (a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, 'vi'),
  accounts: (a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, 'vi'),
  habits: (a, b) => a.sort - b.sort, assets: (a, b) => a.sort - b.sort, funds: (a, b) => (a.sort - b.sort) || a.code.localeCompare(b.code, 'vi', { numeric: true }),
  goals: (a, b) => a.sort - b.sort, phases: (a, b) => a.sort - b.sort, price_codes: (a, b) => a.sort - b.sort, books: (a, b) => (b.started || '').localeCompare(a.started || '')
};
function indexTable(t) {
  const rows = D[t] || [];
  if (SORTERS[t]) rows.sort(SORTERS[t]);
  IDX[t] = new Map(rows.map(r => [r.id, r]));
  if (t === 'prices') {                       // giá mới nhất theo mã
    const m = new Map(); rows.forEach(p => { const c = m.get(p.code); if (!c || p.day > c.day) m.set(p.code, p); }); IDX.priceLatest = m;
    IDX.pricesByCode = groupBy(rows.slice().sort((a, b) => a.day.localeCompare(b.day)), p => p.code);
  }
  if (t === 'settings') { IDX.set = new Map(rows.map(r => [r.id, r.value])); }
}
async function loadData() {
  for (const t of TABLES) { D[t] = (await DB.all(t)).filter(r => !r.deleted); indexTable(t); }
}
const byId = (t, id) => IDX[t] && IDX[t].get(id);
const setting = (k, def) => { const v = IDX.set && IDX.set.get(k); return v == null ? def : v; };
/** Lưu một dòng: ghi máy + hàng đợi, cập nhật bộ nhớ ngay */
async function save(t, row) {
  const r = Object.assign({}, row); delete r._dirty;
  const saved = await DB.save(t, r);
  const arr = D[t] || (D[t] = []); const i = arr.findIndex(x => x.id === r.id);
  if (saved.deleted) { if (i >= 0) arr.splice(i, 1); } else if (i >= 0) arr[i] = saved; else arr.push(saved);
  indexTable(t);
  return saved;
}
const remove = (t, row) => save(t, Object.assign({}, row, { deleted: true }));
const saveSetting = (k, v) => save('settings', { id: k, value: v });

/* ---------------- Giao dịch & ngân sách ---------------- */
const catOf = t => byId('categories', t.category_id) || {};
const loaiOf = t => catOf(t).loai || '';
function budgetOf(catId, ym) {
  let best = null; const m0 = ym + '-01';
  for (const b of D.budgets) if (b.category_id === catId && b.valid_from <= m0 && (!best || b.valid_from > best.valid_from)) best = b;
  return best ? +best.amount : 0;
}
const budgetHistory = catId => D.budgets.filter(b => b.category_id === catId).sort((a, b) => b.valid_from.localeCompare(a.valid_from));
const txIn = (a, b) => D.transactions.filter(t => t.tx_date >= a && t.tx_date <= b);
const monthTx = ym => txIn(ym + '-01', ym + '-31');
function summarize(txs) {
  const r = { thu: 0, chi: 0, tl: 0, other: 0, habit: 0, n: txs.length, byCat: new Map(), byGroup: new Map(), byAcc: new Map(), chiTx: [] };
  for (const t of txs) {
    const c = catOf(t), a = +t.amount || 0;
    if (c.loai === 'Thu') r.thu += a;
    else if (c.loai === 'Chi') {
      r.chi += a; r.chiTx.push(t); if (c.habit_cost) r.habit += a;
      r.byGroup.set(c.nhom || 'Khác', (r.byGroup.get(c.nhom || 'Khác') || 0) + a);
      const an = (byId('accounts', t.account_id) || {}).name || '(không ghi)'; r.byAcc.set(an, (r.byAcc.get(an) || 0) + a);
    } else if (c.loai === 'Tích lũy') r.tl += a; else r.other += a;
    r.byCat.set(t.category_id, (r.byCat.get(t.category_id) || 0) + a);
  }
  r.surplus = r.thu - r.chi - r.tl;
  return r;
}
function budgetTotals(ym) {
  const r = { Thu: 0, Chi: 0, 'Tích lũy': 0 };
  D.categories.forEach(c => { if (r[c.loai] != null) r[c.loai] += budgetOf(c.id, ym); });
  return r;
}
/** Ngân sách cho khoảng ngày bất kỳ: tháng có một phần trong khoảng → chia theo số ngày */
function budgetRange(catId, a, b) {
  let tot = 0, ym = a.slice(0, 7); const last = b.slice(0, 7);
  while (ym <= last) {
    const n = dimYm(ym), s = ym === a.slice(0, 7) ? +a.slice(8) : 1, e = ym === last ? +b.slice(8) : n;
    tot += budgetOf(catId, ym) * (e - s + 1) / n; ym = addMonth(ym, 1);
  }
  return tot;
}

/* ---------------- Quỹ dự chi ---------------- */
function fundAllocMonth(f, ym) {
  if (f.annual_override != null) return +f.annual_override / 12;
  return sum(D.categories.filter(c => c.fund_code === f.code), c => budgetOf(c.id, ym));
}
function fundStatus(f, asOfYm) {
  asOfYm = asOfYm || ymNow();
  const cats = new Set(D.categories.filter(c => c.fund_code === f.code).map(c => c.id));
  const from = (f.opening_month || '2000-01-01').slice(0, 7);
  let alloc = 0; for (let ym = from; ym <= asOfYm; ym = addMonth(ym, 1)) alloc += fundAllocMonth(f, ym);
  const spent = sum(D.transactions.filter(t => cats.has(t.category_id) && t.tx_date >= from + '-01' && t.tx_date <= asOfYm + '-31'), t => t.amount);
  const today = todayStr();
  const evs = D.fund_events.filter(e => e.fund_code === f.code).map(e => ({ e, next: fundEventNext(e, today) })).filter(x => x.next).sort((a, b) => a.next.localeCompare(b.next));
  return { monthly: fundAllocMonth(f, asOfYm), annual: fundAllocMonth(f, asOfYm) * 12, alloc: +f.opening_balance + alloc, spent, balance: +f.opening_balance + alloc - spent, nCats: cats.size, next: evs[0] || null, events: evs };
}
function fundEventNext(e, from) {
  if (e.repeat === 'once') { if (!e.year || !e.month) return null; const d = e.year + '-' + pad(e.month) + '-' + pad(Math.min(e.day || 1, Core.dim(e.year, e.month))); return d >= from ? d : null; }
  const it = { repeat: e.repeat === 'monthly' ? 'monthly' : 'yearly', start_date: '2000-' + pad(e.month || 1) + '-' + pad(e.day || 1) };
  return Core.nextOcc(it, from, 400);
}

/* ---------------- Cho vay & tạm ứng ---------------- */
function loanStatus(l, asOf) {
  asOf = asOf || todayStr();
  const txs = D.transactions.filter(t => t.link_code && t.link_code.trim().toUpperCase() === String(l.code).trim().toUpperCase() && t.tx_date <= asOf);
  if (l.kind === 'advance') {
    // giao dịch loại "Công tác" cùng mã chuyến, phân theo tên hạng mục:
    //   Nhận tạm ứng… · Công ty thanh toán/hoàn ứng… · Hoàn trả tạm ứng… · còn lại = chi thực tế
    // Số tiền nhập tay trên chuyến chỉ dùng khi chưa có giao dịch tương ứng (tránh cộng 2 lần)
    const ct = txs.filter(t => loaiOf(t) === 'Công tác'), nm = t => fold(catOf(t).name || '');
    const isAdv = t => /nhan tam ung/.test(nm(t)), isPaid = t => /cong ty (thanh toan|hoan)/.test(nm(t)), isRef = t => /hoan tra/.test(nm(t));
    const txAdv = sum(ct.filter(isAdv), t => t.amount), txPaid = sum(ct.filter(isPaid), t => t.amount), txRef = sum(ct.filter(isRef), t => t.amount);
    const actual = sum(ct.filter(t => !isAdv(t) && !isPaid(t) && !isRef(t)), t => t.amount);
    const principal = txAdv || +l.principal || 0, company_paid = txPaid || +l.company_paid || 0, refunded = txRef || +l.refunded || 0;
    const diff = actual + (+l.adjust || 0) - principal - company_paid + refunded;
    const overdue = !l.submitted && l.due_date && l.due_date < todayStr();
    return { actual, principal, company_paid, refunded, diff, overdue, settled: Math.abs(diff) < 1000 && !!l.submitted, txs };
  }
  const collected = sum(txs.filter(t => loaiOf(t) === 'Thu hồi'), t => t.amount);
  const remaining = Math.max(0, (+l.principal || 0) - collected);
  const days = l.start_date ? Math.max(0, Core.diffDays(l.start_date, l.due_date && l.due_date < asOf ? l.due_date : asOf)) : 0;
  const interest = (+l.principal || 0) * (+l.rate || 0) / 100 * days / 365;
  const overdue = remaining > 0 && l.due_date && l.due_date < todayStr();
  return { collected, remaining, interest, overdue, daysOver: overdue ? Core.diffDays(l.due_date, todayStr()) : 0, txs };
}

/* ---------------- Vàng & ngoại tệ ---------------- */
const pcode = code => D.price_codes.find(p => p.code === code);
function priceAt(code, day) {
  const arr = IDX.pricesByCode && IDX.pricesByCode.get(code); if (!arr) return null;
  let best = null; for (const p of arr) { if (!day || p.day <= day) best = p; else break; } return best;
}
function unitValue(code, day) { const p = priceAt(code, day), c = pcode(code); if (!p) return null; return (+p.buy || +p.sell || 0) * (c ? +c.factor || 1 : 1); }
function holdingsValue(day) {
  const r = { gold: 0, fx: 0, cost: 0, byCode: new Map(), missing: [] };
  D.holdings.filter(h => !h.sold && (!day || !h.acquired || h.acquired <= day)).forEach(h => {
    const c = pcode(h.code), uv = unitValue(h.code, day), v = (uv || 0) * (+h.qty || 0);
    if (uv == null) r.missing.push(h.code);
    if (c && c.grp === 'Vàng') r.gold += v; else r.fx += v;
    r.cost += (+h.qty || 0) * (+h.unit_cost || 0);
    const o = r.byCode.get(h.code) || { qty: 0, value: 0, cost: 0 }; o.qty += +h.qty || 0; o.value += v; o.cost += (+h.qty || 0) * (+h.unit_cost || 0); r.byCode.set(h.code, o);
  });
  return r;
}

/* ---------------- Tài sản – nợ theo tháng ---------------- */
const balanceOf = (assetId, ym) => { const b = byId('balances', assetId + ':' + ym); return b ? +b.amount : null; };
function netWorth(ym) {
  const end = ym + '-' + pad(dimYm(ym));
  const g = { liquid: 0, longterm: 0, receivable: 0, debt: 0 }, rows = [];
  let hv = null, missing = 0;
  for (const a of D.assets) {
    let v;
    if (a.auto === 'gold' || a.auto === 'fx') { hv = hv || holdingsValue(end); v = a.auto === 'gold' ? hv.gold : hv.fx; }
    else if (a.auto === 'loans') v = sum(D.loans.filter(l => l.kind === 'loan' && (!l.start_date || l.start_date <= end)), l => loanStatus(l, end).remaining);
    else if (a.auto === 'advances') { const d = sum(D.loans.filter(l => l.kind === 'advance'), l => loanStatus(l, end).diff); v = a.grp === 'debt' ? Math.max(0, -d) : Math.max(0, d); }
    else { v = balanceOf(a.id, ym); if (v == null) { missing++; v = 0; } }
    rows.push({ a, v }); g[a.grp] += v;
  }
  const assets = g.liquid + g.longterm + g.receivable;
  return { g, rows, assets, debt: g.debt, net: assets - g.debt, missing };
}
const hasBalances = ym => D.balances.some(b => b.month.slice(0, 7) === ym);

/* ---------------- Thói quen ---------------- */
const logKey = (hid, day) => hid + ':' + day;
const habitsOfMonth = ym => { const a = ym + '-01', b = ym + '-' + pad(dimYm(ym)); return D.habits.filter(h => (h.valid_from || '0000') <= b && (!h.valid_to || h.valid_to >= a)); };
const habitDone = (hid, day) => { const l = byId('habit_logs', logKey(hid, day)); return !!(l && l.done); };
function habitCount(h, a, b) { let n = 0; for (let d = a; d <= b; d = addDays(d, 1)) if (habitDone(h.id, d)) n++; return n; }
const habitTarget = (h, ym) => h.target || dimYm(ym);
function habitMonthStats(ym) {
  const hs = habitsOfMonth(ym); if (!hs.length) return { n: 0, avg: 0, list: [] };
  const list = hs.map(h => { const c = habitCount(h, ym + '-01', ym + '-' + pad(dimYm(ym))), t = habitTarget(h, ym); return { h, c, t, p: Math.min(1, c / t) }; });
  return { n: hs.length, avg: sum(list, x => x.p) / hs.length, list };
}
const metric = (m, day) => { const r = byId('daily_metrics', m + ':' + day); return r ? r.value : null; };
function metricAvg(m, a, b) { const v = D.daily_metrics.filter(r => r.metric === m && r.day >= a && r.day <= b && r.value != null).map(r => +r.value); return v.length ? { avg: sum(v) / v.length, n: v.length, first: v[0], last: v[v.length - 1] } : null; }

/* ---------------- Việc / mốc: lần hiện tại, trạng thái ---------------- */
const occKey = (id, d) => id + ':' + d;
const occState = (it, d) => { const o = byId('item_occurrences', occKey(it.id, d)); return o ? o.status : null; };
/** Lần đang cần làm của việc: lần gần nhất ≤ hôm nay chưa xong, nếu không thì lần kế tiếp */
function currentOcc(it, today) {
  today = today || todayStr();
  if (it.repeat === 'none') return it.kind === 'milestone' ? (it.start_date || it.due_date) : it.due_date;
  // mốc (sinh nhật, giỗ, phí…): lần đã qua không treo "quá hạn" – chỉ giữ hôm qua nếu chưa đánh dấu
  const p = Core.prevOcc(it, today);
  if (p && !occState(it, p) && (it.kind !== 'milestone' || p >= addDays(today, -1))) return p;
  let d = Core.nextOcc(it, addDays(today, 1), 800);
  let g = 0; while (d && occState(it, d) && g++ < 400) d = Core.nextOcc(it, addDays(d, 1), 800);
  return d;
}
const itemOpen = it => it.status !== 'done' && it.status !== 'cancelled';

/* ---------------- KPI tự tính ---------------- */
const AUTO_KPI = {
  income: ['Tổng thu nhập năm (triệu)', y => summarize(txIn(y + '-01-01', y + '-12-31')).thu / 1e6],
  saving_rate: ['Tỷ lệ tích lũy / thu nhập', y => { const s = summarize(txIn(y + '-01-01', y + '-12-31')); return s.thu ? s.tl / s.thu : null; }],
  networth: ['Tài sản ròng cuối năm (triệu)', y => { const ym = lastBalMonth(y); return ym ? netWorth(ym).net / 1e6 : null; }],
  debt: ['Tổng dư nợ cuối năm (triệu)', y => { const ym = lastBalMonth(y); return ym ? netWorth(ym).debt / 1e6 : null; }],
  liquid: ['Tài sản thanh khoản cuối năm (triệu)', y => { const ym = lastBalMonth(y); return ym ? netWorth(ym).g.liquid / 1e6 : null; }],
  books: ['Sách đọc xong', y => D.books.filter(b => b.finished && b.finished.startsWith(String(y))).length],
  cigarettes: ['Điếu thuốc/ngày (TB năm)', y => { const m = metricAvg('cigarettes', y + '-01-01', y + '-12-31'); return m ? m.avg : null; }],
  fund_months: ['Quỹ dự phòng (tháng chi)', y => null]
};
function lastBalMonth(y) { const ms = [...new Set(D.balances.filter(b => b.month.startsWith(String(y))).map(b => b.month.slice(0, 7)))].sort(); return ms[ms.length - 1] || null; }
function kpiActual(g, y) {
  const man = g.actuals && g.actuals[y]; if (man != null && man !== '') return { v: +man, auto: false };
  if (g.auto && AUTO_KPI[g.auto]) { const v = AUTO_KPI[g.auto][1](y); return v == null ? null : { v, auto: true }; }
  return null;
}
