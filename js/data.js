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

/* ---------------- Giao dịch cần kiểm tra ----------------
   Như cột "Kiểm tra" của sổ GIAO_DICH: ✘ hạng mục không còn / thiếu ngày / số tiền ≤ 0,
   ⚠ thiếu mã liên kết cho Cho vay, Thu hồi, Công tác, Vàng – ngoại tệ, Chi xây nhà quê; thêm ⚠ nghi trùng */
const CHECK_CODE_LOAI = ['Cho vay', 'Thu hồi', 'Công tác', 'Vàng – ngoại tệ'];
function txDupMap() { const m = new Map(); D.transactions.forEach(t => { const k = t.tx_date + '|' + t.category_id + '|' + Math.round(+t.amount); m.set(k, (m.get(k) || 0) + 1); }); return m; }
function txCheck(t, dup) {
  const c = byId('categories', t.category_id);
  if (!c || c.deleted) return ['bad', 'Hạng mục không còn trong danh mục'];
  if (!t.tx_date) return ['bad', 'Thiếu ngày'];
  if (!(+t.amount > 0)) return ['bad', 'Số tiền phải > 0'];
  if (!String(t.link_code || '').trim() && (CHECK_CODE_LOAI.includes(c.loai) || /xây nhà quê/i.test(c.name))) return ['warn', 'Cần Mã liên kết'];
  if (dup && dup.get(t.tx_date + '|' + t.category_id + '|' + Math.round(+t.amount)) > 1 && !(setting('tx_ok') || []).includes(t.id)) return ['warn', 'Có thể trùng (cùng ngày, hạng mục, số tiền)'];
  return null;
}

/* ---------------- Quỹ dự chi: tài khoản giữ tiền + chuyển hằng tháng ---------------- */
const FUND_LINK = 'QDC';   // mã liên kết của giao dịch "chuyển tiền vào quỹ dự chi"
function fundsCfg() { return setting('funds_cfg') || {}; }
/** Số phải chuyển vào tài khoản quỹ mỗi tháng = tổng mức trích của các quỹ đang áp dụng */
function fundMonthlyTransfer(ym) { return sum(D.funds.filter(f => f.active), f => fundAllocMonth(f, ym || ymNow())); }
function fundTransferred(ym) { ym = ym || ymNow(); return sum(D.transactions.filter(t => t.tx_date.startsWith(ym) && String(t.link_code || '').trim().toUpperCase() === FUND_LINK), t => +t.amount); }
/** Hạng mục có gắn quỹ dự chi và quỹ còn đủ tiền → không coi là vượt ngân sách tháng */
function fundCovered(c, ym) { if (!c || !c.fund_code) return false; const f = D.funds.find(x => x.code === c.fund_code && x.active); return !!f && fundStatus(f, ym).balance >= 0; }

/* ---------------- Quỹ tích lũy (để dành du học, dự phòng, trả nợ…) ----------------
   Nạp vào  = giao dịch loại "Tích lũy" của các hạng mục gắn quỹ (categories.saving_code)
   Lấy ra   = saving_moves: pay (trả nợ thật → giảm nợ), withdraw (rút dùng), adjust (± lãi, điều chỉnh)
              + giao dịch chi có Mã liên kết = mã quỹ (chi thẳng từ tiền quỹ)
   Khoản nợ "trả thẳng" (pay_mode = direct): mỗi khoản tích lũy là đã trả chủ nợ → nợ giảm ngay, quỹ không giữ tiền */
