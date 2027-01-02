/* =====================================================================
   KẾ HOẠCH DÀI HẠN (bản 1.3)
   · Mô hình tài chính 20 năm (MO_HINH_TC) – 3 kịch bản, tính lại trong app
   · Dự án nhà quê (DU_AN_NHA_QUE) – dự toán/thực chi theo mã NQxx, quỹ, 7 điều kiện, mốc
   · Kế hoạch 20 năm (KH_20NAM) · Bánh xe cuộc đời (RA_SOAT phần B)
   · Mục tiêu tháng (TC_THANG) · Trang Chỉ số & mục tiêu (DASHBOARD 3.8) có điểm sức khỏe
   Dữ liệu lưu trong bảng settings: fin_model, nha_que, plan20, life_wheel, targets
   ===================================================================== */
const LT_Y0 = 2027, LT_N = 20, LT_YEARS = [...Array(LT_N)].map((_, i) => LT_Y0 + i);
const FM_A = [
  ['income_month', 'Thu nhập ròng gia đình/tháng (tr)'], ['liquid0', 'Tài sản thanh khoản đầu kỳ (tr)'], ['apt', 'Giá trị căn hộ (tr)'], ['car', 'Giá trị xe (tr)'],
  ['debt_lan', 'Dư nợ Ms.Lan (tr)'], ['debt_other', 'Nợ khác (tr)'], ['yield', 'Lợi suất đầu tư/năm', '%'], ['loan_rate', 'Lãi vay ngân hàng/năm', '%'],
  ['apt_growth', 'Tăng giá căn hộ/năm', '%'], ['home_growth', 'Tăng giá trị nhà quê/năm', '%'], ['car_dep', 'Khấu hao xe/năm', '%'], ['infl', 'Lạm phát chi sinh hoạt/năm', '%'],
  ['gp_growth', 'Tăng chi chăm sóc ông bà/năm', '%'], ['core', 'Chi sinh hoạt cốt lõi năm đầu (tr)'], ['gp', 'Chi ông bà năm đầu (tr)'], ['maint', 'Chi bảo trì nhà quê (% lũy kế xây)', '%'],
  ['home_target', 'Giá trị nhà quê mục tiêu (tr)'], ['liquid_target', 'Mục tiêu tài sản thanh khoản (tr)'], ['reserve_months', 'Số tháng dự phòng cần có'], ['swr', 'Tỷ lệ rút an toàn', '%']
];
const FM_L = [
  ['inc1', 'Tăng thu nhập chính – KB1', '%'], ['inc2', 'Tăng thu nhập chính – KB2', '%'], ['inc3', 'Tăng thu nhập chính – KB3', '%'],
  ['side1', 'Thu nhập phụ – KB1 (tr/năm)'], ['side2', 'Thu nhập phụ – KB2 (tr/năm)'], ['side3', 'Thu nhập phụ – KB3 (tr/năm)'],
  ['edu1', 'Chi học tập con 1'], ['edu2', 'Chi học tập con 2'], ['edu3', 'Chi học tập con 3'], ['ins', 'Phí bảo hiểm'],
  ['debt_pay', 'Kế hoạch trả nợ Ms.Lan + nợ khác'], ['build', 'Chi xây nhà quê (kế hoạch)'], ['loan', 'Vay ngân hàng cho nhà quê'], ['loan_pay', 'Trả gốc khoản vay nhà quê']
];
const KB_L = { 1: 'KB1 – Kế hoạch (bứt phá)', 2: 'KB2 – Thận trọng', 3: 'KB3 – Xấu (không chuyển đổi)' };
const LTS = { tab: 'model', ym: ymNow(), kpiM: ymNow() };
const num0 = v => (v == null || v === '' || isNaN(+v)) ? 0 : +v;
const trS = v => v == null || isNaN(v) ? '–' : fmtD(v, Math.abs(v) >= 100 ? 0 : 1);          // số triệu
const pctS = v => v == null || isNaN(v) ? '–' : fmtD(v * 100, 1) + '%';
const fmModel = () => setting('fin_model') || null;

/* ---------------- Mô hình 20 năm: đúng công thức MO_HINH_TC ---------------- */
function fmCompute(m, scen) {
  const a = m.a || {}, L = k => (m.lev && m.lev[k]) || [], v = (k, i) => num0(L(k)[i]), S = scen || m.scenario || 1;
  const out = []; let p = null;
  for (let i = 0; i < LT_N; i++) {
    const r = { y: LT_Y0 + i };
    r.g = v('inc' + S, i); r.side = v('side' + S, i);
    r.main = i === 0 ? num0(a.income_month) * 12 * (1 + r.g) : p.main * (1 + r.g);
    r.thu = r.main + r.side;
    r.core = num0(a.core) * Math.pow(1 + num0(a.infl), i);
    r.edu = v('edu1', i) + v('edu2', i) + v('edu3', i);
    r.ins = v('ins', i);
    r.gp = num0(a.gp) * Math.pow(1 + num0(a.gp_growth), i);
    r.maint = i === 0 ? 0 : p.cum * num0(a.maint);
    r.chi = r.core + r.edu + r.ins + r.gp + r.maint;
    r.surplus = r.thu - r.chi; r.rate = r.thu ? r.surplus / r.thu : 0;
    const lanPrev = i === 0 ? num0(a.debt_lan) + num0(a.debt_other) : p.lan;
    r.debtPay = Math.min(v('debt_pay', i), lanPrev); r.lan = lanPrev - r.debtPay;
    const loanPrev = i === 0 ? 0 : p.loanEnd;
    r.interest = loanPrev * num0(a.loan_rate);
    r.loan = v('loan', i); r.principal = Math.min(v('loan_pay', i), loanPrev + r.loan); r.loanEnd = loanPrev + r.loan - r.principal;
    r.debt = r.lan + r.loanEnd;
    r.build = v('build', i); r.cum = (i === 0 ? 0 : p.cum) + r.build;
    const lp = i === 0 ? num0(a.liquid0) : p.liquid;
    r.liquid = lp * (1 + (lp < 0 ? num0(a.loan_rate) : num0(a.yield))) + r.surplus - r.debtPay - r.interest - r.principal - r.build + r.loan;
    r.real = r.liquid / Math.pow(1 + num0(a.infl), i + 1);
    r.apt = num0(a.apt) * Math.pow(1 + num0(a.apt_growth), i + 1);
    r.home = (i === 0 ? 0 : p.home) * (1 + num0(a.home_growth)) + r.build;
    r.car = num0(a.car) * Math.pow(1 - num0(a.car_dep), i + 1);
    r.net = r.liquid + r.apt + r.home + r.car - r.debt;
    r.months = r.chi ? r.liquid / (r.chi / 12) : 0;
    r.passive = Math.max(0, r.liquid) * num0(a.swr); r.auto = r.chi ? r.passive / r.chi : 0;
    r.progress = num0(a.liquid_target) ? r.liquid / num0(a.liquid_target) : 0;
    r.check = r.liquid < 0 ? 'bad' : r.months < num0(a.reserve_months) ? 'warn' : 'ok';
    out.push(r); p = r;
  }
  const tgt = num0(a.liquid_target), last = out[out.length - 1];
  const reach = out.find(r => r.liquid >= tgt), free = out.find(r => r.debt <= 0.5);
  const minL = out.reduce((x, r) => r.liquid < x.liquid ? r : x, out[0]), minM = Math.min(...out.map(r => r.months));
  return { rows: out, a, sum: { reach: reach ? reach.y : null, last, ok: last.liquid >= tgt, free: free ? free.y : null, minL, minM, today: tgt / Math.pow(1 + num0(a.infl), 20),
    home: last.cum, homeOk: last.cum >= num0(a.home_target), nBad: out.filter(r => r.check === 'bad').length, nWarn: out.filter(r => r.check === 'warn').length } };
}
const CHK_L = { ok: '✔ OK', warn: '⚠ Dự phòng mỏng', bad: '✘ Thiếu tiền' };

/* ---------------- Số thực tế từ giao dịch (triệu đồng) ---------------- */
function yearActual(y) { const s = summarize(txIn(y + '-01-01', y + '-12-31')); return { thu: s.thu / 1e6, chi: s.chi / 1e6, tl: s.tl / 1e6, n: s.n }; }
const isNQcat = c => c && /xây nhà quê/i.test(c.name || '');
function nqSpent(code, y) {
  return sum(D.transactions.filter(t => isNQcat(catOf(t)) && (!code || String(t.link_code || '').trim().toUpperCase() === code) && (!y || t.tx_date.startsWith(String(y)))), t => +t.amount) / 1e6;
}
function nqFundNow() {   // quỹ tích lũy có tên "nhà quê" → số dư hiện tại (triệu)
  const s = D.savings.find(x => x.active !== false && /nhà quê/i.test(x.name || '')); return s ? { s, v: savingStatus(s).balance / 1e6 } : null;
}