const SAV_KIND = { fund: 'Để dành', debt: 'Trả nợ' };
const SAV_MODE = { reserve: 'Để dành trước, trả sau', direct: 'Trả thẳng cho chủ nợ' };
const MOVE_L = { pay: 'Trả nợ thật', withdraw: 'Rút / dùng', adjust: 'Điều chỉnh' };
function savingCats(code) { return D.categories.filter(c => c.saving_code === code); }
function savingOf(c) { return c && c.saving_code ? D.savings.find(s => s.code === c.saving_code) : null; }
function savingStatus(s, asOfYm) {
  asOfYm = asOfYm || ymNow();
  const end = asOfYm + '-' + pad(dimYm(asOfYm)), from = String(s.opening_month || '2000-01-01').slice(0, 10), code = String(s.code || '').trim().toUpperCase();
  const cats = new Set(savingCats(s.code).map(c => c.id));
  const inTx = D.transactions.filter(t => cats.has(t.category_id) && t.tx_date >= from && t.tx_date <= end);
  const usedTx = D.transactions.filter(t => !cats.has(t.category_id) && String(t.link_code || '').trim().toUpperCase() === code && t.tx_date >= from && t.tx_date <= end);
  const mv = D.saving_moves.filter(m => m.saving_code === s.code && m.day >= from && m.day <= end);
  const saved = sum(inTx, t => +t.amount), used = sum(usedTx, t => +t.amount);
  const paid = sum(mv.filter(m => m.kind === 'pay'), m => +m.amount), withdrawn = sum(mv.filter(m => m.kind === 'withdraw'), m => +m.amount), adj = sum(mv.filter(m => m.kind === 'adjust'), m => +m.amount);
  const direct = s.kind === 'debt' && s.pay_mode === 'direct';
  const balance = (+s.opening_balance || 0) + (direct ? 0 : saved) + adj - paid - withdrawn - used;
  const paidDebt = paid + (direct ? saved : 0);
  const debt = s.kind === 'debt' && s.debt_opening != null ? Math.max(0, +s.debt_opening - paidDebt) : null;
  const thisMonth = sum(inTx.filter(t => t.tx_date.startsWith(asOfYm)), t => +t.amount);
  const nMonths = Math.max(1, (+asOfYm.slice(0, 4) - +from.slice(0, 4)) * 12 + (+asOfYm.slice(5, 7) - +from.slice(5, 7)) + 1);
  // mục tiêu: quỹ để dành → đạt số tiền; khoản nợ → trả hết nợ
  let pct = null, need = null, left = null;
  const monthsLeft = s.target_date ? (+s.target_date.slice(0, 4) - +asOfYm.slice(0, 4)) * 12 + (+s.target_date.slice(5, 7) - +asOfYm.slice(5, 7)) : null;
  if (s.kind === 'debt' && debt != null) { left = debt - (direct ? 0 : Math.max(0, balance)); pct = s.debt_opening > 0 ? 1 - left / s.debt_opening : null; }
  else if (s.target_amount) { left = Math.max(0, +s.target_amount - balance); pct = balance / s.target_amount; }
  if (left != null && monthsLeft != null) need = monthsLeft > 0 ? left / monthsLeft : left;
  return { saved, used, paid, withdrawn, adj, balance, debt, paidDebt, thisMonth, avg: saved / nMonths, pct, need, left, monthsLeft, direct, inTx, usedTx, moves: mv };
}
/** Khoản nợ được tính tự động từ quỹ trả nợ (từ tháng bắt đầu của quỹ) */
function debtSaving(assetId, ym) { return D.savings.find(s => s.active !== false && s.kind === 'debt' && s.debt_asset_id === assetId && s.debt_opening != null && (!ym || ym >= String(s.opening_month).slice(0, 7))) || null; }
/** Đối chiếu: tiền các quỹ đang gửi ở mỗi tài khoản so với số dư thật ở tháng gần nhất đã nhập số dư của tài khoản đó */
function reconcile(ymMax) {
  ymMax = ymMax || ymNow();
  const m = new Map(), addTo = (aid, label, fn) => { if (!aid) return; const o = m.get(aid) || { asset: byId('assets', aid), src: [] }; o.src.push([label, fn]); m.set(aid, o); };
  D.savings.filter(s => s.active !== false && !(s.kind === 'debt' && s.pay_mode === 'direct')).forEach(s => addTo(s.asset_id, s.name, ym => savingStatus(s, ym).balance));
  const fa = fundsCfg().asset_id; if (fa) D.funds.filter(f => f.active).forEach(f => addTo(fa, 'Quỹ dự chi ' + f.code, ym => fundStatus(f, ym).balance));
  const rows = [...m.values()].filter(o => o.asset).map(o => {
    const ym = D.balances.filter(b => b.asset_id === o.asset.id && b.month.slice(0, 7) <= ymMax).map(b => b.month.slice(0, 7)).sort().pop() || addMonth(ymMax, -1);
    const parts = o.src.map(([l, fn]) => [l, fn(ym)]), expected = sum(parts, x => x[1]), actual = balanceOf(o.asset.id, ym);
    return { asset: o.asset, ym, parts, expected, actual, diff: actual == null ? null : actual - expected };
  });
  return { ym: rows.length ? rows[0].ym : addMonth(ymMax, -1), rows };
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
    else { const ds = a.grp === 'debt' && debtSaving(a.id, ym); if (ds) { v = savingStatus(ds, ym).debt; rows.push({ a, v, auto: 'Tự tính từ quỹ ' + ds.code }); g[a.grp] += v; continue; } v = balanceOf(a.id, ym); if (v == null) { missing++; v = 0; } }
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
/** Các lần đã dời lịch của việc/mốc: [{from, to}] (cần 10_doi_lich_moc.sql) */
const movedOf = it => D.item_occurrences.filter(o => o.item_id === it.id && o.status === 'moved' && o.moved_to).map(o => ({ from: o.occ_date, to: o.moved_to }));
const movedFrom = (it, d) => { const m = movedOf(it).find(x => x.to === d); return m ? m.from : null; };
function currentOcc(it, today) {
  today = today || todayStr();
  const c = currentOcc0(it, today);
  // lần đã dời sang ngày khác: ngày mới là một lần cần làm (chưa đánh dấu)
  const floor = it.kind === 'milestone' ? addDays(today, -1) : '0000-00-00';
  const mv = movedOf(it).map(x => x.to).filter(d => !occState(it, d) && d >= floor);
  return [c].concat(mv).filter(Boolean).sort()[0] || null;
}
function currentOcc0(it, today) {
  if (it.repeat === 'none') { const d = it.kind === 'milestone' ? (it.start_date || it.due_date) : it.due_date; return d && occState(it, d) === 'moved' ? null : d; }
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

/* ---------------- Cầu nối Google (Apps Script của chủ tài khoản) ---------------- */
async function gBridge(action, params, timeoutMs) {
  const c = setting('google_bridge') || {};
  if (!c.url || !/^https:\/\/script\.google(usercontent)?\.com\//.test(c.url)) throw new Error('Chưa cài cầu nối Google (Cài đặt › Cầu nối Google).');
  if (!navigator.onLine) throw new Error('Cần có mạng.');
  const u = new URL(c.url); u.searchParams.set('action', action); u.searchParams.set('key', c.key || '');
  Object.entries(params || {}).forEach(([k, v]) => { if (v != null && v !== '') u.searchParams.set(k, v); });
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), timeoutMs || 30000);
  let j;
  try { const r = await fetch(u.toString(), { redirect: 'follow', signal: ac.signal }); j = await r.json(); }
  catch (e) { throw new Error(e.name === 'AbortError' ? 'Cầu nối Google không trả lời (quá thời gian).' : 'Không gọi được cầu nối Google – kiểm tra địa chỉ web app và quyền "Bất kỳ ai" khi triển khai.'); }
  finally { clearTimeout(tm); }
  if (!j || !j.ok) throw new Error((j && j.error) || 'Cầu nối Google báo lỗi');
  return j;
}
/** Ước tính phút di chuyển tới địa điểm, khởi hành để đến đúng giờ (day + hm) */
async function travelEstimate(to, day, hm, from) {
  const c = setting('google_bridge') || {}; from = from || c.origin;
  if (!from) throw new Error('Chưa nhập địa chỉ xuất phát mặc định (Cài đặt › Cầu nối Google).');
  if (!to) throw new Error('Nhập địa điểm trước.');
  const at = day ? new Date(day + 'T' + (hm || '08:00') + ':00+07:00').getTime() - 45 * 60000 : 0;   // giờ khởi hành gần đúng để tính kẹt xe
  return gBridge('travel', { from, to, mode: c.mode || 'driving', at: at > Date.now() ? at : '' });
}