/* ---------------- Nạp từ file Excel sổ tay 3.8 ---------------- */
async function ltImport(file) {
  await loadScript('vendor/xlsx.full.min.js');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const need = ['MO_HINH_TC', 'DU_AN_NHA_QUE', 'KH_20NAM', 'RA_SOAT'].filter(n => !wb.Sheets[n]);
  if (need.length === 4) throw new Error('File không có các sheet MO_HINH_TC, DU_AN_NHA_QUE, KH_20NAM, RA_SOAT.');
  const C = (ws, a) => { const c = ws && ws[a]; return c ? c.v : null; };
  const col = i => XLSX.utils.encode_col(i);
  const txt = v => v == null ? '' : String(v).trim();
  const day = v => { if (v == null || v === '') return null; if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); } const s = String(v); return /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : null; };
  const done = [];
  let ws = wb.Sheets.MO_HINH_TC;
  if (ws) {
    const a = {}, an = {}; FM_A.forEach(([k], i) => { a[k] = num0(C(ws, 'C' + (9 + i))); an[k] = txt(C(ws, 'A' + (9 + i))); });
    const lev = {}, ln = {}, lnote = {};
    FM_L.forEach(([k], i) => { const r = 32 + i; lev[k] = LT_YEARS.map((_, j) => num0(C(ws, col(2 + j) + r))); ln[k] = txt(C(ws, 'A' + r)); lnote[k] = txt(C(ws, 'B' + r)); });
    const notes = [94, 95, 96].map(r => txt(C(ws, 'A' + r))).filter(Boolean);
    await saveSetting('fin_model', { scenario: num0(C(ws, 'C6')) || 1, a, a_label: an, lev, lev_label: ln, lev_note: lnote, notes, at: todayStr() }); done.push('Mô hình tài chính 20 năm');
  }
  ws = wb.Sheets.DU_AN_NHA_QUE;
  if (ws) {
    const info = []; for (let r = 6; r <= 12; r++) if (txt(C(ws, 'A' + r))) info.push([txt(C(ws, 'A' + r)), txt(C(ws, 'C' + r))]);
    const lines = []; for (let r = 16; r <= 60; r++) { const c = txt(C(ws, 'A' + r)); if (!c || /^t[oổ]ng/i.test(c)) break; lines.push({ code: c.toUpperCase(), phase: txt(C(ws, 'B' + r)), name: txt(C(ws, 'C' + r)), budget: num0(C(ws, 'D' + r)), note: txt(C(ws, 'I' + r)) }); }
    const find = (re, from, to) => { for (let r = from; r <= to; r++) if (re.test(txt(C(ws, 'A' + r)))) return r; return null; };
    const rh = find(/^chỉ tiêu/i, 25, 40) || 30, yrs = []; for (let j = 2; j < 14; j++) { const y = num0(C(ws, col(j) + rh)); if (y > 2000) yrs.push([j, y]); }
    const rt = find(/quỹ nhà quê mục tiêu/i, rh, rh + 12), ra = find(/quỹ nhà quê thực tế/i, rh, rh + 12);
    const fund_target = {}, fund_actual = {}; yrs.forEach(([j, y]) => { if (rt && C(ws, col(j) + rt) != null) fund_target[y] = num0(C(ws, col(j) + rt)); if (ra && C(ws, col(j) + ra) != null && C(ws, col(j) + ra) !== '') fund_actual[y] = num0(C(ws, col(j) + ra)); });
    const rn = find(/^vốn mồi|^ghi chú/i, rh, rh + 14), fund_note = rn ? txt(C(ws, 'A' + rn)) : '';
    const rc = find(/^#/, rh + 5, rh + 20) || 43, conds = [];
    for (let r = rc + 1; r <= rc + 12; r++) { const t = txt(C(ws, 'B' + r)); if (!t || /^kết luận/i.test(txt(C(ws, 'A' + r)))) break; conds.push({ text: t, ok: txt(C(ws, 'H' + r)), note: txt(C(ws, 'I' + r)) }); }
    const rm = find(/^#/, rc + 5, rc + 20) || 54, miles = [];
    for (let r = rm + 1; r <= rm + 40; r++) { const t = txt(C(ws, 'C' + r)); if (!t) break; miles.push({ due: day(C(ws, 'B' + r)), text: t, done: day(C(ws, 'G' + r)), note: txt(C(ws, 'I' + r)) }); }
    await saveSetting('nha_que', { target: num0(C(ws, 'C6')), info, lines, fund_target, fund_actual, fund_note, conds, miles, at: todayStr() }); done.push('Dự án nhà quê');
  }
  ws = wb.Sheets.KH_20NAM;
  if (ws) {
    const cols = []; for (let j = 1; j <= 12; j++) cols.push(txt(C(ws, col(j) + '7')));
    const rows = {}; for (let r = 8; r <= 40; r++) { const y = num0(C(ws, 'A' + r)); if (y < 2000) continue; rows[y] = cols.map((_, j) => txt(C(ws, col(j + 1) + r))); }
    const lab = t => t.replace(/^[^:]*:\s*/, '');
    const vis = txt(C(ws, 'A5')), vals = txt(C(ws, 'A29')), pil = txt(C(ws, 'A30'));
    await saveSetting('plan20', { vision: lab(vis), values: lab(vals), pillars: lab(pil), cols, rows, at: todayStr() }); done.push('Kế hoạch 20 năm');
  }
  ws = wb.Sheets.RA_SOAT;
  if (ws) {
    let rh = null; for (let r = 15; r <= 40; r++) if (/^lĩnh vực/i.test(txt(C(ws, 'A' + r)))) { rh = r; break; }
    if (rh) {
      const qs = []; let tcol = null;
      for (let j = 1; j < 12; j++) { const h = txt(C(ws, col(j) + rh)); if (/^Q\d\/\d{4}$/.test(h)) qs.push([j, h]); else if (/mục tiêu/i.test(h)) tcol = j; }
      const areas = [], scores = {};
      for (let r = rh + 1; r <= rh + 20; r++) { const n = txt(C(ws, 'A' + r)); if (!n || /trung bình/i.test(n)) break; areas.push({ name: n, target: tcol != null ? num0(C(ws, col(tcol) + r)) || null : null });
        qs.forEach(([j, q]) => { const v = C(ws, col(j) + r); if (v != null && v !== '' && !isNaN(+v)) (scores[q] = scores[q] || {})[n] = +v; }); }
      await saveSetting('life_wheel', { areas, scores, at: todayStr() }); done.push('Bánh xe cuộc đời');
    }
    // phần A: họp gia đình cuối tháng → rà soát tháng (chỉ điền tháng chưa có)
    const RK = ['safe', 'health_tradeoff', 'cared', 'good', 'hard', 'decisions', 'priorities', 'with']; let nRv = 0;
    for (let r = 7; r <= 22; r++) {
      const m = day(C(ws, 'A' + r)); if (!m) continue; const ym = m.slice(0, 7), rv = {};
      RK.forEach((k, j) => { const v = txt(C(ws, col(j + 1) + r)); if (v) rv[k] = v; });
      if (!Object.keys(rv).length) continue;
      const mp = byId('monthly_plans', ym); if (mp && mp.review && Object.keys(mp.review).length) continue;
      await save('monthly_plans', Object.assign({ id: ym, month: ym + '-01', plan: {} }, mp || {}, { review: rv })); nRv++;
    }
    if (nRv) done.push(nRv + ' biên bản họp gia đình');
  }
  // mục tiêu tháng: TC_THANG (tỷ lệ) + KH_THANG (mục tiêu tích lũy từng tháng)
  const t = Object.assign({}, ltTargets());
  ws = wb.Sheets.TC_THANG; if (ws) { if (C(ws, 'C89') != null) t.saving_rate = num0(C(ws, 'C89')); if (C(ws, 'C95') != null) t.surplus_rate = num0(C(ws, 'C95')); }
  ws = wb.Sheets.DASHBOARD; if (ws) { if (C(ws, 'C49') != null) t.done_rate = num0(C(ws, 'C49')); if (C(ws, 'C50') != null) t.habit_rate = num0(C(ws, 'C50')); if (C(ws, 'C51') != null) t.cigarettes = num0(C(ws, 'C51')); if (C(ws, 'C59') != null) t.liquid_min = num0(C(ws, 'C59')); }
  await saveSetting('targets', t); done.push('Mục tiêu tháng');
  ws = wb.Sheets.KH_THANG; let nT = 0;
  if (ws) for (let r = 7; r <= 40; r++) {
    const m = day(C(ws, 'A' + r)); const v = C(ws, 'K' + r); if (!m || v == null || v === '' || isNaN(+v)) continue;
    const ym = m.slice(0, 7), mp = byId('monthly_plans', ym); if (mp && mp.saving_target) continue;
    await save('monthly_plans', Object.assign({ id: ym, month: ym + '-01', plan: {}, review: {} }, mp || {}, { saving_target: Math.round(+v * 1e6) })); nT++;
  }
  if (nT) done.push(nT + ' mục tiêu tích lũy tháng');
  return done;
}

/* ---------------- Mục tiêu tháng (TC_THANG, DASHBOARD) ---------------- */
const TG_DEF = { saving_rate: .3, surplus_rate: .3, done_rate: .9, habit_rate: .8, cigarettes: 0, reserve_months: 6, liquid_min: 700 };
const ltTargets = () => Object.assign({}, TG_DEF, setting('targets') || {});
function targetsForm(after) {
  const t = ltTargets();
  formModal({ title: 'Mục tiêu tháng', intro: 'Dùng cho trang Chỉ số & mục tiêu, Kế hoạch tháng và cảnh báo. Mục tiêu tích lũy bằng tiền của từng tháng nhập ở Kế hoạch & KPI › Kế hoạch tháng.',
    row: { saving_rate: t.saving_rate * 100, surplus_rate: t.surplus_rate * 100, done_rate: t.done_rate * 100, habit_rate: t.habit_rate * 100, cigarettes: t.cigarettes, reserve_months: t.reserve_months, liquid_min: t.liquid_min },
    fields: [{ k: 'saving_rate', label: 'Tỷ lệ tích lũy ≥ (%)', type: 'number', half: true, req: true }, { k: 'surplus_rate', label: 'Tỷ lệ thặng dư sau trích quỹ ≥ (%)', type: 'number', half: true, req: true },
      { k: 'done_rate', label: '% việc đến hạn đã xong ≥', type: 'number', half: true }, { k: 'habit_rate', label: '% thói quen đạt ≥', type: 'number', half: true },
      { k: 'cigarettes', label: 'Điếu thuốc/ngày ≤', type: 'number', half: true }, { k: 'reserve_months', label: 'Quỹ dự phòng ≥ (tháng chi thiết yếu)', type: 'number', half: true },
      { k: 'liquid_min', label: 'TS thanh khoản thấp nhất trong mô hình ≥ (tr)', type: 'number' }],
    onSave: async v => { await saveSetting('targets', { saving_rate: v.saving_rate / 100, surplus_rate: v.surplus_rate / 100, done_rate: num0(v.done_rate) / 100, habit_rate: num0(v.habit_rate) / 100, cigarettes: num0(v.cigarettes), reserve_months: num0(v.reserve_months), liquid_min: num0(v.liquid_min) }); after && after(); } });
}

/* =====================================================================
   MÀN HÌNH KẾ HOẠCH DÀI HẠN
   ===================================================================== */
Views.longterm = {
  title: 'Kế hoạch dài hạn', parent: 'more',
  render() {
    $('#view').innerHTML = tabs([['model', 'Mô hình 20 năm'], ['nq', 'Nhà quê'], ['p20', 'Kế hoạch 20 năm'], ['wheel', 'Bánh xe cuộc đời']], LTS.tab) + '<div id="ltBody"></div>' +
      '<div class="card small mute">Chưa có số liệu? <a href="#" id="ltImp">Nạp từ file Excel sổ tay 3.8</a> (các sheet MO_HINH_TC, DU_AN_NHA_QUE, KH_20NAM, RA_SOAT, TC_THANG, KH_THANG). File chỉ đọc trên máy này, không tải lên đâu cả.<input type="file" id="ltFile" accept=".xlsx,.xlsm" hidden></div>';
    $$('[data-tab]').forEach(b => b.onclick = () => { LTS.tab = b.dataset.tab; this.render(); });
    $('#ltImp').onclick = e => { e.preventDefault(); $('#ltFile').click(); };
    $('#ltFile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      if (D.settings.some(s => ['fin_model', 'nha_que', 'plan20', 'life_wheel'].includes(s.id)) && !await ask('Nạp sẽ thay số liệu kế hoạch dài hạn đang có bằng số trong file. Tiếp tục?', 'Nạp')) return;
      try { const r = await ltImport(f); toast('Đã nạp: ' + r.join(', ')); this.render(); } catch (err) { toast(err.message || String(err), 'bad'); }
    };
    this[LTS.tab]();
  },

  /* ---------- Mô hình tài chính 20 năm ---------- */
  model() {
    const m = fmModel(), box = $('#ltBody');
    if (!m) { box.innerHTML = '<div class="card">' + empty('Chưa có mô hình. Nạp từ file Excel (dưới cùng) hoặc tạo mô hình trống rồi nhập giả định.') + '<button class="btn block" id="fmNew">Tạo mô hình trống</button></div>';
      $('#fmNew').onclick = async () => { await saveSetting('fin_model', { scenario: 1, a: { yield: .07, loan_rate: .09, infl: .045, reserve_months: 6, swr: .04, liquid_target: 20000 }, lev: {} }); this.render(); }; return; }
    const S = m.scenario || 1, R = fmCompute(m, S), rs = R.rows, sm = R.sum, a = m.a || {}, cy = new Date().getFullYear();
    const all = [1, 2, 3].map(k => ({ k, r: fmCompute(m, k).sum }));
    let h = '<div class="chips" style="margin-bottom:8px">' + [1, 2, 3].map(k => '<span class="chip' + (k === S ? ' on' : '') + '" data-kb="' + k + '">' + KB_L[k] + '</span>').join('') + '</div>' +
      '<div class="kpis">' +
      kpi('Năm chạm ' + trS(a.liquid_target) + ' tr', sm.reach || 'Chưa đạt', sm.reach && sm.reach <= 2046 ? 'good' : 'bad') +
      kpi('TS thanh khoản ' + (LT_Y0 + LT_N - 1), trS(sm.last.liquid) + ' tr', sm.ok ? 'good' : 'warn', sm.ok ? 'dư ' + trS(sm.last.liquid - a.liquid_target) : 'thiếu ' + trS(a.liquid_target - sm.last.liquid)) +
      kpi('Năm hết toàn bộ nợ', sm.free || 'Chưa', sm.free && sm.free <= 2033 ? 'good' : 'warn') +
      kpi('TS thanh khoản thấp nhất', trS(sm.minL.liquid) + ' tr', sm.minL.liquid < 0 ? 'bad' : sm.minL.liquid < ltTargets().liquid_min ? 'warn' : 'good', 'năm ' + sm.minL.y) +
      kpi('Tháng dự phòng thấp nhất', fmtD(sm.minM, 1), sm.minM < num0(a.reserve_months) ? 'warn' : 'good') +
      kpi('Năm thiếu tiền / mỏng', sm.nBad + ' / ' + sm.nWarn, sm.nBad ? 'bad' : sm.nWarn ? 'warn' : 'good') + '</div>' +
      '<div class="card"><h2>Tài sản thanh khoản – dư nợ – tài sản ròng (triệu đ)</h2>' + chartLine(rs.map(r => String(r.y)), [
        { name: 'TS thanh khoản', values: rs.map(r => r.liquid) }, { name: 'Mục tiêu', values: rs.map(() => num0(a.liquid_target)), dash: true, color: 'var(--c3)' },
        { name: 'Tổng dư nợ', values: rs.map(r => r.debt), color: 'var(--bad)' }, { name: 'TS ròng', values: rs.map(r => r.net), color: 'var(--tl)' }], { zero: false, fmt: v => fmtD(v / 1000, 1) + 'k', marker: cy >= LT_Y0 && cy < LT_Y0 + LT_N ? cy - LT_Y0 : null }) + '</div>';
    // so 3 kịch bản
    h += '<div class="card"><h2>So sánh 3 kịch bản</h2><table class="tbl"><tr><th>Kịch bản</th><th>TSTK ' + (LT_Y0 + LT_N - 1) + '</th><th>Chạm mục tiêu</th><th>Hết nợ</th><th>Thấp nhất</th><th>Thiếu tiền</th></tr>' +
      all.map(x => '<tr' + (x.k === S ? ' class="on"' : '') + '><td>' + KB_L[x.k] + '</td><td class="r">' + trS(x.r.last.liquid) + '</td><td>' + (x.r.reach || '–') + '</td><td>' + (x.r.free || '–') + '</td><td class="r ' + (x.r.minL.liquid < 0 ? 'bad' : '') + '">' + trS(x.r.minL.liquid) + ' (' + x.r.minL.y + ')</td><td class="' + (x.r.nBad ? 'bad' : 'good') + '">' + x.r.nBad + ' năm</td></tr>').join('') + '</table></div>';
    // bảng kết quả + thực tế
    const act = {}; for (let y = LT_Y0; y <= Math.min(cy, LT_Y0 + LT_N - 1); y++) act[y] = yearActual(y);
    h += '<div class="card"><h2>Kết quả theo năm – ' + KB_L[S] + ' (triệu đ)</h2><div class="small mute">Năm đã/đang chạy có dòng "thực tế" lấy từ giao dịch để so với kế hoạch (* = năm nay, tính đến hôm nay).</div><div style="overflow-x:auto"><table class="tbl"><tr><th>Năm</th><th>Tổng thu</th><th>Tổng chi</th><th>Thặng dư</th><th>Tỷ lệ</th><th>Trả nợ</th><th>Lãi + gốc vay</th><th>Xây nhà</th><th>Dư nợ cuối</th><th>TS thanh khoản</th><th>Sức mua ' + (LT_Y0 - 1) + '</th><th>TS ròng</th><th>Tháng DP</th><th>Tự chủ</th><th>Kiểm tra</th></tr>' +
      rs.map(r => { const ac = act[r.y];
        return '<tr' + (r.y === cy ? ' class="on"' : '') + '><td><b>' + r.y + '</b></td><td class="r">' + trS(r.thu) + '</td><td class="r">' + trS(r.chi) + '</td><td class="r">' + trS(r.surplus) + '</td><td class="r">' + pctS(r.rate) + '</td><td class="r">' + trS(r.debtPay) + '</td><td class="r">' + trS(r.interest + r.principal) + '</td><td class="r">' + trS(r.build) + '</td><td class="r">' + trS(r.debt) + '</td><td class="r"><b>' + trS(r.liquid) + '</b></td><td class="r mute">' + trS(r.real) + '</td><td class="r">' + trS(r.net) + '</td><td class="r">' + fmtD(r.months, 1) + '</td><td class="r">' + pctS(r.auto) + '</td><td class="' + r.check + '">' + CHK_L[r.check] + '</td></tr>' +
          (ac && ac.n ? '<tr class="act"><td class="small mute">thực tế' + (r.y === cy ? '*' : '') + '</td><td class="r small">' + trS(ac.thu) + '</td><td class="r small">' + trS(ac.chi) + '</td><td class="r small">' + trS(ac.thu - ac.chi) + '</td><td class="r small">' + (ac.thu ? pctS((ac.thu - ac.chi) / ac.thu) : '–') + '</td><td colspan="10" class="small mute">tích lũy ' + trS(ac.tl) + ' · xây nhà quê ' + trS(nqSpent(null, r.y)) + '</td></tr>' : ''); }).join('') + '</table></div></div>';
    h += '<div class="card"><h2>Tóm tắt</h2>' +
      '<div class="row"><span class="grow">Đạt mục tiêu ' + trS(a.liquid_target) + ' tr năm ' + (LT_Y0 + LT_N - 1) + '?</span><b class="' + (sm.ok ? 'good' : 'bad') + '">' + (sm.ok ? '✔ ĐẠT – dư ' + trS(sm.last.liquid - a.liquid_target) + ' tr' : '✘ CHƯA ĐẠT – thiếu ' + trS(a.liquid_target - sm.last.liquid) + ' tr') + '</b></div>' +
      '<div class="row"><span class="grow">Mục tiêu đó tương đương sức mua hôm nay</span><b>' + trS(sm.today) + ' tr</b></div>' +
      '<div class="row"><span class="grow">Tổng chi nhà quê theo kế hoạch</span><b class="' + (sm.homeOk ? 'good' : 'warn') + '">' + trS(sm.home) + ' / ' + trS(a.home_target) + ' tr</b></div>' +
      (m.notes || []).map(n => '<p class="small mute">' + esc(n) + '</p>').join('') + '</div>' +
      '<div class="row" style="gap:8px"><button class="btn grow" id="fmA">Sửa giả định</button><button class="btn grow" id="fmL">Sửa đòn bẩy theo năm</button></div>';
    box.innerHTML = h;
    $$('[data-kb]').forEach(c => c.onclick = async () => { await saveSetting('fin_model', Object.assign({}, fmModel(), { scenario: +c.dataset.kb })); this.model(); });
    $('#fmA').onclick = () => this.assumpForm(); $('#fmL').onclick = () => this.leverForm();
  },
  assumpForm() {
    const m = fmModel(), a = m.a || {}, lab = m.a_label || {};
    formModal({ title: 'Giả định chung', row: Object.fromEntries(FM_A.map(([k, , u]) => [k, a[k] == null ? null : u === '%' ? Math.round(a[k] * 10000) / 100 : a[k]])),
      fields: FM_A.map(([k, l, u]) => ({ k, label: (lab[k] || l).replace(/\s*\(.*\)\s*$/, '') + (u === '%' ? ' (%)' : /tr\)|triệu/.test(lab[k] || l) ? ' (tr)' : ''), type: 'number', half: true })),
      onSave: async v => { const na = Object.assign({}, a); FM_A.forEach(([k, , u]) => { na[k] = v[k] == null ? 0 : u === '%' ? v[k] / 100 : v[k]; }); await saveSetting('fin_model', Object.assign({}, fmModel(), { a: na })); this.render(); } });
  },
  leverForm() {
    const m = fmModel(), lev = m.lev || {}, lab = m.lev_label || {}, note = m.lev_note || {};
    const cell = (k, i, pct) => { const v = (lev[k] || [])[i]; return '<td><input class="f cellin" data-l="' + k + '" data-i="' + i + '" inputmode="decimal" value="' + (v == null ? '' : pct ? fmtD(v * 100, 2) : fmtD(v, 3)) + '"></td>'; };
    openModal('<h3>Đòn bẩy theo năm (triệu đ; dòng % nhập số phần trăm)</h3><div style="overflow-x:auto;max-height:60vh"><table class="tbl lev"><tr><th>Chỉ tiêu</th>' + LT_YEARS.map(y => '<th>' + y + '</th>').join('') + '</tr>' +
      FM_L.map(([k, l, u]) => '<tr><td title="' + esc(note[k] || '') + '"><b class="small">' + esc(lab[k] || l) + '</b>' + (note[k] ? '<div class="small mute">' + esc(note[k]) + '</div>' : '') + '</td>' + LT_YEARS.map((_, i) => cell(k, i, u === '%')).join('') + '</tr>').join('') +
      '</table></div><div class="err-t" id="lvE"></div><div class="acts"><span class="sp"></span><button class="btn" id="lvX">Hủy</button><button class="btn primary" id="lvOk">Lưu</button></div>', body => {
      $('#lvX').onclick = closeModal;
      $('#lvOk').onclick = async () => {
        const nl = {}; let bad = '';
        FM_L.forEach(([k, , u]) => { nl[k] = LT_YEARS.map((_, i) => { const el = $('[data-l="' + k + '"][data-i="' + i + '"]', body), s = el.value.trim().replace(/\./g, '').replace(',', '.'); if (s === '') return 0; const x = parseFloat(s); if (isNaN(x)) bad = bad || (k + ' ' + LT_YEARS[i]); return u === '%' ? x / 100 : x; }); });
        if (bad) return $('#lvE').textContent = 'Ô chưa đúng dạng số: ' + bad;
        await saveSetting('fin_model', Object.assign({}, fmModel(), { lev: nl })); closeModal(); this.render();
      };
    }, true);
  },

  /* ---------- Dự án nhà quê ---------- */
  nq() {
    const q = setting('nha_que'), box = $('#ltBody');
    if (!q) { box.innerHTML = '<div class="card">' + empty('Chưa có dữ liệu dự án nhà quê. Nạp từ file Excel (dưới cùng) hoặc tạo trống.') + '<button class="btn block" id="nqNew">Tạo dự án trống</button></div>';
      $('#nqNew').onclick = async () => { await saveSetting('nha_que', { target: 0, info: [], lines: [], fund_target: {}, fund_actual: {}, conds: [], miles: [] }); this.render(); }; return; }
    const today = todayStr(), cy = +today.slice(0, 4), m = fmModel(), R = m ? fmCompute(m).rows : [], byY = new Map(R.map(r => [r.y, r]));
    const lines = (q.lines || []).map(l => { const sp = nqSpent(l.code); return Object.assign({}, l, { sp, left: l.budget - sp, p: l.budget ? sp / l.budget : 0, st: !sp ? 'Chưa chi' : sp > l.budget ? '✘ Vượt dự toán' : sp >= l.budget * .95 ? '✔ Gần xong' : 'Đang chi' }); });
    const tB = sum(lines, l => l.budget), tS = sum(lines, l => l.sp), noCode = nqSpent(null) - tS;
    const okN = (q.conds || []).filter(c => /^có$/i.test(c.ok)).length, nC = (q.conds || []).length;
    const concl = !nC ? 'Chưa có điều kiện' : okN === nC ? '✔ ĐỦ ĐIỀU KIỆN KHỞI CÔNG' : (q.conds || []).every(c => !c.ok) ? 'Chưa chấm' : '⚠ CHƯA ĐỦ – ' + (nC - okN) + ' điều kiện chưa đạt → lùi GĐ1 hoặc giảm quy mô';
    const mst = x => x.done ? ['good', '✔ Xong'] : x.due && x.due < today ? ['bad', '✘ Trễ hạn'] : x.due && Core.diffDays(today, x.due) <= 60 ? ['warn', '⚠ Sắp đến hạn'] : ['mute', 'Chưa đến hạn'];
    const fundNow = nqFundNow();
    const yrs = Object.keys(q.fund_target || {}).map(Number).concat(R.filter(r => r.build || r.loan || r.loanEnd).map(r => r.y)); const ys = [...new Set(yrs)].sort().filter(y => y >= LT_Y0); const yrList = ys.length ? [...Array(Math.max(...ys) - Math.min(...ys) + 1)].map((_, i) => Math.min(...ys) + i) : [];
    let h = '<div class="kpis">' + kpi('Giá trị mục tiêu', trS(q.target) + ' tr') + kpi('Thực chi lũy kế', trS(tS) + ' tr', '', q.target ? pctS(tS / q.target) + ' mục tiêu' : '') +
      kpi('Dự toán', trS(tB) + ' tr', Math.abs(tB - q.target) < 1 ? 'good' : 'warn', Math.abs(tB - q.target) < 1 ? '✔ = mục tiêu' : 'lệch ' + trS(tB - q.target)) +
      kpi('7 điều kiện khởi công', okN + '/' + nC, okN === nC && nC ? 'good' : 'warn') + kpi('Mốc trễ hạn', (q.miles || []).filter(x => mst(x)[0] === 'bad').length, (q.miles || []).some(x => mst(x)[0] === 'bad') ? 'bad' : 'good') +
      (fundNow ? kpi('Quỹ ' + fundNow.s.code + ' hiện có', trS(fundNow.v) + ' tr', 'tl') : '') + '</div>';
    h += '<div class="card"><div class="row"><h2 class="grow">A. Thông tin dự án</h2><button class="btn sm" id="nqInfo">Sửa</button></div>' + (q.info || []).map(([k, v]) => '<div class="row small"><span class="mute grow">' + esc(k) + '</span><b style="text-align:right">' + esc(v) + '</b></div>').join('') + '</div>';
    h += '<div class="card"><h2>B. Dự toán & thực chi theo hạng mục (triệu đ)</h2><div class="small mute">Thực chi = giao dịch hạng mục "Chi xây nhà quê" có Mã liên kết trùng mã NQxx.</div><div style="overflow-x:auto"><table class="tbl wrap"><tr><th>Mã</th><th>Giai đoạn</th><th>Hạng mục</th><th>Dự toán</th><th>Thực chi</th><th>Còn lại</th><th>%</th><th>Trạng thái</th></tr>' +
      lines.map((l, i) => '<tr class="link" data-nl="' + i + '"><td><b>' + esc(l.code) + '</b></td><td class="small">' + esc(l.phase) + '</td><td>' + esc(l.name) + (l.note ? '<div class="small mute">' + esc(l.note) + '</div>' : '') + '</td><td class="r">' + trS(l.budget) + '</td><td class="r">' + trS(l.sp) + '</td><td class="r">' + trS(l.left) + '</td><td class="r">' + pctS(l.p) + '</td><td class="' + (/Vượt/.test(l.st) ? 'bad' : /Gần/.test(l.st) ? 'good' : '') + '">' + l.st + '</td></tr>').join('') +
      '<tr><td colspan="3"><b>TỔNG</b></td><td class="r"><b>' + trS(tB) + '</b></td><td class="r"><b>' + trS(tS) + '</b></td><td class="r"><b>' + trS(tB - tS) + '</b></td><td class="r">' + pctS(tB ? tS / tB : 0) + '</td><td></td></tr></table></div>' +
      (noCode > 0.0005 ? '<div class="warn small">⚠ ' + trS(noCode) + ' tr chi xây nhà quê chưa có mã NQxx hợp lệ – mở Giao dịch › Cần kiểm tra để bổ sung.</div>' : '') + '<button class="btn sm" id="nqAddL">+ Thêm hạng mục</button></div>';
    if (yrList.length) h += '<div class="card"><h2>C. Kế hoạch tài chính theo năm (triệu đ)</h2><div style="overflow-x:auto"><table class="tbl"><tr><th>Chỉ tiêu</th>' + yrList.map(y => '<th' + (y === cy ? ' class="on"' : '') + '>' + y + '</th>').join('') + '</tr>' +
      [['Chi xây theo kế hoạch (mô hình)', y => (byY.get(y) || {}).build], ['Thực chi trong năm (giao dịch)', y => y <= cy ? nqSpent(null, y) : null], ['Chênh lệch (kế hoạch − thực chi)', y => y <= cy ? num0((byY.get(y) || {}).build) - nqSpent(null, y) : null],
        ['Giải ngân vay (kế hoạch)', y => (byY.get(y) || {}).loan], ['Trả gốc vay (kế hoạch)', y => (byY.get(y) || {}).principal], ['Dư nợ vay cuối năm', y => (byY.get(y) || {}).loanEnd],
        ['Số dư QUỸ NHÀ QUÊ mục tiêu cuối năm', y => (q.fund_target || {})[y]]].map(([l, f]) => '<tr><td class="small">' + l + '</td>' + yrList.map(y => { const v = f(y); return '<td class="r">' + (v == null ? '' : trS(v)) + '</td>'; }).join('') + '</tr>').join('') +
      '<tr><td class="small">Số dư QUỸ NHÀ QUÊ thực tế cuối năm <span class="mute">(bấm để nhập)</span></td>' + yrList.map(y => { const v = (q.fund_actual || {})[y], auto = v == null && y === cy && fundNow ? fundNow.v : null; return '<td class="r link" data-fa="' + y + '">' + (v != null ? trS(v) : auto != null ? '<span class="mute" title="Số dư quỹ ' + esc(fundNow.s.code) + ' hiện tại">' + trS(auto) + '*</span>' : '·') + '</td>'; }).join('') + '</tr>' +
      '<tr><td class="small">Đánh giá quỹ</td>' + yrList.map(y => { const t = (q.fund_target || {})[y], v = (q.fund_actual || {})[y] != null ? (q.fund_actual || {})[y] : y === cy && fundNow ? fundNow.v : null; return '<td class="small ' + (v == null || t == null ? '' : v >= t ? 'good' : 'warn') + '">' + (v == null || t == null ? '' : v >= t ? '✔ Đạt' : '⚠ Thiếu ' + trS(t - v)) + '</td>'; }).join('') + '</tr></table></div>' +
      (q.fund_note ? '<p class="small mute">' + esc(q.fund_note) + '</p>' : '') + (m ? '' : '<div class="small warn">Chưa có mô hình 20 năm – các dòng kế hoạch chi xây / vay đang trống.</div>') + '</div>';
    h += '<div class="card"><h2>D. 7 điều kiện khởi công GĐ1</h2>' + (q.conds || []).map((c, i) => '<div class="list-i"><div class="m">' + (i + 1) + '. ' + esc(c.text) + (c.note ? '<div class="small mute">' + esc(c.note) + '</div>' : '') + '</div><div class="chips">' + ['Có', 'Không'].map(o => '<span class="chip sm' + (c.ok === o ? ' on' : '') + '" data-cd="' + i + '" data-v="' + o + '">' + o + '</span>').join('') + '<span class="chip sm" data-cn="' + i + '">Ghi chú</span></div></div>').join('') +
      '<div class="row"><b class="' + (/ĐỦ ĐIỀU/.test(concl) ? 'good' : 'warn') + '">KẾT LUẬN: ' + concl + '</b></div></div>';
    h += '<div class="card"><h2>E. Mốc tiến độ</h2>' + (q.miles || []).map((x, i) => { const [c, l] = mst(x); return '<div class="list-i link" data-ms="' + i + '"><div class="m"><b>' + esc(x.text) + '</b><div class="small mute">Hạn ' + (x.due ? dFull(x.due) : '–') + (x.done ? ' · xong ' + dFull(x.done) : '') + (x.note ? ' · ' + esc(x.note) : '') + '</div></div><span class="' + c + ' small">' + l + '</span></div>'; }).join('') + '<button class="btn sm" id="nqAddM">+ Thêm mốc</button></div>';
    box.innerHTML = h;
    const put = async patch => { await saveSetting('nha_que', Object.assign({}, setting('nha_que'), patch)); this.nq(); };
    $('#nqInfo').onclick = () => formModal({ title: 'Thông tin dự án', row: { target: q.target, info: (q.info || []).map(([k, v]) => k + ': ' + v).join('\n') },
      fields: [{ k: 'target', label: 'Giá trị mục tiêu (triệu đ)', type: 'number', req: true }, { k: 'info', label: 'Thông tin (mỗi dòng "Tên: giá trị")', type: 'lines', rows: 8 }],
      onSave: v => put({ target: v.target, info: (v.info || []).map(s => { const k = s.indexOf(':'); return k > 0 ? [s.slice(0, k).trim(), s.slice(k + 1).trim()] : [s, '']; }) }) });
    const lineForm = i => { const l = i == null ? { code: 'NQ' + pad((q.lines || []).length + 1), phase: '', name: '', budget: 0 } : q.lines[i];
      formModal({ title: i == null ? 'Thêm hạng mục' : l.code, row: l, fields: [{ k: 'code', label: 'Mã (dùng làm Mã liên kết khi ghi giao dịch)', req: true, half: true }, { k: 'phase', label: 'Giai đoạn', half: true }, { k: 'name', label: 'Hạng mục', req: true }, { k: 'budget', label: 'Dự toán (triệu đ)', type: 'number', req: true }, { k: 'note', label: 'Ghi chú' }],
        onDelete: i == null ? null : () => put({ lines: q.lines.filter((_, j) => j !== i) }),
        onSave: v => { const arr = (q.lines || []).slice(), row = Object.assign({}, l, v, { code: String(v.code).trim().toUpperCase() }); if (i == null) arr.push(row); else arr[i] = row; return put({ lines: arr }); } }); };
    $$('[data-nl]').forEach(e => e.onclick = () => lineForm(+e.dataset.nl)); $('#nqAddL').onclick = () => lineForm(null);
    $$('[data-fa]').forEach(e => e.onclick = () => { const y = e.dataset.fa; formModal({ title: 'Quỹ nhà quê thực tế cuối ' + y, row: { v: (q.fund_actual || {})[y] }, fields: [{ k: 'v', label: 'Số dư (triệu đ) – để trống để xóa', type: 'number' }],
      onSave: v => { const fa = Object.assign({}, q.fund_actual); if (v.v == null) delete fa[y]; else fa[y] = v.v; return put({ fund_actual: fa }); } }); });
    $$('[data-cd]').forEach(e => e.onclick = () => { const c = q.conds.slice(), i = +e.dataset.cd; c[i] = Object.assign({}, c[i], { ok: c[i].ok === e.dataset.v ? '' : e.dataset.v }); put({ conds: c }); });
    $$('[data-cn]').forEach(e => e.onclick = () => { const i = +e.dataset.cn; formModal({ title: 'Điều kiện ' + (i + 1), row: q.conds[i], fields: [{ k: 'text', label: 'Điều kiện', type: 'textarea', req: true }, { k: 'note', label: 'Ghi chú / bằng chứng', type: 'textarea' }],
      onSave: v => { const c = q.conds.slice(); c[i] = Object.assign({}, c[i], v); return put({ conds: c }); } }); });
    const msForm = i => { const x = i == null ? {} : q.miles[i];
      formModal({ title: i == null ? 'Thêm mốc' : 'Mốc tiến độ', row: x, fields: [{ k: 'text', label: 'Mốc', req: true, type: 'textarea' }, { k: 'due', label: 'Hạn kế hoạch', type: 'date', half: true }, { k: 'done', label: 'Ngày xong', type: 'date', half: true }, { k: 'note', label: 'Ghi chú' }],
        onDelete: i == null ? null : () => put({ miles: q.miles.filter((_, j) => j !== i) }),
        onSave: v => { const arr = (q.miles || []).slice(); if (i == null) arr.push(v); else arr[i] = Object.assign({}, x, v); arr.sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9'))); return put({ miles: arr }); } }); };
    $$('[data-ms]').forEach(e => e.onclick = () => msForm(+e.dataset.ms)); $('#nqAddM').onclick = () => msForm(null);
  },

  /* ---------- Kế hoạch 20 năm ---------- */
  p20() {
    const p = setting('plan20'), box = $('#ltBody');
    if (!p) { box.innerHTML = '<div class="card">' + empty('Chưa có kế hoạch 20 năm. Nạp từ file Excel (dưới cùng).') + '</div>'; return; }
    const cy = new Date().getFullYear(), m = fmModel(), R = m ? new Map(fmCompute(m).rows.map(r => [r.y, r])) : new Map(), cols = p.cols || [];
    LTS.p20y = LTS.p20y || cy;
    const years = Object.keys(p.rows || {}).map(Number).sort();
    let h = '<div class="card"><h2>Tầm nhìn</h2><p>' + esc(p.vision || '') + '</p>' + (p.values ? '<p class="small"><b>Giá trị không đánh đổi:</b> ' + esc(p.values) + '</p>' : '') + (p.pillars ? '<p class="small"><b>Trụ cột:</b> ' + esc(p.pillars) + '</p>' : '') + '<button class="btn sm" id="p20V">Sửa</button></div>';
    h += '<div class="chips" style="flex-wrap:wrap">' + years.map(y => '<span class="chip sm' + (y === LTS.p20y ? ' on' : '') + (y < cy ? ' past' : '') + '" data-py="' + y + '">' + y + '</span>').join('') + '</div>';
    const y = LTS.p20y, row = (p.rows || {})[y] || [], r = R.get(y);
    h += '<div class="card"><div class="row"><h2 class="grow">Năm ' + y + (y === cy ? ' (năm nay)' : '') + '</h2><button class="btn sm" id="p20E">Sửa</button></div>' +
      cols.map((c, j) => row[j] ? '<div class="list-i"><div class="m"><div class="small mute">' + esc(c) + '</div>' + esc(row[j]) + '</div></div>' : '').join('') +
      (r ? '<div class="kpis">' + kpi('Tổng thu (mô hình)', trS(r.thu) + ' tr') + kpi('Tổng dư nợ', trS(r.debt) + ' tr', r.debt ? '' : 'good') + kpi('TS thanh khoản', trS(r.liquid) + ' tr') + kpi('TS ròng', trS(r.net) + ' tr') + kpi('Kiểm tra mô hình', CHK_L[r.check], r.check) + '</div>' : '') +
      (y <= cy ? (() => { const a = yearActual(y); return a.n ? '<div class="small mute">Thực tế ' + y + (y === cy ? ' đến nay' : '') + ': thu ' + trS(a.thu) + ' tr · chi ' + trS(a.chi) + ' tr · tích lũy ' + trS(a.tl) + ' tr</div>' : ''; })() : '') + '</div>';
    box.innerHTML = h;
    $$('[data-py]').forEach(c => c.onclick = () => { LTS.p20y = +c.dataset.py; this.p20(); });
    const put = async patch => { await saveSetting('plan20', Object.assign({}, setting('plan20'), patch)); this.p20(); };
    $('#p20V').onclick = () => formModal({ title: 'Tầm nhìn', row: p, fields: [{ k: 'vision', label: 'Tầm nhìn', type: 'textarea' }, { k: 'values', label: 'Giá trị không đánh đổi', type: 'textarea' }, { k: 'pillars', label: 'Trụ cột', type: 'textarea' }], onSave: v => put(v) });
    $('#p20E').onclick = () => formModal({ title: 'Kế hoạch năm ' + y, row: Object.fromEntries(cols.map((c, j) => ['c' + j, row[j] || ''])), fields: cols.map((c, j) => ({ k: 'c' + j, label: c, type: 'textarea' })),
      onSave: v => { const rows = Object.assign({}, p.rows); rows[y] = cols.map((c, j) => v['c' + j] || ''); return put({ rows }); } });
  },

  /* ---------- Bánh xe cuộc đời (RA_SOAT phần B) ---------- */
  wheel() {
    const w = setting('life_wheel') || { areas: [], scores: {} }, box = $('#ltBody');
    const d = new Date(), curQ = 'Q' + (Math.floor(d.getMonth() / 3) + 1) + '/' + d.getFullYear();
    const qKey = q => { const m = /^Q(\d)\/(\d{4})$/.exec(q); return m ? +m[2] * 10 + +m[1] : 0; };
    const qs = [...new Set(Object.keys(w.scores || {}).concat([curQ]))].sort((a, b) => qKey(a) - qKey(b));
    const last = [...qs].reverse().find(q => w.scores[q] && Object.keys(w.scores[q]).length);
    const avg = q => { const v = (w.areas || []).map(a => (w.scores[q] || {})[a.name]).filter(x => x != null); return v.length ? sum(v) / v.length : null; };
    let h = '';
    if (w.areas.length) {
      const N = w.areas.length, cx = 160, cy = 150, R = 110, pt = (i, v) => { const an = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + R * v / 10 * Math.cos(an), cy + R * v / 10 * Math.sin(an)]; };
      let g = ''; [2, 4, 6, 8, 10].forEach(k => g += '<polygon points="' + w.areas.map((_, i) => pt(i, k).join(',')).join(' ') + '" class="grid" fill="none"/>');
      w.areas.forEach((a, i) => { const [x, y] = pt(i, 11.6); g += '<line x1="' + cx + '" y1="' + cy + '" x2="' + pt(i, 10)[0] + '" y2="' + pt(i, 10)[1] + '" class="grid"/><text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" class="axis">' + esc(a.name.length > 14 ? a.name.slice(0, 13) + '…' : a.name) + '</text>'; });
      const poly = (vals, col, dash) => '<polygon points="' + vals.map((v, i) => pt(i, v || 0).join(',')).join(' ') + '" fill="' + (dash ? 'none' : col) + '" fill-opacity=".22" stroke="' + col + '" stroke-width="2"' + (dash ? ' stroke-dasharray="5 4"' : '') + '/>';
      g += poly(w.areas.map(a => a.target || 0), 'var(--c3)', true);
      const prevQ = last && qs[qs.indexOf(last) - 1];
      if (prevQ && w.scores[prevQ]) g += poly(w.areas.map(a => w.scores[prevQ][a.name]), 'var(--mute)', true);
      if (last) g += poly(w.areas.map(a => w.scores[last][a.name]), 'var(--pri)');
      h += '<div class="card"><h2>Bánh xe cuộc đời ' + (last || '') + ' · điểm TB ' + (last ? fmtD(avg(last), 1) : '–') + '</h2><div class="chart"><svg viewBox="0 0 320 300" style="max-width:420px;margin:auto;display:block">' + g + '</svg><div class="legend"><span><i style="background:var(--pri)"></i>' + (last || 'Quý này') + '</span>' + (prevQ ? '<span><i style="background:var(--mute)"></i>' + prevQ + '</span>' : '') + '<span><i style="background:var(--c3)"></i>Mục tiêu</span></div></div></div>';
      h += '<div class="card"><h2>Điểm theo quý (1–10)</h2><div style="overflow-x:auto"><table class="tbl"><tr><th>Lĩnh vực</th>' + qs.map(q => '<th class="link" data-q="' + q + '">' + q + '</th>').join('') + '<th>Xu hướng</th><th>Mục tiêu</th></tr>' +
        w.areas.map(a => { const v = qs.map(q => (w.scores[q] || {})[a.name]), f = v.find(x => x != null), l = [...v].reverse().find(x => x != null), n = v.filter(x => x != null).length;
          const tr = n < 2 ? '' : l > f ? '<span class="good">▲ Tăng</span>' : l < f ? '<span class="bad">▼ Giảm</span>' : '= Giữ';
          return '<tr><td>' + esc(a.name) + '</td>' + v.map(x => '<td class="r ' + (x != null && a.target && x < a.target - 1 ? 'warn' : '') + '">' + (x == null ? '' : fmtD(x, 1)) + '</td>').join('') + '<td>' + tr + '</td><td class="r">' + (a.target || '') + '</td></tr>'; }).join('') +
        '<tr><td><b>ĐIỂM TRUNG BÌNH</b></td>' + qs.map(q => { const v = avg(q); return '<td class="r"><b>' + (v == null ? '' : fmtD(v, 1)) + '</b></td>'; }).join('') + '<td></td><td></td></tr></table></div><div class="small mute">Bấm tên quý để chấm/sửa điểm quý đó.</div></div>';
    } else h += '<div class="card">' + empty('Chưa có lĩnh vực. Nạp từ file Excel (dưới cùng) hoặc thêm lĩnh vực.') + '</div>';
    h += '<div class="row" style="gap:8px"><button class="btn grow primary" id="whS">Chấm điểm ' + curQ + '</button><button class="btn grow" id="whA">Lĩnh vực & mục tiêu</button></div>';
    box.innerHTML = h;
    const put = async patch => { await saveSetting('life_wheel', Object.assign({ areas: [], scores: {} }, setting('life_wheel'), patch)); this.wheel(); };
    const scoreForm = q => formModal({ title: 'Chấm điểm ' + q + ' (1–10)', row: Object.fromEntries(w.areas.map((a, i) => ['a' + i, (w.scores[q] || {})[a.name]])),
      fields: w.areas.map((a, i) => ({ k: 'a' + i, label: a.name + (a.target ? ' (mục tiêu ' + a.target + ')' : ''), type: 'number', half: true })),
      onSave: v => { for (const k in v) if (v[k] != null && (v[k] < 0 || v[k] > 10)) return 'Điểm từ 0 đến 10.'; const sc = Object.assign({}, w.scores), o = {}; w.areas.forEach((a, i) => { if (v['a' + i] != null) o[a.name] = v['a' + i]; }); if (Object.keys(o).length) sc[q] = o; else delete sc[q]; return put({ scores: sc }); } });
    $('#whS').onclick = () => w.areas.length ? scoreForm(curQ) : toast('Thêm lĩnh vực trước');
    $$('[data-q]').forEach(e => e.onclick = () => scoreForm(e.dataset.q));
    $('#whA').onclick = () => formModal({ title: 'Lĩnh vực & mục tiêu', row: { list: w.areas.map(a => a.name + (a.target ? ' = ' + a.target : '')).join('\n') },
      fields: [{ k: 'list', label: 'Mỗi dòng: "Lĩnh vực = điểm mục tiêu"', type: 'lines', rows: 10 }],
      onSave: v => put({ areas: (v.list || []).map(s => { const m = s.split('='); return { name: m[0].trim(), target: m[1] ? +m[1].trim() || null : null }; }).filter(a => a.name) }) });
  }
};

/* =====================================================================
   CHỈ SỐ & MỤC TIÊU (DASHBOARD 3.8): 9 nhóm, điểm sức khỏe tổng thể
   ===================================================================== */
function kpiSections(ym) {
  const T = ltTargets(), s = summarize(monthTx(ym)), bt = budgetTotals(ym), mp = byId('monthly_plans', ym) || {}, today = todayStr();
  const isNow = ym === ymNow(), secs = [];
  const it = (label, value, target, sev, st, pct) => ({ label, value, target, sev, st, pct });
  const noData = !s.thu && !s.chi;
  // 1. Tài chính tháng
  const fundFrom = sum(s.chiTx.filter(t => { const c = catOf(t); return c.fund_code && D.funds.some(f => f.code === c.fund_code && f.active); }), t => +t.amount);
  const alloc = sum(D.funds.filter(f => f.active), f => fundAllocMonth(f, ym)), smooth = s.chi - fundFrom + alloc;
  const buyFx = sum(monthTx(ym).filter(t => loaiOf(t) === 'Vàng – ngoại tệ' && /mua/i.test(catOf(t).name || '')), t => +t.amount) - sum(monthTx(ym).filter(t => loaiOf(t) === 'Vàng – ngoại tệ' && /bán/i.test(catOf(t).name || '')), t => +t.amount);
  const tlRate = s.thu ? (s.tl + buyFx) / s.thu : null, surRate = s.thu ? (s.thu - smooth) / s.thu : null;
  const habitCap = sum(D.categories.filter(c => c.habit_cost && c.loai === 'Chi'), c => budgetOf(c.id, ym) || 0);
  const flow = s.thu - s.chi - s.tl - buyFx;
  const f1 = [
    it('Tổng thu', fmt(s.thu), bt.Thu ? fmt(bt.Thu) : '', noData ? null : !bt.Thu || s.thu >= bt.Thu ? 'ok' : 'warn', noData ? 'Chưa có số liệu' : !bt.Thu || s.thu >= bt.Thu ? '✔ Đạt kế hoạch' : '⚠ Thấp hơn kế hoạch', bt.Thu ? s.thu / bt.Thu : null),
    it('Tổng chi tiêu (thực tế)', fmt(s.chi), bt.Chi ? fmt(bt.Chi) : '', noData ? null : !bt.Chi || s.chi <= bt.Chi ? 'ok' : 'warn', noData ? '' : !bt.Chi || s.chi <= bt.Chi ? '✔ Trong ngân sách' : '⚠ Vượt ' + fmt(s.chi - bt.Chi), bt.Chi ? s.chi / bt.Chi : null),
    it('Chi tiêu đã san đều (sau quỹ dự chi)', fmt(smooth), bt.Chi ? fmt(bt.Chi) : '', noData ? null : !bt.Chi || smooth <= bt.Chi ? 'ok' : 'warn', noData ? '' : !bt.Chi || smooth <= bt.Chi ? '✔ Trong ngân sách' : '⚠ Vượt ' + fmt(smooth - bt.Chi), bt.Chi ? smooth / bt.Chi : null),
    it('Tích lũy (trả nợ + quỹ + đầu tư + mua ròng vàng/NT)', fmt(s.tl + buyFx), mp.saving_target ? fmt(mp.saving_target) : '', noData || !mp.saving_target ? null : s.tl + buyFx >= mp.saving_target ? 'ok' : 'warn', noData ? '' : !mp.saving_target ? 'Chưa đặt mục tiêu tháng' : s.tl + buyFx >= mp.saving_target ? '✔ Đạt mục tiêu' : '⚠ Thiếu ' + fmt(mp.saving_target - s.tl - buyFx), mp.saving_target ? (s.tl + buyFx) / mp.saving_target : null),
    it('Tỷ lệ tích lũy', tlRate == null ? '–' : pctS(tlRate), '≥ ' + pctS(T.saving_rate), tlRate == null ? null : tlRate >= T.saving_rate ? 'ok' : 'warn', tlRate == null ? '' : tlRate >= T.saving_rate ? '✔ Đạt' : '⚠ Dưới mục tiêu', tlRate == null ? null : tlRate / T.saving_rate),
    it('Tỷ lệ thặng dư sau trích quỹ dự chi', surRate == null ? '–' : pctS(surRate), '≥ ' + pctS(T.surplus_rate), surRate == null ? null : surRate >= T.surplus_rate ? 'ok' : 'warn', surRate == null ? '' : surRate >= T.surplus_rate ? '✔ Đạt' : '⚠ Dưới mục tiêu', surRate == null ? null : surRate / T.surplus_rate),
    it('Chi "thói quen cần giảm"', fmt(s.habit), habitCap ? '≤ ' + fmt(habitCap) : '', noData ? null : !habitCap || s.habit <= habitCap ? 'ok' : 'warn', noData ? '' : !habitCap || s.habit <= habitCap ? '✔ Trong mức' : '⚠ Vượt ' + fmt(s.habit - habitCap), null),
    it('Dòng tiền thuần (≈ thay đổi số dư tiền)', fmt(flow), '', noData ? null : flow >= 0 ? 'ok' : 'warn', noData ? '' : flow >= 0 ? '✔ Dương' : '⚠ Âm – tiền đang giảm', null)
  ];
  secs.push({ n: 1, t: 'Tài chính tháng', ic: 'money', go: 'report', items: f1 });
  // 2. Tài sản – nợ
  const bm = [...new Set(D.balances.filter(b => b.month.slice(0, 7) <= ym).map(b => b.month.slice(0, 7)))].sort().pop();
  const f2 = [];
  if (bm) {
    const nw = netWorth(bm), prevM = [...new Set(D.balances.filter(b => b.month.slice(0, 7) < bm).map(b => b.month.slice(0, 7)))].sort().pop(), pn = prevM ? netWorth(prevM) : null;
    f2.push(it('Tài sản ròng', fmt(nw.net), pn ? 'tháng trước ' + fmtS(pn.net) : '', isNow && bm === ym ? 'warn' : !pn || nw.net >= pn.net ? 'ok' : 'warn', (bm !== ym ? 'Số dư cuối ' + bm.slice(5) + '/' + bm.slice(0, 4) + ' · ' : '') + (pn ? (nw.net >= pn.net ? '▲ +' : '▼ ') + fmtS(nw.net - pn.net) : ''), null));
    const T1 = D.savings.find(x => x.kind === 'debt' && x.active !== false && +x.debt_opening > 0), paid = T1 ? 1 - savingStatus(T1, bm).debt / +T1.debt_opening : null;
    f2.push(it('Tổng nợ', fmt(nw.debt), T1 ? 'Nợ ' + (T1.name || T1.code) : '', null, paid != null ? 'Đã trả ' + pctS(paid) : '', paid));
    f2.push(it('Tài sản tài chính (tiền, CK, vàng/NT, phải thu)', fmt(nw.g.liquid + nw.g.receivable), '', null, '', null));
    const res = D.savings.filter(x => x.active !== false && x.kind !== 'debt' && /dự phòng/i.test(x.name || '')), resV = sum(res, x => savingStatus(x, bm).balance);
    const ess = [1, 2, 3].map(k => sum(monthTx(addMonth(ym, -k)).filter(t => loaiOf(t) === 'Chi' && /thiết yếu|con cái|sức khỏe/i.test(catOf(t).nhom || '')), t => +t.amount)).filter(Boolean), essAvg = ess.length ? sum(ess) / ess.length : 0;
    const mo = essAvg ? resV / essAvg : null;
    f2.push(it('Quỹ dự phòng đủ bao nhiêu tháng chi thiết yếu', mo == null ? '–' : fmtD(mo, 1) + ' tháng', '≥ ' + T.reserve_months + ' tháng', !res.length ? null : mo >= T.reserve_months ? 'ok' : 'warn', !res.length ? 'Chưa có quỹ tên "dự phòng"' : mo >= T.reserve_months ? '✔ Đủ' : '⚠ Chưa đủ ' + fmtD(T.reserve_months - (mo || 0), 1) + ' tháng', mo == null ? null : mo / T.reserve_months));
    const locked = sum(D.savings.filter(x => x.active !== false && x.kind !== 'debt'), x => savingStatus(x, bm).balance) + sum(D.funds.filter(f => f.active), f => fundStatus(f, bm).balance);
    const op = nw.g.liquid - locked;
    f2.push(it('Tiền hoạt động còn lại (sau khi trừ các quỹ)', fmt(op), '', op >= 0 ? 'ok' : 'bad', op >= 0 ? '✔ Dương' : '✘ Âm – đang tiêu vào tiền của quỹ', null));
  } else f2.push(it('Số dư tài sản – nợ', '–', '', 'warn', '⚠ Chưa nhập số dư tháng nào', null));
  secs.push({ n: 2, t: 'Tài sản – nợ', ic: 'money', go: 'finance', items: f2 });
  // 3. Quỹ dự chi
  const fs = D.funds.filter(f => f.active).map(f => ({ f, st: fundStatus(f) }));
  const neg = fs.filter(x => x.st.balance < 0), nx = fs.filter(x => x.st.next).sort((a, b) => a.st.next.next.localeCompare(b.st.next.next))[0];
  const f3 = [it('Tổng số dư các quỹ hiện tại', fmt(sum(fs, x => x.st.balance)), 'Trích ' + fmt(fundMonthlyTransfer(ym)) + ' đ/tháng', !fs.length ? null : neg.length ? 'warn' : 'ok', !fs.length ? 'Chưa có quỹ' : neg.length ? '⚠ ' + neg.length + ' quỹ âm' : '✔ Tất cả quỹ đủ', null)];
  if (nx) { const k = Core.diffDays(today, nx.st.next.next); f3.push(it('Khoản chi lớn sắp tới', dFull(nx.st.next.next), nx.st.next.e.title + ' · ' + fmtS(nx.st.next.e.amount), nx.st.next.e.amount > nx.st.balance ? 'warn' : 'ok', (k >= 0 ? 'Còn ' + k + ' ngày' : 'Đã qua') + (nx.st.next.e.amount > nx.st.balance ? ' · ⚠ quỹ còn ' + fmtS(nx.st.balance) : ' · ✔ quỹ đủ'), null)); }
  if (isNow && fundsCfg().asset_id) { const need = fundMonthlyTransfer(ym), done = fundTransferred(ym); f3.push(it('Đã chuyển tiền quỹ tháng này', fmt(done), fmt(need), done >= need - 1000 ? 'ok' : 'warn', done >= need - 1000 ? '✔ Đủ' : '⚠ Còn ' + fmt(need - done), need ? done / need : null)); }
  secs.push({ n: 3, t: 'Quỹ dự chi', ic: 'money', go: 'finance', items: f3 });
  // 4. Công nợ & tạm ứng
  const lo = D.loans.filter(l => l.kind === 'loan' && l.status !== 'closed').map(l => ({ l, st: loanStatus(l) })).filter(x => x.st.remaining > 0);
  const od = lo.filter(x => x.st.overdue), nd = lo.filter(x => x.l.due_date).sort((a, b) => a.l.due_date.localeCompare(b.l.due_date))[0];
  const ad = D.loans.filter(l => l.kind === 'advance' && l.status !== 'closed').map(l => ({ l, st: loanStatus(l) })), adOpen = ad.filter(x => !x.st.settled);
  const f4 = [it('Cho vay – tổng còn phải thu', fmt(sum(lo, x => x.st.remaining)), lo.length + ' khoản đang mở', !lo.length ? null : od.length ? 'bad' : 'ok', od.length ? '✘ ' + od.length + ' khoản quá hạn (' + fmtS(sum(od, x => x.st.remaining)) + ')' : lo.length ? '✔ Không quá hạn' : '', null)];
  if (nd) { const k = Core.diffDays(today, nd.l.due_date); f4.push(it('Khoản phải thu đến hạn gần nhất', dFull(nd.l.due_date), nd.l.code + ' · ' + (nd.l.counterparty || ''), k < 0 ? 'bad' : k <= 14 ? 'warn' : 'ok', k < 0 ? 'Quá ' + -k + ' ngày' : 'Còn ' + k + ' ngày', null)); }
  f4.push(it('Tạm ứng công tác: chênh lệch ròng (+ phải thu / − phải trả)', fmt(sum(ad, x => x.st.diff)), adOpen.length + ' chuyến chưa quyết toán', !ad.length ? null : ad.some(x => x.st.overdue) ? 'bad' : adOpen.length ? 'warn' : 'ok', ad.some(x => x.st.overdue) ? '✘ ' + ad.filter(x => x.st.overdue).length + ' chuyến quá hạn nộp' : adOpen.length ? '⚠ Chờ quyết toán' : ad.length ? '✔ Đã quyết toán' : '', null));
  secs.push({ n: 4, t: 'Công nợ phải thu & tạm ứng', ic: 'money', go: 'finance', items: f4 });
  // 5. Vàng & ngoại tệ
  const hv = holdingsValue(), gl = hv.gold + hv.fx - hv.cost;
  const f5 = [];
  if (D.holdings.some(h => !h.sold)) {
    const nwv = bm ? netWorth(bm) : null, share = nwv && nwv.assets ? (hv.gold + hv.fx) / nwv.assets : null, cap = +setting('fx_cap', 0.2) || 0.2;
    const old = D.price_codes.filter(c => D.holdings.some(h => !h.sold && h.code === c.code)).filter(c => { const p = IDX.priceLatest && IDX.priceLatest.get(c.code); return !p || Core.diffDays(p.day, today) > 7; });
    f5.push(it('Giá trị vàng (giá mua vào)', fmt(hv.gold), '', null, '', null), it('Giá trị ngoại tệ (quy đổi VNĐ)', fmt(hv.fx), '', null, '', null),
      it('Lãi/(lỗ) chưa thực hiện', fmt(gl), 'So với giá vốn ' + fmtS(hv.cost), gl < 0 ? 'warn' : 'ok', gl < 0 ? '⚠ Đang lỗ' : '✔ Có lãi/hòa vốn', null));
    if (share != null) f5.push(it('Tỷ trọng vàng + ngoại tệ / tổng tài sản', pctS(share), 'Ngưỡng ' + pctS(cap), share > cap ? 'warn' : 'ok', share > cap ? '⚠ Vượt ngưỡng' : '✔ Trong ngưỡng', share / cap));
    f5.push(it('Cập nhật giá', old.length ? old.map(c => c.code).join(', ') : 'Đủ', '≤ 7 ngày', old.length ? 'warn' : 'ok', old.length ? '⚠ Quá 7 ngày chưa cập nhật' : '✔ Giá mới', null));
  } else f5.push(it('Vàng & ngoại tệ', 'Chưa nắm giữ', '', null, '', null));
  secs.push({ n: 5, t: 'Vàng & ngoại tệ', ic: 'money', go: 'finance', items: f5 });
  // 6. Hành động & thói quen
  const acts = D.items.filter(i => i.kind === 'action'), actDone = acts.filter(i => !itemOpen(i)).length, actOver = acts.filter(i => itemOpen(i) && i.due_date && i.due_date < today).length;
  const a = ym + '-01', b = ym + '-' + pad(dimYm(ym)), cut = isNow ? today : b;
  const dueM = D.items.filter(i => i.kind !== 'milestone').flatMap(i => i.repeat === 'none' ? (i.due_date && i.due_date >= a && i.due_date <= cut ? [[i, i.due_date]] : []) : Core.occurrences(i, a, cut, 400).map(d => [i, d]));
  const dueDone = dueM.filter(([i, d]) => i.repeat === 'none' ? !itemOpen(i) : occState(i, d) === 'done').length, dueRate = dueM.length ? dueDone / dueM.length : null;
  const hb = habitMonthStats(ym), cig = metricAvg('cigarettes', a, cut);
  const f6 = [it('Việc trong kế hoạch: đã xong / tổng', actDone + ' / ' + acts.length, acts.length ? pctS(actDone / acts.length) : '', !acts.length ? null : actOver ? 'bad' : 'ok', actOver ? '✘ ' + actOver + ' việc QUÁ HẠN' : acts.length ? '✔ Không có việc quá hạn' : '', acts.length ? actDone / acts.length : null),
    it('% việc đến hạn trong tháng đã xong', dueRate == null ? '–' : pctS(dueRate), '≥ ' + pctS(T.done_rate), dueRate == null ? null : dueRate >= T.done_rate ? 'ok' : 'warn', dueRate == null ? '' : (dueRate >= T.done_rate ? '✔ Đạt' : '⚠ Chưa đạt') + ' (' + dueDone + '/' + dueM.length + ')', dueRate == null ? null : dueRate / T.done_rate),
    it('% thói quen đạt mục tiêu (tháng)', hb.n ? pctS(hb.avg) : '–', '≥ ' + pctS(T.habit_rate), !hb.n ? null : hb.avg >= T.habit_rate ? 'ok' : 'warn', !hb.n ? '' : hb.avg >= T.habit_rate ? '✔ Đạt' : '⚠ Chưa đạt', hb.n ? hb.avg / T.habit_rate : null),
    it('Điếu thuốc trung bình/ngày', cig ? fmtD(cig.avg, 1) : '–', '≤ ' + T.cigarettes, !cig ? null : cig.avg <= T.cigarettes ? 'ok' : 'warn', !cig ? 'Chưa ghi' : cig.avg <= T.cigarettes ? '✔ Không hút' : '⚠ Còn hút', null)];
  secs.push({ n: 6, t: 'Hành động & thói quen', ic: 'habit', go: 'habits', items: f6 });
  // 7. Mục tiêu 20 năm & nhà quê
  const m = fmModel(), f7 = [];
  if (m) {
    const R = fmCompute(m), sm = R.sum, tg = num0(m.a.liquid_target);
    f7.push(it('Kịch bản đang dùng trong mô hình', KB_L[m.scenario || 1], '', null, '', null),
      it('TS thanh khoản năm ' + (LT_Y0 + LT_N - 1) + ' (dự phóng)', trS(sm.last.liquid) + ' tr', trS(tg) + ' tr', sm.ok ? 'ok' : 'warn', sm.ok ? '✔ Đạt mục tiêu' : '⚠ Thiếu ' + trS(tg - sm.last.liquid) + ' tr', sm.last.liquid / tg),
      it('Năm chạm mục tiêu thanh khoản', sm.reach || '–', '2046', sm.reach && sm.reach <= 2046 ? 'ok' : 'warn', sm.reach ? (sm.reach <= 2046 ? '✔ Đúng/sớm lộ trình' : '⚠ Chậm') : '⚠ Chưa chạm trong 20 năm', null),
      it('Năm hết toàn bộ nợ (gồm vay nhà quê)', sm.free || '–', '2033', sm.free && sm.free <= 2033 ? 'ok' : 'warn', sm.free ? (sm.free <= 2033 ? '✔ Đúng lộ trình' : '⚠ Chậm') : '⚠ Chưa hết nợ', null),
      it('TS thanh khoản thấp nhất (năm xây nhà)', trS(sm.minL.liquid) + ' tr', '≥ ' + trS(T.liquid_min) + ' tr', sm.minL.liquid < 0 ? 'bad' : sm.minL.liquid < T.liquid_min ? 'warn' : 'ok', (sm.minL.liquid < 0 ? '✘ Có năm THIẾU TIỀN' : sm.minL.liquid < T.liquid_min ? '⚠ Mỏng' : '✔ An toàn') + ' · năm ' + sm.minL.y, null));
  } else f7.push(it('Mô hình tài chính 20 năm', 'Chưa có', '', 'warn', '⚠ Nạp ở Kế hoạch dài hạn', null));
  const q = setting('nha_que');
  if (q) {
    const tS = sum(q.lines || [], l => nqSpent(l.code)), tB = sum(q.lines || [], l => +l.budget || 0), okN = (q.conds || []).filter(c => /^có$/i.test(c.ok)).length, late = (q.miles || []).filter(x => !x.done && x.due && x.due < today).length;
    f7.push(it('Nhà quê: thực chi lũy kế / dự toán', trS(tS) + ' / ' + trS(tB) + ' tr', '', null, tS ? pctS(tB ? tS / tB : 0) + ' giá trị' : 'Chưa khởi động chi', tB ? tS / tB : null),
      it('Nhà quê: 7 điều kiện khởi công GĐ1', okN + '/' + (q.conds || []).length, 'Chấm trước 30/06/2030', null, okN === (q.conds || []).length ? '✔ Đủ điều kiện' : '⚠ Chưa đủ', null),
      it('Nhà quê: mốc tiến độ trễ hạn', late, '0', late ? 'bad' : 'ok', late ? '✘ Có mốc trễ' : '✔ Không trễ', null));
  }
  secs.push({ n: 7, t: 'Mục tiêu 20 năm & nhà quê', ic: 'plan', go: 'longterm', items: f7 });
  // 8. Lịch sắp tới
  const ms = D.items.filter(i => i.kind === 'milestone' && itemOpen(i)).map(i => ({ i, d: currentOcc(i, today) })).filter(x => x.d && x.d >= today && !occState(x.i, x.d)).sort((x, y) => x.d.localeCompare(y.d));
  const gio = ms.find(x => /giỗ/i.test(x.i.title));
  const f8 = ms.slice(0, 6).map(x => { const k = Core.diffDays(today, x.d); return it(x.i.title, dFull(x.d), x.i.list || '', k <= 3 ? 'warn' : null, k === 0 ? 'Hôm nay' : 'Còn ' + k + ' ngày', null); });
  if (gio && !ms.slice(0, 6).includes(gio)) f8.push(it('Ngày giỗ gần nhất: ' + gio.i.title, dFull(gio.d), '', null, 'Còn ' + Core.diffDays(today, gio.d) + ' ngày', null));
  secs.push({ n: 8, t: 'Lịch sắp tới', ic: 'cal', go: 'todo', items: f8.length ? f8 : [it('Không có mốc sắp tới', '', '', null, '', null)], cal: true });
  // 9. Cảnh báo tổng hợp
  const al = Views.home.alertLists(ym);
  secs.push({ n: 9, t: 'Cảnh báo tổng hợp', ic: 'warn', go: 'home', items: al.red.map(([t, g]) => Object.assign(it(t, '', '', 'bad', '✘', null), { go: g })).concat(al.yel.map(([t, g]) => Object.assign(it(t, '', '', 'warn', '⚠', null), { go: g }))), alerts: true });
  return secs;
}
Views.kpis = {
  title: 'Chỉ số & mục tiêu', parent: 'more', keepScroll: true,
  render() {
    const ym = LTS.kpiM, secs = kpiSections(ym);
    const all = secs.flatMap(s => s.items.filter(x => x.sev).map(x => Object.assign({ sec: s }, x)));
    const ok = all.filter(x => x.sev === 'ok').length, warn = all.filter(x => x.sev === 'warn'), bad = all.filter(x => x.sev === 'bad');
    const score = all.length ? Math.round((ok + warn.length * .5) / all.length * 100) : 100;
    const col = score >= 80 ? 'var(--good)' : score >= 55 ? 'var(--c3)' : 'var(--bad)', Cc = 2 * Math.PI * 40;
    let h = monthNav(ym) + '<div class="card hero-k"><div class="row" style="gap:16px;align-items:center"><div class="ring"><svg viewBox="0 0 96 96" width="104" height="104"><circle cx="48" cy="48" r="40" stroke="var(--line)" stroke-width="10" fill="none"/><circle cx="48" cy="48" r="40" stroke="' + col + '" stroke-width="10" fill="none" stroke-linecap="round" transform="rotate(-90 48 48)" stroke-dasharray="' + (Cc * score / 100).toFixed(1) + ' ' + Cc.toFixed(1) + '"/><text x="48" y="52" text-anchor="middle" style="font-size:24px;font-weight:700;fill:var(--text)">' + score + '</text><text x="48" y="68" text-anchor="middle" style="font-size:8px;fill:var(--mute)">điểm sức khỏe</text></svg></div>' +
      '<div class="grow"><b>' + ymLabel(ym) + '</b><div class="small mute">' + all.length + ' chỉ số được đánh giá tự động</div><div class="row small" style="gap:12px;margin-top:6px"><span class="bad">● ' + bad.length + ' cần xử lý</span><span class="warn">● ' + warn.length + ' cần chú ý</span><span class="good">● ' + ok + ' đạt</span></div>' +
      '<div class="small mute" style="margin-top:4px">Điểm = (đạt + ½ cần chú ý) ÷ tổng chỉ số có đánh giá.</div></div></div></div>';
    // thẻ KPI chính: 3 chỉ số tài chính tháng + 2 tài sản + 2 mục tiêu dài hạn
    const pick = [[1, [0, 1, 4]], [2, [0, 3]], [7, [1, 4]]].flatMap(([n, ix]) => { const s = secs.find(x => x.n === n); return ix.map(i => s && s.items[i]).filter(x => x && x.sev !== undefined && x.value !== '–'); });
    h += '<div class="kpis">' + pick.map(x => '<div class="kpi"><small>' + esc(x.label) + '</small><b class="' + (x.sev === 'bad' ? 'bad' : x.sev === 'warn' ? 'warn' : x.sev === 'ok' ? 'good' : '') + '">' + esc(String(x.value)) + '</b>' + (x.target ? '<span class="small mute">Mục tiêu: ' + esc(String(x.target)) + '</span>' : '') +
      (x.pct != null ? bar(Math.min(1, x.pct), x.sev === 'ok' ? 'good' : x.sev === 'bad' ? 'over' : 'near') + '<span class="small mute">' + Math.round(x.pct * 100) + '% mục tiêu</span>' : '') + '</div>').join('') + '</div>';
    h += secs.map(s => '<div class="card"><div class="row"><h2 class="grow">' + ic(s.ic) + ' ' + s.n + '. ' + esc(s.t) + '</h2>' + (s.go ? '<button class="btn sm" data-go="' + s.go + '">Mở ›</button>' : '') + '</div>' +
      (s.alerts && !s.items.length ? '<div class="good">✔ Mọi chỉ số đều ổn – không có cảnh báo nào.</div>' : '') +
      s.items.map(x => '<div class="kpi-r' + (x.go ? ' link" data-go="' + x.go : '') + '"><div class="m">' + esc(x.label) + (x.target && !s.alerts ? '<div class="small mute">' + (s.cal ? '' : 'Mục tiêu: ') + esc(String(x.target)) + '</div>' : '') + '</div>' +
        (s.alerts ? '' : '<b class="v">' + esc(String(x.value)) + '</b>') + '<span class="st ' + (x.sev === 'bad' ? 'bad' : x.sev === 'warn' ? 'warn' : x.sev === 'ok' ? 'good' : 'mute') + '">' + esc(x.st || '') + '</span></div>').join('') + '</div>').join('');
    h += '<button class="btn block" id="tgEdit">Sửa mục tiêu tháng</button>';
    $('#view').innerHTML = h;
    bindMonth(k => { LTS.kpiM = addMonth(LTS.kpiM, k); this.render(); });
    $$('#view [data-go]').forEach(b => b.onclick = () => App.go(b.dataset.go));
    $('#tgEdit').onclick = () => targetsForm(() => this.render());
  }
};
