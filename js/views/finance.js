/* =====================================================================
   TÀI CHÍNH: ngân sách theo kỳ, hạng mục, tài khoản, tài sản – nợ,
   quỹ dự chi, cho vay, tạm ứng công tác, vàng – ngoại tệ, bảo hiểm
   ===================================================================== */
const FnS = { sub: '', month: ymNow(), nwMonth: addMonth(ymNow(), -1) };
const FIN = [
  ['budget', 'Ngân sách theo kỳ', 'Mỗi mức ngân sách có "áp dụng từ tháng" – sửa không làm đổi đánh giá tháng cũ'],
  ['cats', 'Hạng mục thu – chi', 'Loại, nhóm, quỹ dự chi, thói quen cần giảm'],
  ['accounts', 'Tài khoản / ví', 'Ngân hàng, thẻ tín dụng, tiền mặt'],
  ['networth', 'Tài sản – nợ', 'Số dư cuối tháng, tài sản ròng, thay đổi theo tháng'],
  ['funds', 'Quỹ dự chi', 'San đều khoản chi lớn: tài khoản giữ tiền, chuyển hằng tháng, số dư từng quỹ'],
  ['savings', 'Quỹ tích lũy', 'Để dành du học, dự phòng, trả nợ: đang có, mục tiêu, nợ còn lại'],
  ['loans', 'Cho vay', 'Gốc, đã thu (từ giao dịch cùng mã), còn phải thu, quá hạn'],
  ['advances', 'Tạm ứng công tác', 'Tạm ứng, chi thực tế, công ty thanh toán, chênh lệch'],
  ['fx', 'Vàng & ngoại tệ', 'Bảng giá, tự cập nhật giá, sổ nắm giữ, lãi/lỗ'],
  ['insurance', 'Bảo hiểm', 'Hợp đồng, phí năm, số tiền bảo hiểm, đáo hạn']
];
const GRP_L = { liquid: 'Tiền & tài sản thanh khoản', longterm: 'Tài sản dài hạn', receivable: 'Khoản phải thu', debt: 'Nợ phải trả' };
const AUTO_L = { gold: 'Vàng (tự tính từ sổ nắm giữ)', fx: 'Ngoại tệ quy đổi (tự tính)', loans: 'Cho vay – gốc còn phải thu (tự tính)', advances: 'Tạm ứng công ty (tự tính)' };

Views.finance = {
  title: 'Tài chính', parent: 'more', keepScroll: true,
  render(first, p) {
    if (p && p.sub !== undefined && first) FnS.sub = p.sub;
    const s = FnS.sub;
    $('#title').textContent = s ? FIN.find(x => x[0] === s)[1] : 'Tài chính';
    if (!s) {
      const nw = hasBalances(FnS.nwMonth) ? netWorth(FnS.nwMonth) : null;
      const loans = D.loans.filter(l => l.kind === 'loan'), rem = sum(loans, l => loanStatus(l).remaining), fundsBal = sum(D.funds.filter(f => f.active), f => fundStatus(f).balance), hv = holdingsValue();
      $('#view').innerHTML = '<div class="kpis">' + kpi('Tài sản ròng ' + (nw ? ymLabel(FnS.nwMonth).toLowerCase() : ''), nw ? fmtS(nw.net) : '–') + kpi('Quỹ dự chi hiện có', fmtS(fundsBal), fundsBal < 0 ? 'bad' : '') + kpi('Quỹ tích lũy đang có', fmtS(sum(D.savings.filter(x => x.active !== false), x => Math.max(0, savingStatus(x).balance)))) + kpi('Cho vay còn phải thu', fmtS(rem)) + kpi('Vàng + ngoại tệ', fmtS(hv.gold + hv.fx)) + '</div>' +
        FIN.map(([k, l, d]) => '<div class="card link" data-sub="' + k + '"><div class="row"><div class="grow"><b>' + l + '</b><div class="small mute">' + d + '</div></div><span class="mute">›</span></div></div>').join('');
      $$('[data-sub]').forEach(c => c.onclick = () => { FnS.sub = c.dataset.sub; window.scrollTo(0, 0); this.render(true); });
      $('#backBtn').hidden = false; $('#backBtn').onclick = () => App.go('more');
      return;
    }
    $('#backBtn').hidden = false; $('#backBtn').onclick = () => { FnS.sub = ''; this.render(true); };
    $('#fab').hidden = true;
    this[s]();
  },

  /* ---------- Ngân sách theo kỳ ---------- */
  budget() {
    const ym = FnS.month, bt = budgetTotals(ym), future = D.budgets.filter(b => b.valid_from > ymNow() + '-01').sort((a, b) => a.valid_from.localeCompare(b.valid_from));
    let h = monthNav(ym) + '<div class="kpis">' + kpi('Tổng thu kế hoạch', fmtS(bt.Thu), 'good') + kpi('Ngân sách chi', fmtS(bt.Chi), 'bad') + kpi('Tích lũy kế hoạch', fmtS(bt['Tích lũy']), 'tl') + kpi('Cân đối', fmtS(bt.Thu - bt.Chi - bt['Tích lũy']), bt.Thu - bt.Chi - bt['Tích lũy'] < 0 ? 'bad' : 'good') + '</div>';
    if (future.length) h += '<div class="card alert yel"><h2>Mức đã hẹn cho tháng tới</h2>' + future.map(b => '<div class="row small"><span class="grow">' + esc((byId('categories', b.category_id) || {}).name) + ' → ' + fmt(b.amount) + ' đ từ ' + b.valid_from.slice(5, 7) + '/' + b.valid_from.slice(0, 4) + '</span><button class="btn sm" data-unbud="' + b.id + '">Hủy hẹn</button></div>').join('') + '</div>';
    ['Thu', 'Chi', 'Tích lũy'].forEach(l => {
      const cs = D.categories.filter(c => c.loai === l); if (!cs.length) return;
      h += '<div class="card"><h2>' + l + '</h2>' + cs.map(c => { const v = budgetOf(c.id, ym), hist = budgetHistory(c.id), cur = hist.find(b => b.valid_from <= ym + '-01');
        return '<div class="list-i link" data-cat="' + c.id + '"><div class="m">' + esc(c.name) + '<div class="small mute">' + (cur ? 'từ ' + cur.valid_from.slice(5, 7) + '/' + cur.valid_from.slice(0, 4) : 'chưa có ngân sách') + (hist.length > 1 ? ' · ' + hist.length + ' mức' : '') + (c.fund_code ? ' · quỹ ' + esc(c.fund_code) : '') + '</div></div><b>' + (v ? fmt(v) : '–') + '</b></div>'; }).join('') + '</div>';
    });
    $('#view').innerHTML = h;
    bindMonth(k => { FnS.month = addMonth(FnS.month, k); this.render(false); });
    $$('[data-cat]').forEach(e => e.onclick = () => this.budgetCat(byId('categories', e.dataset.cat)));
    $$('[data-unbud]').forEach(e => e.onclick = async () => { const b = byId('budgets', e.dataset.unbud); if (await ask('Hủy mức ngân sách đã hẹn này?', 'Hủy hẹn', true)) { await remove('budgets', b); this.render(false); } });
  },
  budgetCat(c) {
    const hist = budgetHistory(c.id);
    openModal('<h3>' + esc(c.name) + '</h3><p class="small mute">Mỗi mức áp dụng từ tháng ghi bên cạnh cho đến khi có mức mới. Các tháng trước mức mới giữ nguyên đánh giá cũ.</p>' +
      (hist.length ? hist.map(b => '<div class="list-i"><div class="m"><b>' + fmt(b.amount) + ' đ/tháng</b><div class="small mute">từ ' + b.valid_from.slice(5, 7) + '/' + b.valid_from.slice(0, 4) + (b.note ? ' · ' + esc(b.note) : '') + '</div></div><button class="btn sm danger" data-db="' + b.id + '">Xóa</button></div>').join('') : empty('Chưa có mức ngân sách.')) +
      '<h3 style="margin-top:14px">Đặt mức mới</h3><div class="two"><div><label class="l" for="bA">Số tiền / tháng</label><input class="f" id="bA" inputmode="decimal" placeholder="VD 3tr"></div><div><label class="l" for="bM">Áp dụng từ tháng</label><input class="f" id="bM" type="month" value="' + ymNow() + '"></div></div>' +
      '<div class="chips" style="margin-top:6px"><span class="chip sm" data-bm="' + ymNow() + '">Tháng này</span><span class="chip sm" data-bm="' + addMonth(ymNow(), 1) + '">Tháng sau</span></div>' +
      '<label class="l" for="bN">Lý do</label><input class="f" id="bN"><div class="small warn" id="bW"></div><div class="err-t" id="bE"></div>' +
      '<div class="acts"><span class="sp"></span><button class="btn" id="bX">Đóng</button><button class="btn primary" id="bOk">Lưu mức mới</button></div>', () => {
      const warn = () => { const m = $('#bM').value; $('#bW').textContent = m && m < ymNow() ? '⚠ Áp dụng lùi: các tháng từ ' + m.slice(5) + '/' + m.slice(0, 4) + ' đến nay sẽ được đánh giá lại theo mức mới.' : m > ymNow() ? 'Hẹn trước: tháng này vẫn dùng mức cũ, đến tháng đó tự chuyển.' : ''; };
      $('#bM').onchange = warn; $$('[data-bm]').forEach(x => x.onclick = () => { $('#bM').value = x.dataset.bm; warn(); });
      $('#bX').onclick = closeModal;
      $$('[data-db]').forEach(x => x.onclick = async () => { if (!await ask('Xóa mức này? Các tháng đó quay về mức trước.', 'Xóa', true)) return; await remove('budgets', byId('budgets', x.dataset.db)); closeModal(); this.render(false); this.budgetCat(c); });
      $('#bOk').onclick = async () => {
        const a = parseMoney($('#bA').value), m = $('#bM').value;
        if (isNaN(a) || a < 0) return $('#bE').textContent = 'Nhập số tiền.'; if (!m) return $('#bE').textContent = 'Chọn tháng áp dụng.';
        const same = D.budgets.find(b => b.category_id === c.id && b.valid_from === m + '-01');
        await save('budgets', Object.assign(same || { id: uuid(), category_id: c.id }, { amount: a, valid_from: m + '-01', note: $('#bN').value.trim() || null }));
        closeModal(); this.render(false); toast('✔ Đã đặt ' + fmt(a) + ' đ từ ' + m.slice(5) + '/' + m.slice(0, 4));
      };
    });
  },

  /* ---------- Hạng mục ---------- */
  cats() {
    $('#view').innerHTML = LOAI_ORDER.map(l => { const cs = D.categories.filter(c => c.loai === l); return cs.length ? '<div class="card"><h2>' + l + ' <span class="mute small">(' + cs.length + ')</span></h2>' + cs.map(c => '<div class="list-i link" data-c="' + c.id + '"><div class="m">' + esc(c.name) + '<div class="small mute">' + esc([c.nhom, c.fund_code ? 'quỹ ' + c.fund_code : '', c.habit_cost ? 'thói quen cần giảm' : ''].filter(Boolean).join(' · ')) + '</div></div><span class="mute">›</span></div>').join('') + '</div>' : ''; }).join('') +
      '<button class="btn block primary" id="cAdd">+ Thêm hạng mục</button>';
    $$('[data-c]').forEach(e => e.onclick = () => this.catForm(byId('categories', e.dataset.c)));
    $('#cAdd').onclick = () => this.catForm(null);
  },
  catForm(c) {
    const isNew = !c; c = c || { id: uuid(), loai: 'Chi', sort: D.categories.length };
    const oldName = c.name;
    formModal({
      title: isNew ? 'Thêm hạng mục' : 'Sửa hạng mục', row: c,
      fields: [{ k: 'name', label: 'Tên hạng mục', req: true }, { k: 'loai', label: 'Loại', type: 'select', req: true, opts: LOAI_ORDER, half: true }, { k: 'nhom', label: 'Nhóm', half: true, list: () => [...new Set(D.categories.map(x => x.nhom).filter(Boolean))] },
        { k: 'fund_code', label: 'Mã quỹ dự chi', type: 'select', opts: () => D.funds.map(f => [f.code, f.code + ' – ' + f.name]), half: true }, { k: 'habit_cost', label: 'Thói quen cần giảm', type: 'check', half: true },
        { k: 'note', label: 'Giải thích – khi nào dùng', type: 'textarea', rows: 2 }],
      intro: isNew ? 'Ngân sách đặt ở mục "Ngân sách theo kỳ".' : 'Giao dịch cũ gắn theo mã hạng mục nên đổi tên không làm mất giao dịch.',
      onDelete: isNew ? null : async () => { const n = D.transactions.filter(t => t.category_id === c.id).length; if (n && !await ask('Hạng mục có ' + n + ' giao dịch. Vẫn xóa? (giao dịch giữ nguyên nhưng không còn hạng mục)', 'Vẫn xóa', true)) return; await remove('categories', c); this.render(false); },
      onSave: async v => { if (D.categories.some(x => x.id !== c.id && fold(x.name) === fold(v.name))) return 'Đã có hạng mục tên này.'; await save('categories', Object.assign({}, c, v, { habit_cost: !!v.habit_cost })); this.render(false); if (!isNew && oldName !== v.name) toast('Đã đổi tên – giao dịch cũ tự theo tên mới'); }
    });
  },

  /* ---------- Tài khoản ---------- */
  accounts() {
    const m = ymNow(), s = summarize(monthTx(m));
    $('#view').innerHTML = '<div class="card">' + (D.accounts.length ? D.accounts.map(a => '<div class="list-i link" data-a="' + a.id + '"><div class="m">' + esc(a.name) + '<div class="small mute">' + esc(a.kind || '') + '</div></div><span class="small mute">chi tháng này ' + fmtS(s.byAcc.get(a.name) || 0) + '</span></div>').join('') : empty('Chưa có tài khoản.')) + '</div><button class="btn block primary" id="aAdd">+ Thêm tài khoản / ví</button>';
    $$('[data-a]').forEach(e => e.onclick = () => this.accForm(byId('accounts', e.dataset.a)));
    $('#aAdd').onclick = () => this.accForm(null);
  },
  accForm(a) {
    const isNew = !a; a = a || { id: uuid(), sort: D.accounts.length };
    formModal({ title: isNew ? 'Thêm tài khoản' : 'Sửa tài khoản', row: a, fields: [{ k: 'name', label: 'Tên', req: true }, { k: 'kind', label: 'Loại', type: 'select', opts: ['Ngân hàng', 'Thẻ tín dụng', 'Tiền mặt', 'Ví điện tử', 'Công ty', 'Khác'] }],
      onDelete: isNew ? null : async () => { await remove('accounts', a); this.render(false); }, onSave: async v => { await save('accounts', Object.assign({}, a, v)); this.render(false); } });
  },

  /* ---------- Tài sản – nợ ---------- */
  networth() {
    const ym = FnS.nwMonth, nw = netWorth(ym), prev = netWorth(addMonth(ym, -1)), has = hasBalances(ym), hasPrev = hasBalances(addMonth(ym, -1));
    const months = [...new Set(D.balances.map(b => b.month.slice(0, 7)))].sort().slice(-12);
    let h = monthNav(ym) + '<p class="small mute">Nhập số dư <b>thật</b> cuối tháng (theo ngân hàng, sao kê). Dòng "tự tính" lấy từ sổ vàng – ngoại tệ, cho vay, tạm ứng và quỹ trả nợ (nợ chỉ giảm khi ghi "Trả nợ thật").</p>' +
      '<div class="kpis">' + kpi('Tổng tài sản', fmtS(nw.assets)) + kpi('Tổng nợ', fmtS(nw.debt), 'bad') + kpi('Tài sản ròng', fmtS(nw.net), 'good') + kpi('Thay đổi so tháng trước', hasPrev ? (nw.net - prev.net >= 0 ? '+' : '') + fmtS(nw.net - prev.net) : '–', nw.net - prev.net < 0 ? 'bad' : 'good') + '</div>' +
      (!has ? '<div class="card alert yel">Chưa nhập số dư ' + ymLabel(ym).toLowerCase() + '. ' + (hasPrev ? '<button class="btn sm" id="nwCopy">Chép số dư tháng trước</button>' : '') + '</div>' : '');
    ['liquid', 'longterm', 'receivable', 'debt'].forEach(g => {
      const rows = nw.rows.filter(r => r.a.grp === g); if (!rows.length) return;
      h += '<div class="card"><h2>' + GRP_L[g] + ' <span class="sp"></span><b class="' + (g === 'debt' ? 'bad' : '') + '">' + fmt(nw.g[g]) + '</b></h2>' + rows.map(({ a, v, auto }) => '<div class="list-i"><div class="m link" data-as="' + a.id + '">' + esc(a.name) + '<div class="small mute">' + esc(auto || (a.auto ? 'tự tính' : (a.note || ''))) + '</div></div>' + (a.auto || auto ? '<b>' + fmt(v) + '</b>' : '<input class="f nwin" inputmode="decimal" data-bal="' + a.id + '" value="' + (balanceOf(a.id, ym) == null ? '' : fmt(balanceOf(a.id, ym))) + '" placeholder="' + (balanceOf(a.id, addMonth(ym, -1)) != null ? fmt(balanceOf(a.id, addMonth(ym, -1))) : '') + '">') + '</div>').join('') + '</div>';
    });
    h += '<div class="row" style="gap:8px"><button class="btn primary grow" id="nwSave">Lưu số dư ' + ymLabel(ym).toLowerCase() + '</button><button class="btn" id="nwAdd">+ Khoản mục</button></div>';
    if (months.length > 1) { const vals = months.map(m => netWorth(m)); h += '<div class="card" style="margin-top:12px"><h2>Tài sản ròng theo tháng</h2>' + chartLine(months.map(m => m.slice(5) + '/' + m.slice(2, 4)), [{ name: 'Tài sản ròng', values: vals.map(x => x.net) }, { name: 'Tổng nợ', values: vals.map(x => x.debt), color: 'var(--bad)' }]) + '</div>'; }
    $('#view').innerHTML = h;
    bindMonth(k => { FnS.nwMonth = addMonth(FnS.nwMonth, k); this.render(false); });
    $$('[data-bal]').forEach(i => i.addEventListener('input', () => { i.classList.add('dirty'); }));
    $('#nwSave').onclick = async () => { let n = 0, bad = 0; for (const i of $$('[data-bal]')) { if (!i.classList.contains('dirty')) continue; const v = i.value.trim() === '' ? null : parseMoney(i.value); if (v !== null && isNaN(v)) { bad++; i.classList.add('err'); continue; } const id = i.dataset.bal + ':' + ym; if (v === null) { const o = byId('balances', id); if (o) await remove('balances', o); } else await save('balances', { id, asset_id: i.dataset.bal, month: ym + '-01', amount: v }); n++; } if (bad) return toast(bad + ' ô chưa đúng số', 'bad'); toast(n ? '✔ Đã lưu ' + n + ' số dư' : 'Không có thay đổi'); this.render(false); };
    if ($('#nwCopy')) $('#nwCopy').onclick = async () => { const pm = addMonth(ym, -1); for (const a of D.assets.filter(x => !x.auto && !debtSaving(x.id, ym))) { const v = balanceOf(a.id, pm); if (v != null) await save('balances', { id: a.id + ':' + ym, asset_id: a.id, month: ym + '-01', amount: v }); } this.render(false); toast('Đã chép – sửa các số đã thay đổi rồi Lưu'); };
    $('#nwAdd').onclick = () => this.assetForm(null);
    $$('[data-as]').forEach(e => e.onclick = () => this.assetForm(byId('assets', e.dataset.as)));
  },
  assetForm(a) {
    const isNew = !a; a = a || { id: uuid(), grp: 'liquid', sort: D.assets.length };
    formModal({ title: isNew ? 'Thêm khoản mục' : 'Sửa khoản mục', row: a,
      fields: [{ k: 'name', label: 'Tên khoản mục', req: true }, { k: 'grp', label: 'Nhóm', type: 'select', req: true, opts: Object.entries(GRP_L), half: true }, { k: 'auto', label: 'Tự tính từ', type: 'select', opts: Object.entries(AUTO_L), half: true }, { k: 'note', label: 'Ghi chú' }, { k: 'sort', label: 'Thứ tự', type: 'number' }],
      onDelete: isNew ? null : async () => { await remove('assets', a); this.render(false); }, onSave: async v => { await save('assets', Object.assign({}, a, v, { sort: v.sort == null ? a.sort : Math.round(v.sort) })); this.render(false); } });
  },

  /* ---------- Quỹ dự chi ---------- */
  funds() {
    const fs = D.funds, st = fs.map(f => ({ f, s: fundStatus(f) })), act = st.filter(x => x.f.active);
    const cfg = fundsCfg(), ym = ymNow(), need = fundMonthlyTransfer(ym), done = fundTransferred(ym), totalBal = sum(act, x => x.s.balance);
    const rc = cfg.asset_id ? reconcile().rows.find(r => r.asset.id === cfg.asset_id) : null;
    const liquid = D.assets.filter(a => !a.auto && a.grp === 'liquid');
    let h = '<div class="kpis">' + kpi('Trích mỗi tháng', fmtS(sum(act, x => x.s.monthly))) + kpi('Ngân sách năm', fmtS(sum(act, x => x.s.annual))) + kpi('Đã chi lũy kế', fmtS(sum(act, x => x.s.spent))) + kpi('Số dư các quỹ', fmtS(totalBal), totalBal < 0 ? 'bad' : 'good') + '</div>' +
      '<div class="card"><h2>Tài khoản giữ tiền quỹ</h2><p class="small mute">Để tiền quỹ nằm riêng một chỗ: mỗi tháng chuyển đủ mức trích vào tài khoản này (ghi "Chuyển nội bộ"), khoản chi lớn thì trả từ tài khoản này và ghi chi đúng hạng mục.</p>' +
      '<select class="f" id="fAcc"><option value="">– Chưa chọn (quỹ chỉ tính trên sổ) –</option>' + liquid.map(a => '<option value="' + a.id + '"' + (a.id === cfg.asset_id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select>' +
      (cfg.asset_id ? '<div class="list-i"><div class="m">Chuyển tháng ' + ym.slice(5) + '/' + ym.slice(0, 4) + '<div class="small mute">Cần chuyển ' + fmt(need) + ' đ · đã ghi ' + fmt(done) + ' đ (giao dịch có mã liên kết ' + FUND_LINK + ')</div></div>' +
          (done >= need - 1000 ? '<b class="good">✔ Đủ</b>' : '<button class="btn sm primary" id="fXfer">Ghi chuyển ' + fmtS(need - done) + '</button>') + '</div>' +
        (rc ? '<div class="list-i"><div class="m">Đối chiếu cuối ' + rc.ym.slice(5) + '/' + rc.ym.slice(0, 4) + '<div class="small mute">Tổng các quỹ ' + fmt(rc.expected) + ' · số dư tài khoản ' + (rc.actual == null ? 'chưa nhập' : fmt(rc.actual)) + '</div></div>' +
          (rc.diff == null ? '' : '<b class="' + (rc.diff < -1000 ? 'bad' : 'good') + '">' + (rc.diff < -1000 ? 'Thiếu ' + fmt(-rc.diff) : rc.diff > 1000 ? 'Dư ' + fmt(rc.diff) : '✔ Khớp') + '</b>') + '</div>' : '') : '') + '</div>';
    h += st.map(({ f, s }) => '<div class="card link" data-f="' + f.id + '"><div class="row"><b class="grow">' + esc(f.code + ' – ' + f.name) + (f.active ? '' : ' <span class="mute small">(không áp dụng)</span>') + '</b><b class="' + (s.balance < 0 ? 'bad' : 'good') + '">' + fmt(s.balance) + '</b></div>' +
      '<div class="small mute">' + esc(D.categories.filter(c => c.fund_code === f.code).map(c => c.name).join(', ') || 'chưa gắn hạng mục') + '</div>' +
      '<div class="small mute">trích ' + fmt(s.monthly) + '/tháng · đã trích ' + fmtS(s.alloc) + ' · đã chi ' + fmtS(s.spent) + ' · từ ' + (f.opening_month || '').slice(5, 7) + '/' + (f.opening_month || '').slice(0, 4) + '</div>' +
      (s.next ? '<div class="small ' + (s.next.e.amount > s.balance ? 'warn' : '') + '">Khoản tới: ' + esc(s.next.e.title) + ' – ' + dFull(s.next.next) + (s.next.e.amount ? ' · ' + fmt(s.next.e.amount) + ' đ' + (s.next.e.amount > s.balance ? ' (quỹ chưa đủ)' : '') : '') + '</div>' : '') + '</div>').join('') +
      '<button class="btn block primary" id="fAdd">+ Thêm quỹ dự chi</button>' +
      '<div class="card" style="margin-top:12px"><div class="row"><h2 class="grow">Lịch các khoản chi lớn</h2><button class="btn sm" id="feAdd">+ Thêm</button></div>' + (D.fund_events.length ? D.fund_events.map(e => ({ e, n: fundEventNext(e, todayStr()) })).sort((a, b) => (a.n || '9').localeCompare(b.n || '9')).map(({ e, n }) => '<div class="list-i link" data-fe="' + e.id + '"><div class="m">' + esc(e.fund_code + ' · ' + e.title) + '<div class="small mute">' + ({ yearly: 'Hằng năm', monthly: 'Hằng tháng', once: 'Một lần' })[e.repeat] + (n ? ' · lần tới ' + dFull(n) : ' · đã qua') + '</div></div><b>' + (e.amount ? fmtS(e.amount) : '') + '</b></div>').join('') : empty('Chưa có khoản nào.')) + '</div>' +
      '<details class="card"><summary><b>Cách dùng quỹ dự chi</b></summary><div class="small">' +
        '<p>1. Mỗi quỹ gắn với các hạng mục chi lớn, không đều (khám định kỳ, bảo hiểm, học phí…). Mức trích mỗi tháng = ngân sách tháng của các hạng mục đó.</p>' +
        '<p>2. Đầu tháng chuyển đủ tổng mức trích sang tài khoản quỹ, bấm "Ghi chuyển" để app ghi giao dịch Chuyển nội bộ (không tính là chi).</p>' +
        '<p>3. Khi chi: ghi giao dịch chi bình thường, đúng hạng mục, tài khoản là tài khoản quỹ. Số dư quỹ tự giảm.</p>' +
        '<p>4. Cuối tháng nhập số dư thật của tài khoản quỹ ở Tài sản – nợ; app đối chiếu với tổng các quỹ.</p>' +
        '<p>Tháng có khoản chi lớn, hạng mục gắn quỹ không bị báo vượt ngân sách tháng khi quỹ còn đủ tiền.</p></div></details>';
    $('#view').innerHTML = h;
    $('#fAcc').onchange = async e => { await saveSetting('funds_cfg', Object.assign({}, fundsCfg(), { asset_id: e.target.value || null })); this.render(false); };
    if ($('#fXfer')) $('#fXfer').onclick = async () => {
      let cat = D.categories.find(c => c.loai === 'Chuyển nội bộ' && /quỹ dự chi/i.test(c.name)) || D.categories.find(c => c.loai === 'Chuyển nội bộ' && /giữa các tài khoản|chuyển khoản|chuyển tiền/i.test(c.name));
      if (!cat) { cat = { id: uuid(), name: 'Chuyển giữa các tài khoản', loai: 'Chuyển nội bộ', nhom: 'Chuyển nội bộ', habit_cost: false, note: 'Chuyển tiền giữa các tài khoản của mình – không tính thu, chi', sort: D.categories.length }; await save('categories', cat); }
      Views.tx.form(null, { amount: need - done, category_id: cat.id, description: 'Chuyển vào quỹ dự chi tháng ' + ym.slice(5) + '/' + ym.slice(0, 4), link_code: FUND_LINK, tx_date: todayStr() });
    };
    $$('[data-f]').forEach(e => e.onclick = () => this.fundForm(byId('funds', e.dataset.f)));
    $$('[data-fe]').forEach(e => e.onclick = () => this.feForm(byId('fund_events', e.dataset.fe)));
    $('#fAdd').onclick = () => this.fundForm(null); $('#feAdd').onclick = () => this.feForm(null);
  },
  fundForm(f) {
    const isNew = !f; f = f || { id: uuid(), code: 'Q' + (Math.max(0, ...D.funds.map(x => parseInt(String(x.code).replace(/\D/g, ''), 10) || 0)) + 1), active: true, opening_balance: 0, opening_month: ymNow() + '-01', sort: D.funds.length };
    const chi = D.categories.filter(c => c.loai === 'Chi').sort((a, b) => (a.nhom || '').localeCompare(b.nhom || '') || a.name.localeCompare(b.name));
    const row = Object.assign({}, f, { cats: chi.filter(c => c.fund_code && c.fund_code === f.code).map(c => c.id) });
    formModal({ title: isNew ? 'Thêm quỹ dự chi' : 'Quỹ ' + f.code, row, wide: true,
      fields: [{ k: 'code', label: 'Mã', req: true, half: true }, { k: 'active', label: 'Áp dụng', type: 'check', half: true }, { k: 'name', label: 'Tên quỹ', req: true },
        { k: 'cats', label: 'Hạng mục chi gắn vào quỹ', type: 'checks', opts: () => chi.map(c => [c.id, c.name, [c.nhom, c.fund_code && c.fund_code !== f.code ? 'đang ở quỹ ' + c.fund_code : '', budgetOf(c.id, ymNow()) ? fmtS(budgetOf(c.id, ymNow())) + '/tháng' : ''].filter(Boolean).join(' · ')]), help: 'Chọn hạng mục đang ở quỹ khác sẽ chuyển sang quỹ này. Mức trích = ngân sách tháng của các hạng mục đã chọn.' },
        { k: 'new_cat', label: 'Thêm hạng mục chi mới vào quỹ (tùy chọn)', ph: 'Ví dụ: Sửa chữa nhà cửa' }, { k: 'new_nhom', label: 'Nhóm của hạng mục mới', half: true, list: () => [...new Set(D.categories.map(c => c.nhom).filter(Boolean))] }, { k: 'new_bud', label: 'Ngân sách/tháng', type: 'money', half: true },
        { k: 'annual_override', label: 'Ghi đè ngân sách năm', type: 'money', help: 'Để trống = tự tính từ ngân sách các hạng mục' }, { k: 'opening_balance', label: 'Số dư đầu kỳ', type: 'money', half: true }, { k: 'opening_month', label: 'Từ tháng', type: 'month', half: true }, { k: 'note', label: 'Ghi chú' }],
      onDelete: isNew ? null : async () => { for (const c of D.categories.filter(c => c.fund_code === f.code)) await save('categories', Object.assign({}, c, { fund_code: null })); await remove('funds', f); this.render(false); },
      delAsk: 'Xóa quỹ này? Các hạng mục đang gắn sẽ được bỏ gắn (giao dịch giữ nguyên).',
      onSave: async v => {
        if (D.funds.some(x => x.id !== f.id && x.code === v.code)) return 'Mã quỹ đã có.';
        if (v.new_cat && D.categories.some(c => fold(c.name) === fold(v.new_cat))) return 'Đã có hạng mục tên "' + v.new_cat + '" – tích chọn trong danh sách.';
        const { cats, new_cat, new_nhom, new_bud } = v; ['cats', 'new_cat', 'new_nhom', 'new_bud'].forEach(k => delete v[k]);
        await save('funds', Object.assign({}, f, v, { active: !!v.active, opening_balance: v.opening_balance || 0 }));
        const sel = new Set(cats || []);
        for (const c of D.categories) { const want = sel.has(c.id); if (want && c.fund_code !== v.code) await save('categories', Object.assign({}, c, { fund_code: v.code })); else if (!want && (c.fund_code === v.code || c.fund_code === f.code)) await save('categories', Object.assign({}, c, { fund_code: null })); }
        if (new_cat) { const c = { id: uuid(), name: new_cat, loai: 'Chi', nhom: new_nhom || 'Khác', fund_code: v.code, habit_cost: false, sort: D.categories.length }; await save('categories', c);
          if (new_bud) await save('budgets', { id: uuid(), category_id: c.id, amount: new_bud, valid_from: ymNow() + '-01', note: 'Tạo cùng quỹ ' + v.code }); }
        this.render(false);
      } });
  },
  /* ---------- Quỹ tích lũy ---------- */
  savings() {
    const ss = D.savings.slice().sort((a, b) => (a.active === false) - (b.active === false) || (a.sort || 0) - (b.sort || 0)), st = ss.map(s => ({ s, t: savingStatus(s) }));
    const act = st.filter(x => x.s.active !== false), keep = act.filter(x => !x.t.direct), debts = act.filter(x => x.t.debt != null);
    const rc = reconcile();
    let h = '<div class="kpis">' + kpi('Đang để dành', fmtS(sum(keep, x => x.t.balance)), 'good') + kpi('Đã trích tháng này', fmtS(sum(act, x => x.t.thisMonth))) + kpi('Nợ còn lại', debts.length ? fmtS(sum(debts, x => x.t.debt)) : '–', 'bad') + kpi('Số quỹ', act.length) + '</div>';
    if (rc.rows.length) h += '<div class="card"><h2>Đối chiếu với tài khoản thật</h2>' + rc.rows.map(r => '<div class="list-i"><div class="m">' + esc(r.asset.name) + ' <span class="small mute">· cuối ' + r.ym.slice(5) + '/' + r.ym.slice(0, 4) + '</span>' + '<div class="small mute">' + r.parts.map(([l, v]) => esc(l) + ' ' + fmtS(v)).join(' · ') + '</div><div class="small mute">Tổng các quỹ ' + fmt(r.expected) + ' · số dư thật ' + (r.actual == null ? 'chưa nhập' : fmt(r.actual)) + '</div></div>' + (r.diff == null ? '' : '<b class="' + (r.diff < -1000 ? 'bad' : 'good') + '">' + (r.diff < -1000 ? 'Thiếu ' + fmtS(-r.diff) : r.diff > 1000 ? 'Dư ' + fmtS(r.diff) : '✔ Khớp') + '</b>') + '</div>').join('') + '<div class="small mute">"Dư" là bình thường nếu tài khoản còn tiền khác ngoài các quỹ. "Thiếu" nghĩa là đã dùng tiền quỹ hoặc quên chuyển.</div></div>';
    h += st.map(({ s, t }) => {
      const cats = savingCats(s.code).map(c => c.name).join(', ');
      const where = s.asset_id ? (byId('assets', s.asset_id) || {}).name : '';
      const debtA = s.debt_asset_id ? (byId('assets', s.debt_asset_id) || {}).name : '';
      return '<div class="card"><div class="row"><b class="grow link" data-sv="' + s.id + '">' + esc(s.name) + ' <span class="pill">' + esc(s.code) + '</span>' + (s.active === false ? ' <span class="mute small">(ngừng)</span>' : '') + '</b>' +
        (t.direct ? '<b class="bad">' + (t.debt != null ? 'Nợ ' + fmt(t.debt) : '') + '</b>' : '<b class="' + (t.balance < 0 ? 'bad' : 'good') + '">' + fmt(t.balance) + '</b>') + '</div>' +
        '<div class="small mute">' + [SAV_KIND[s.kind] + (s.kind === 'debt' ? ' · ' + SAV_MODE[s.pay_mode || 'reserve'].toLowerCase() : ''), cats ? 'nạp bằng: ' + cats : 'chưa gắn hạng mục Tích lũy', where ? 'tiền để ở ' + where : ''].filter(Boolean).map(esc).join(' · ') + '</div>' +
        (t.debt != null ? '<div class="small">' + esc(debtA || 'Khoản nợ') + ': còn <b class="bad">' + fmt(t.debt) + '</b> / ' + fmt(s.debt_opening) + ' · đã trả thật ' + fmt(t.paidDebt) + (t.direct ? '' : ' · đang để dành ' + fmt(t.balance)) + '</div>' : '') +
        (t.pct != null ? bar(Math.max(0, t.pct), t.pct >= 1 ? 'good' : '') + '<div class="small mute">' + (s.kind === 'debt' ? 'Đã lo được ' : 'Đạt ') + Math.round(Math.max(0, t.pct) * 100) + '%' + (s.target_amount && s.kind !== 'debt' ? ' mục tiêu ' + fmtS(s.target_amount) : '') + (s.target_date ? ' · hạn ' + s.target_date.slice(5, 7) + '/' + s.target_date.slice(0, 4) + (t.need != null ? ' · cần ' + fmtS(t.need) + '/tháng' : '') : '') + '</div>' : '') +
        '<div class="small mute">Tháng này ' + fmt(t.thisMonth) + ' · trung bình ' + fmtS(t.avg) + '/tháng · từ ' + String(s.opening_month).slice(5, 7) + '/' + String(s.opening_month).slice(0, 4) + '</div>' +
        '<div class="acts" style="margin-top:6px">' + (s.kind === 'debt' && !t.direct ? '<button class="btn sm primary" data-mv="pay" data-code="' + esc(s.code) + '">Trả nợ thật</button>' : '') + (t.direct ? '' : '<button class="btn sm" data-mv="withdraw" data-code="' + esc(s.code) + '">Rút / dùng</button>') + '<button class="btn sm" data-mv="adjust" data-code="' + esc(s.code) + '">Điều chỉnh</button><button class="btn sm ghost" data-hist="' + esc(s.code) + '">Lịch sử</button></div></div>';
    }).join('') + '<button class="btn block primary" id="svAdd">+ Thêm quỹ tích lũy</button>' +
      '<details class="card"><summary><b>Cách dùng quỹ tích lũy</b></summary><div class="small">' +
        '<p>1. Khi trích tiền để dành: ghi giao dịch loại Tích lũy với hạng mục của quỹ (ví dụ "Quỹ du học Thùy Vy"). Số dư quỹ tự cộng.</p>' +
        '<p>2. Khoản nợ "để dành trước, trả sau" (Ms.Lan): khoản tích lũy chỉ cộng vào quỹ, <b>nợ chưa giảm</b>. Khi trả thật cho chủ nợ, bấm <b>Trả nợ thật</b> – quỹ giảm và nợ giảm cùng lúc, không ghi thêm giao dịch.</p>' +
        '<p>3. Khoản nợ "trả thẳng" (Vượng): mỗi khoản tích lũy là đã trả, nợ giảm ngay.</p>' +
        '<p>4. Dùng tiền quỹ: ghi chi bình thường và điền Mã liên kết = mã quỹ (vd. ' + esc((ss[0] || {}).code || 'T1') + '), hoặc bấm <b>Rút / dùng</b>. Lãi tiết kiệm nhập ở <b>Điều chỉnh</b>.</p>' +
        '<p>5. Cuối tháng chỉ nhập số dư thật của tài khoản ngân hàng; dòng nợ có quỹ trả nợ được tự tính, app đối chiếu tổng các quỹ với số dư tài khoản.</p></div></details>';
    $('#view').innerHTML = h;
    $$('[data-sv]').forEach(e => e.onclick = () => this.savingForm(byId('savings', e.dataset.sv)));
    $$('[data-mv]').forEach(b => b.onclick = () => this.moveForm(D.savings.find(x => x.code === b.dataset.code), b.dataset.mv, null));
    $$('[data-hist]').forEach(b => b.onclick = () => this.savingHist(D.savings.find(x => x.code === b.dataset.hist)));
    $('#svAdd').onclick = () => this.savingForm(null);
  },
  savingForm(sv) {
    const isNew = !sv; sv = sv || { id: uuid(), code: 'T' + (Math.max(0, ...D.savings.map(x => parseInt(String(x.code).replace(/\D/g, ''), 10) || 0)) + 1), kind: 'fund', pay_mode: 'reserve', active: true, opening_balance: 0, opening_month: ymNow() + '-01', sort: D.savings.length };
    const tl = D.categories.filter(c => c.loai === 'Tích lũy');
    const assets = g => D.assets.filter(a => !a.auto && (g ? a.grp === g : a.grp !== 'debt' && a.grp !== 'receivable')).map(a => [a.id, a.name]);
    const row = Object.assign({}, sv, { cats: tl.filter(c => c.saving_code && c.saving_code === sv.code).map(c => c.id) });
    formModal({ title: isNew ? 'Thêm quỹ tích lũy' : 'Quỹ ' + sv.code, row, wide: true,
      fields: [{ k: 'code', label: 'Mã quỹ', req: true, half: true, help: 'Dùng làm Mã liên kết khi chi từ quỹ' }, { k: 'active', label: 'Đang dùng', type: 'check', half: true }, { k: 'name', label: 'Tên quỹ', req: true },
        { k: 'kind', label: 'Loại', type: 'select', req: true, half: true, opts: Object.entries(SAV_KIND) }, { k: 'pay_mode', label: 'Cách trả nợ', type: 'select', req: true, half: true, opts: Object.entries(SAV_MODE), show: v => v.kind === 'debt' },
        { k: 'debt_asset_id', label: 'Dòng nợ tự tính (ở Tài sản – nợ)', type: 'select', opts: () => assets('debt'), show: v => v.kind === 'debt', help: 'Từ tháng bắt đầu quỹ, dòng nợ này không cần nhập tay: nợ = nợ đầu kỳ − các khoản đã trả thật.' },
        { k: 'debt_opening', label: 'Nợ đầu kỳ (tại tháng bắt đầu)', type: 'money', show: v => v.kind === 'debt' },
        { k: 'cats', label: 'Hạng mục Tích lũy nạp vào quỹ', type: 'checks', opts: () => tl.map(c => [c.id, c.name, c.saving_code && c.saving_code !== sv.code ? 'đang ở quỹ ' + c.saving_code : '']), none: 'Chưa có hạng mục loại Tích lũy.' },
        { k: 'new_cat', label: 'Thêm hạng mục Tích lũy mới (tùy chọn)', ph: 'Ví dụ: Quỹ du học Quốc Khánh' },
        { k: 'asset_id', label: 'Tiền để ở tài khoản', type: 'select', opts: () => assets(), show: v => !(v.kind === 'debt' && v.pay_mode === 'direct'), help: 'Để app đối chiếu với số dư thật cuối tháng.' },
        { k: 'opening_balance', label: 'Số dư quỹ đầu kỳ', type: 'money', half: true, show: v => !(v.kind === 'debt' && v.pay_mode === 'direct') }, { k: 'opening_month', label: 'Bắt đầu từ tháng', type: 'month', req: true, half: true },
        { k: 'target_amount', label: 'Mục tiêu số tiền', type: 'money', half: true, show: v => v.kind !== 'debt' }, { k: 'target_date', label: 'Hạn hoàn thành', type: 'date', half: true },
        { k: 'purpose', label: 'Mục đích', type: 'textarea', rows: 2 }, { k: 'note', label: 'Ghi chú' }],
      onDelete: isNew ? null : async () => { for (const c of D.categories.filter(c => c.saving_code === sv.code)) await save('categories', Object.assign({}, c, { saving_code: null })); await remove('savings', sv); this.render(false); },
      delAsk: 'Xóa quỹ này? Hạng mục Tích lũy gắn quỹ được bỏ gắn; giao dịch giữ nguyên. Dòng nợ (nếu có) quay về nhập tay.',
      onSave: async v => {
        v.code = String(v.code).trim().toUpperCase();
        if (D.savings.some(x => x.id !== sv.id && x.code === v.code)) return 'Mã quỹ đã có.';
        if (D.funds.some(x => x.code === v.code) || v.code === FUND_LINK) return 'Mã trùng với quỹ dự chi – chọn mã khác (vd. T8).';
        if (v.new_cat && D.categories.some(c => fold(c.name) === fold(v.new_cat))) return 'Đã có hạng mục tên "' + v.new_cat + '" – tích chọn trong danh sách.';
        if (v.kind === 'debt' && v.debt_asset_id && v.debt_opening == null) return 'Nhập "Nợ đầu kỳ" để app tự tính dòng nợ.';
        if (v.kind === 'debt' && v.debt_asset_id && D.savings.some(x => x.id !== sv.id && x.active !== false && x.debt_asset_id === v.debt_asset_id)) return 'Dòng nợ này đã gắn với quỹ khác.';
        const { cats, new_cat } = v; delete v.cats; delete v.new_cat;
        if (v.kind !== 'debt') { v.pay_mode = 'reserve'; v.debt_asset_id = null; v.debt_opening = null; }
        const oldCode = sv.code;
        await save('savings', Object.assign({}, sv, v, { active: !!v.active, opening_balance: v.opening_balance || 0 }));
        const sel = new Set(cats || []);
        for (const c of D.categories.filter(c => c.loai === 'Tích lũy')) { const want = sel.has(c.id); if (want && c.saving_code !== v.code) await save('categories', Object.assign({}, c, { saving_code: v.code })); else if (!want && (c.saving_code === v.code || c.saving_code === oldCode)) await save('categories', Object.assign({}, c, { saving_code: null })); }
        if (!isNew && oldCode !== v.code) for (const m of D.saving_moves.filter(m => m.saving_code === oldCode)) await save('saving_moves', Object.assign({}, m, { saving_code: v.code }));
        if (new_cat) await save('categories', { id: uuid(), name: new_cat, loai: 'Tích lũy', nhom: 'Tích lũy', saving_code: v.code, habit_cost: false, sort: D.categories.length });
        this.render(false);
      } });
  },
  moveForm(sv, kind, m) {
    if (!sv) return;
    const isNew = !m, t = savingStatus(sv); m = m || { id: uuid(), saving_code: sv.code, kind, day: todayStr() };
    const intro = { pay: 'Đã trả thật cho chủ nợ từ tiền quỹ. Quỹ giảm và nợ ' + ((byId('assets', sv.debt_asset_id) || {}).name || '') + ' giảm cùng số tiền. Không cần ghi thêm giao dịch.', withdraw: 'Lấy tiền quỹ ra dùng (không ghi thành giao dịch chi). Nếu khoản dùng là một khoản chi cần theo dõi, nên ghi giao dịch chi với Mã liên kết = ' + sv.code + ' thay vì dùng nút này.', adjust: 'Cộng (số dương, vd. lãi tiết kiệm) hoặc trừ (số âm) vào số dư quỹ để khớp thực tế.' }[m.kind];
    formModal({ title: MOVE_L[m.kind] + ' – ' + sv.name, row: m, intro: esc(intro) + '<br>Quỹ đang có: <b>' + fmt(t.balance) + '</b>' + (t.debt != null ? ' · nợ còn ' + fmt(t.debt) : ''),
      fields: [{ k: 'day', label: 'Ngày', type: 'date', req: true, half: true }, { k: 'amount', label: 'Số tiền', type: 'money', req: true, half: true }, { k: 'note', label: 'Ghi chú' }],
      onDelete: isNew ? null : async () => { await remove('saving_moves', m); this.render(false); },
      onSave: async v => {
        if (m.kind !== 'adjust' && !(v.amount > 0)) return 'Số tiền phải lớn hơn 0.';
        if (m.kind === 'pay' && t.debt != null && v.amount > t.debt + (isNew ? 0 : +m.amount)) return 'Số tiền lớn hơn nợ còn lại (' + fmt(t.debt) + ').';
        if (m.kind !== 'adjust' && v.amount > t.balance + (isNew ? 0 : +m.amount) && !await ask('Số tiền lớn hơn số dư quỹ (' + fmt(t.balance) + '). Vẫn ghi?', 'Vẫn ghi')) return false;
        if (String(v.day) < String(sv.opening_month).slice(0, 10)) return 'Ngày trước tháng bắt đầu của quỹ.';
        await save('saving_moves', Object.assign({}, m, v)); toast('✔ Đã ghi'); this.render(false);
      } });
  },
  savingHist(sv) {
    if (!sv) return; const t = savingStatus(sv);
    const rows = t.inTx.map(x => ({ d: x.tx_date, l: (t.direct ? 'Trả (tích lũy) · ' : 'Nạp · ') + (x.description || catOf(x).name), v: +x.amount, sign: t.direct ? -1 : 1, tx: x.id }))
      .concat(t.usedTx.map(x => ({ d: x.tx_date, l: 'Chi từ quỹ · ' + (x.description || catOf(x).name), v: +x.amount, sign: -1, tx: x.id })))
      .concat(t.moves.map(x => ({ d: x.day, l: MOVE_L[x.kind] + (x.note ? ' · ' + x.note : ''), v: +x.amount, sign: x.kind === 'adjust' ? 1 : -1, mv: x.id })))
      .sort((a, b) => b.d.localeCompare(a.d));
    openModal('<h3>Lịch sử – ' + esc(sv.name) + '</h3><div class="small mute">Đầu kỳ ' + fmt(sv.opening_balance || 0) + ' (' + String(sv.opening_month).slice(5, 7) + '/' + String(sv.opening_month).slice(0, 4) + ')' + (sv.debt_opening != null ? ' · nợ đầu kỳ ' + fmt(sv.debt_opening) : '') + '</div>' +
      (rows.length ? rows.map(r => '<div class="list-i link" ' + (r.mv ? 'data-hmv="' + r.mv + '"' : 'data-htx="' + r.tx + '"') + '><div class="m">' + esc(r.l) + '<div class="small mute">' + dFull(r.d) + '</div></div><b class="' + (r.sign < 0 ? 'bad' : 'good') + '">' + (r.sign < 0 ? '−' : '+') + fmt(r.v) + '</b></div>').join('') : empty('Chưa có biến động.')) +
      '<div class="acts"><span class="sp"></span><button class="btn" id="hX">Đóng</button></div>', () => {
      $('#hX').onclick = closeModal;
      $$('[data-hmv]').forEach(e => e.onclick = () => { closeModal(); const m = byId('saving_moves', e.dataset.hmv); this.moveForm(sv, m.kind, m); });
      $$('[data-htx]').forEach(e => e.onclick = () => { closeModal(); Views.tx.form(byId('transactions', e.dataset.htx)); });
    });
  },
  feForm(e) {
    const isNew = !e; e = e || { id: uuid(), repeat: 'yearly', fund_code: (D.funds[0] || {}).code };
    formModal({ title: isNew ? 'Thêm khoản chi lớn' : 'Sửa khoản chi lớn', row: e,
      fields: [{ k: 'fund_code', label: 'Quỹ', type: 'select', req: true, opts: () => D.funds.map(f => [f.code, f.code + ' – ' + f.name]) }, { k: 'title', label: 'Nội dung', req: true },
        { k: 'repeat', label: 'Lặp lại', type: 'select', req: true, opts: [['yearly', 'Hằng năm'], ['monthly', 'Hằng tháng'], ['once', 'Một lần']], half: true }, { k: 'amount', label: 'Số tiền', type: 'money', half: true },
        { k: 'day', label: 'Ngày', type: 'number', half: true }, { k: 'month', label: 'Tháng', type: 'number', half: true, show: v => v.repeat !== 'monthly' }, { k: 'year', label: 'Năm', type: 'number', show: v => v.repeat === 'once' }, { k: 'note', label: 'Ghi chú' }],
      onDelete: isNew ? null : async () => { await remove('fund_events', e); this.render(false); }, onSave: async v => { await save('fund_events', Object.assign({}, e, v)); this.render(false); } });
  },

  /* ---------- Cho vay ---------- */
  loans() {
    const ls = D.loans.filter(l => l.kind === 'loan').map(l => ({ l, s: loanStatus(l) }));
    const open = ls.filter(x => x.s.remaining > 0), od = open.filter(x => x.s.overdue);
    const near = open.filter(x => x.l.due_date).sort((a, b) => a.l.due_date.localeCompare(b.l.due_date))[0];
    $('#view').innerHTML = '<div class="kpis">' + kpi('Tổng gốc đã cho vay', fmtS(sum(ls, x => x.l.principal))) + kpi('Gốc còn phải thu', fmtS(sum(open, x => x.s.remaining))) + kpi('Số khoản quá hạn', od.length, od.length ? 'bad' : 'good', od.length ? fmtS(sum(od, x => x.s.remaining)) : '') + kpi('Đến hạn gần nhất', near ? dFull(near.l.due_date) : '–', '', near ? esc(near.l.counterparty || '') : '') + '</div>' +
      '<p class="small mute">Khi cho vay: ghi giao dịch loại "Cho vay" với Mã liên kết = mã khoản. Khi thu về: ghi loại "Thu hồi" cùng mã – app tự trừ vào gốc còn phải thu.</p>' +
      ls.sort((a, b) => (b.s.remaining > 0) - (a.s.remaining > 0) || String(a.l.due_date).localeCompare(String(b.l.due_date))).map(({ l, s }) => '<div class="card link ' + (s.overdue ? 'alert red' : '') + '" data-l="' + l.id + '"><div class="row"><b class="grow">' + esc(l.code + ' · ' + (l.counterparty || '')) + '</b><b>' + fmt(s.remaining) + '</b></div><div class="small mute">' + esc([l.relation, 'gốc ' + fmt(l.principal), s.collected ? 'đã thu ' + fmt(s.collected) : '', l.rate ? l.rate + '%/năm' : '', 'vay ' + dFull(l.start_date), l.due_date ? 'hạn ' + dFull(l.due_date) : ''].filter(Boolean).join(' · ')) + (s.overdue ? ' · <b class="bad">quá hạn ' + s.daysOver + ' ngày</b>' : s.remaining === 0 ? ' · <span class="good">đã thu đủ</span>' : '') + '</div></div>').join('') +
      '<button class="btn block primary" id="lAdd">+ Thêm khoản cho vay</button>';
    $$('[data-l]').forEach(e => e.onclick = () => this.loanForm(byId('loans', e.dataset.l)));
    $('#lAdd').onclick = () => this.loanForm(null);
  },
  loanForm(l) {
    const isNew = !l, n = D.loans.filter(x => x.kind === 'loan').length + 1;
    l = l || { id: uuid(), kind: 'loan', code: 'CV' + String(n).padStart(3, '0'), start_date: todayStr(), rate: 0, status: 'open' };
    const s = isNew ? null : loanStatus(l);
    formModal({ title: isNew ? 'Thêm khoản cho vay' : 'Khoản ' + l.code, row: l,
      intro: s ? 'Đã thu: <b>' + fmt(s.collected) + '</b> · còn phải thu <b>' + fmt(s.remaining) + '</b>' + (s.interest ? ' · lãi dự tính ' + fmt(s.interest) : '') + (s.txs.length ? '<br>' + s.txs.map(t => dShort(t.tx_date) + ' ' + esc(loaiOf(t)) + ' ' + fmt(t.amount)).join(' · ') : '') : '',
      fields: [{ k: 'code', label: 'Mã khoản', req: true, half: true }, { k: 'status', label: 'Trạng thái', type: 'select', req: true, opts: [['open', 'Đang mở'], ['closed', 'Đã tất toán']], half: true }, { k: 'counterparty', label: 'Người vay', req: true, half: true }, { k: 'relation', label: 'Quan hệ / liên hệ', half: true },
        { k: 'start_date', label: 'Ngày cho vay', type: 'date', half: true }, { k: 'due_date', label: 'Ngày phải thu', type: 'date', half: true }, { k: 'principal', label: 'Số tiền gốc', type: 'money', req: true, half: true }, { k: 'rate', label: 'Lãi suất %/năm', type: 'number', half: true },
        { k: 'collateral', label: 'Giấy tờ / bảo đảm' }, { k: 'note', label: 'Ghi chú' }],
      onDelete: isNew ? null : async () => { await remove('loans', l); this.render(false); },
      onSave: async v => { if (D.loans.some(x => x.id !== l.id && x.code.toUpperCase() === v.code.toUpperCase())) return 'Mã khoản đã có.'; await save('loans', Object.assign({}, l, v, { code: v.code.toUpperCase(), rate: v.rate || 0 })); this.render(false); } });
  },

  /* ---------- Tạm ứng ---------- */
  advances() {
    const ls = D.loans.filter(l => l.kind === 'advance').map(l => ({ l, s: loanStatus(l) }));
    const owe = sum(ls, x => Math.max(0, x.s.diff)), iowe = sum(ls, x => Math.max(0, -x.s.diff));
    $('#view').innerHTML = '<div class="kpis">' + kpi('Công ty còn nợ mình', fmtS(owe), owe ? 'warn' : '') + kpi('Mình còn phải trả công ty', fmtS(iowe), iowe ? 'bad' : '') + kpi('Chuyến chưa quyết toán', ls.filter(x => !x.l.submitted).length) + kpi('Quá hạn nộp', ls.filter(x => x.s.overdue).length, ls.some(x => x.s.overdue) ? 'bad' : 'good') + '</div>' +
      '<p class="small mute">Chi công tác ghi giao dịch loại "Công tác" với Mã liên kết = mã chuyến. Chênh lệch = chi thực tế + điều chỉnh − tạm ứng − công ty đã thanh toán + đã hoàn trả. Dương = công ty còn nợ mình.</p>' +
      ls.sort((a, b) => String(b.l.start_date).localeCompare(String(a.l.start_date))).map(({ l, s }) => '<div class="card link ' + (s.overdue ? 'alert red' : '') + '" data-l="' + l.id + '"><div class="row"><b class="grow">' + esc(l.code + ' · ' + (l.note || l.counterparty || '')) + '</b><b class="' + (s.diff > 999 ? 'warn' : s.diff < -999 ? 'bad' : 'good') + '">' + (Math.abs(s.diff) < 1000 ? '✔ khớp' : (s.diff > 0 ? '+' : '') + fmt(s.diff)) + '</b></div><div class="small mute">' + esc([dFull(l.start_date) + (l.end_date ? '–' + dFull(l.end_date) : ''), 'tạm ứng ' + fmt(s.principal), 'chi ' + fmt(s.actual), 'công ty TT ' + fmt(s.company_paid), s.refunded ? 'đã hoàn ' + fmt(s.refunded) : '', l.adjust ? 'điều chỉnh ' + fmt(l.adjust) : '', l.submitted ? 'nộp ' + dFull(l.submitted) : (l.due_date ? 'hạn nộp ' + dFull(l.due_date) : '')].filter(Boolean).join(' · ')) + '</div></div>').join('') +
      '<button class="btn block primary" id="lAdd">+ Thêm chuyến công tác</button>';
    $$('[data-l]').forEach(e => e.onclick = () => this.advForm(byId('loans', e.dataset.l)));
    $('#lAdd').onclick = () => this.advForm(null);
  },
  advForm(l) {
    const isNew = !l; l = l || { id: uuid(), kind: 'advance', code: 'CT' + todayStr().slice(2, 4) + todayStr().slice(5, 7), start_date: todayStr(), principal: 0, company_paid: 0, refunded: 0, adjust: 0, status: 'open', counterparty: 'Transmed' };
    const s = isNew ? null : loanStatus(l);
    formModal({ title: isNew ? 'Thêm chuyến công tác' : 'Chuyến ' + l.code, row: l,
      intro: s ? 'Chi thực tế (từ giao dịch "Công tác" mã ' + esc(l.code) + '): <b>' + fmt(s.actual) + '</b> · chênh lệch <b>' + fmt(s.diff) + '</b>' : 'Mã chuyến dùng làm Mã liên kết khi ghi giao dịch công tác.',
      fields: [{ k: 'code', label: 'Mã chuyến', req: true, half: true }, { k: 'counterparty', label: 'Đơn vị', half: true }, { k: 'note', label: 'Nội dung / điểm đến' },
        { k: 'start_date', label: 'Từ ngày', type: 'date', half: true }, { k: 'end_date', label: 'Đến ngày', type: 'date', half: true },
        { k: 'principal', label: 'Tạm ứng đã nhận (nếu chưa ghi giao dịch)', type: 'money', half: true }, { k: 'company_paid', label: 'Công ty đã TT (nếu chưa ghi giao dịch)', type: 'money', half: true },
        { k: 'refunded', label: 'Đã hoàn trả công ty', type: 'money', half: true }, { k: 'adjust', label: 'Điều chỉnh (phụ cấp…)', type: 'money', half: true },
        { k: 'due_date', label: 'Hạn nộp quyết toán', type: 'date', half: true }, { k: 'submitted', label: 'Ngày nộp hồ sơ', type: 'date', half: true },
        { k: 'status', label: 'Trạng thái', type: 'select', req: true, opts: [['open', 'Chưa xong'], ['closed', 'Đã quyết toán xong']] }],
      onDelete: isNew ? null : async () => { await remove('loans', l); this.render(false); },
      onSave: async v => { if (D.loans.some(x => x.id !== l.id && x.code.toUpperCase() === v.code.toUpperCase())) return 'Mã đã có.'; await save('loans', Object.assign({}, l, v, { code: v.code.toUpperCase(), principal: v.principal || 0, company_paid: v.company_paid || 0, refunded: v.refunded || 0, adjust: v.adjust || 0 })); this.render(false); } });
  },

  /* ---------- Vàng & ngoại tệ ---------- */
  fx() {
    const hv = holdingsValue(), today = todayStr(), nw = hasBalances(FnS.nwMonth) ? netWorth(FnS.nwMonth) : null;
    let h = '<div class="kpis">' + kpi('Giá trị vàng', fmtS(hv.gold)) + kpi('Ngoại tệ quy đổi', fmtS(hv.fx)) + kpi('Lãi/lỗ chưa thực hiện', fmtS(hv.gold + hv.fx - hv.cost), hv.gold + hv.fx - hv.cost >= 0 ? 'good' : 'bad') + kpi('Tỷ trọng / tổng tài sản', nw && nw.assets ? Math.round((hv.gold + hv.fx) / nw.assets * 1000) / 10 + '%' : '–') + '</div>' +
      '<div class="card"><div class="row"><h2 class="grow">Bảng giá</h2><button class="btn sm primary" id="pUpd">Cập nhật giá ngay</button><button class="btn sm" id="pcAdd">+ Mã</button></div><div id="pRes" class="small"></div>' +
      D.price_codes.map(c => { const p = IDX.priceLatest.get(c.code), o = hv.byCode.get(c.code), old = p && Core.diffDays(p.day, today) > 7;
        return '<div class="list-i"><div class="m link" data-pc="' + c.id + '"><b>' + esc(c.code) + '</b> ' + esc(c.name || '') + '<div class="small mute">' + (p ? 'mua ' + fmtD(p.buy, 2) + (p.sell ? ' · bán ' + fmtD(p.sell, 2) : '') + ' / ' + esc(c.quote_unit || '') + ' · <span class="' + (old ? 'warn' : '') + '">' + dFull(p.day) + '</span>' + (p.source ? ' · ' + esc(p.source) : '') : 'chưa có giá') + (c.src_kind && c.src_kind !== 'manual' ? ' · tự động' + ((c.src_alt || []).length ? ' (' + (1 + c.src_alt.length) + ' nguồn)' : '') : ' · <span class="warn">nhập tay – bấm để thêm nguồn</span>') + '</div></div><div style="text-align:right">' + (o ? '<b>' + fmtS(o.value) + '</b><div class="small mute">' + fmtD(o.qty, 2) + ' ' + esc(c.hold_unit || '') + '</div>' : '') + '<button class="btn sm" data-pm="' + c.code + '">Nhập giá</button></div></div>'; }).join('') + '</div>' +
      '<div class="card"><div class="row"><h2 class="grow">Sổ nắm giữ</h2><button class="btn sm" id="hAdd">+ Thêm lô</button></div>' +
      (D.holdings.length ? D.holdings.slice().sort((a, b) => (a.sold - b.sold) || String(b.acquired).localeCompare(String(a.acquired))).map(x => { const uv = unitValue(x.code), v = (uv || 0) * x.qty, cost = x.qty * x.unit_cost;
        return '<div class="list-i link" data-h="' + x.id + '"><div class="m">' + esc((x.lot ? x.lot + ' · ' : '') + x.code) + ' · ' + fmtD(x.qty, 2) + ' ' + esc((pcode(x.code) || {}).hold_unit || '') + (x.sold ? ' <span class="mute">(đã bán)</span>' : '') + '<div class="small mute">' + esc([dFull(x.acquired), 'vốn ' + fmt(cost), x.purpose, x.place].filter(Boolean).join(' · ')) + '</div></div>' + (x.sold ? '' : '<div style="text-align:right"><b>' + fmtS(v) + '</b><div class="small ' + (v - cost >= 0 ? 'good' : 'bad') + '">' + (v - cost >= 0 ? '+' : '') + fmtS(v - cost) + '</div></div>') + '</div>'; }).join('') : empty('Chưa có lô nắm giữ.')) + '</div>';
    $('#view').innerHTML = h;
    $('#pUpd').onclick = () => this.updatePrices();
    if (FnS.priceRes) { $('#pRes').innerHTML = FnS.priceRes + '<div class="small mute"><a href="#" id="pResX">Ẩn kết quả</a></div>'; this.bindRes(); }
    $('#pcAdd').onclick = () => this.pcForm(null); $('#hAdd').onclick = () => this.holdForm(null);
    $$('[data-pc]').forEach(e => e.onclick = () => this.pcForm(byId('price_codes', e.dataset.pc)));
    $$('[data-h]').forEach(e => e.onclick = () => this.holdForm(byId('holdings', e.dataset.h)));
    $$('[data-pm]').forEach(e => e.onclick = () => this.priceForm(e.dataset.pm));
  },
  bindRes() {
    const r = $('#pRes'); if (!r) return;
    $$('[data-fixpc]', r).forEach(a => a.onclick = e => { e.preventDefault(); const c = D.price_codes.find(x => x.code === a.dataset.fixpc); if (c) this.pcForm(c); });
    if ($('#pResX')) $('#pResX').onclick = e => { e.preventDefault(); FnS.priceRes = ''; r.innerHTML = ''; };
  },
  async updatePrices() {
    const r = $('#pRes'); if (!navigator.onLine) return r.innerHTML = '<span class="bad">Cần có mạng.</span>';
    r.textContent = 'Đang lấy giá…'; $('#pUpd').disabled = true;
    try {
      const { data, error } = await Sync.client().functions.invoke('update-prices', { body: { manual: true } });
      if (error) throw error;
      const res = data.results || [];
      r.innerHTML = res.map(x => x.ok
        ? '<div class="good">✔ <b>' + esc(x.code) + '</b>: ' + (x.old != null ? fmtD(x.old, 2) + ' → ' : '') + fmtD(x.buy, 2) + ' <span class="mute">(' + esc(x.source || '') + (x.used ? ', nguồn dự phòng ' + x.used : '') + ')</span>' +
            (x.tried && x.tried.length ? '<div class="small warn">Nguồn trước lỗi: ' + x.tried.map(t => esc(t.source + ' – ' + t.error)).join('; ') + '</div>' : '') + '</div>'
        : '<div class="bad">✘ <b>' + esc(x.code) + '</b>: không cập nhật được từ ' + (x.tried || []).length + ' nguồn' + (x.tried || []).map(t => '<div class="small">· ' + esc(t.source + ': ' + t.error) + '</div>').join('') +
            '<div class="small">→ Cần lấy từ nguồn khác: <a href="#" data-fixpc="' + esc(x.code) + '">bấm để thêm/đổi nguồn</a> hoặc dùng nút "Nhập giá".</div></div>').join('') ||
        'Chưa có mã nào có nguồn tự động – bấm vào từng mã để thêm nguồn.';
      if (data.failed) r.insertAdjacentHTML('afterbegin', '<div class="warn"><b>' + data.failed + ' mã chưa cập nhật được</b> – xem lý do bên dưới.</div>');
      FnS.priceRes = r.innerHTML; this.bindRes();
      await Sync.now();
    } catch (e) {
      r.innerHTML = '<span class="bad">' + esc(await fnErr(e, 'update-prices')) + ' Xem hướng dẫn Bước 11. Vẫn nhập giá tay được bằng nút "Nhập giá".</span>';
    }
    if ($('#pUpd')) $('#pUpd').disabled = false;
  },
  priceForm(code) {
    const p = IDX.priceLatest.get(code) || {};
    formModal({ title: 'Nhập giá ' + code, row: { day: todayStr(), buy: p.buy, sell: p.sell }, intro: 'Giá theo đơn vị niêm yết: ' + esc((pcode(code) || {}).quote_unit || ''),
      fields: [{ k: 'day', label: 'Ngày', type: 'date', req: true }, { k: 'buy', label: 'Giá mua vào', type: 'number', req: true, half: true }, { k: 'sell', label: 'Giá bán ra', type: 'number', half: true }],
      onSave: async v => { if (p.buy && Math.abs(v.buy / p.buy - 1) > .25 && !await ask('Giá lệch hơn 25% so với giá đang lưu (' + fmtD(p.buy) + '). Vẫn lưu?', 'Vẫn lưu')) return false; await save('prices', { id: code + ':' + v.day, code, day: v.day, buy: v.buy, sell: v.sell, source: 'Nhập tay' }); this.render(false); } });
  },
  pcForm(c) {
    const isNew = !c; c = c || { id: uuid(), grp: 'Ngoại tệ', factor: 1, src_kind: 'manual', src_mult: 1, src_field: 'transfer', sort: D.price_codes.length };
    const KIND = [['html', 'Trang web (tìm theo nhãn)'], ['json', 'API dữ liệu JSON'], ['vcb', 'Vietcombank XML (thường bị chặn)']];
    let srcs = [];
    if (c.src_kind && c.src_kind !== 'manual') srcs.push({ kind: c.src_kind, url: c.src_url || '', label: c.src_label || '', path: c.src_path || '', mult: c.src_mult || 1, field: c.src_field || 'transfer' });
    (Array.isArray(c.src_alt) ? c.src_alt : []).forEach(x => srcs.push(Object.assign({ url: '', label: '', path: '', mult: 1, field: 'transfer' }, x)));
    const code = () => (($('#ff_code') || {}).value || c.code || '').trim().toUpperCase();
    const PRESETS = () => [
      ['Tỷ giá ngân hàng (Techcombank) – baoquocte.vn', { kind: 'html', url: 'https://baoquocte.vn/ty-gia', label: code(), path: '1,2', mult: 1 }],
      ['Tỷ giá Vietcombank (XML)', { kind: 'vcb', url: '', label: code(), path: '', mult: 1, field: 'transfer' }],
      ['Vàng Phú Quý – Nhẫn tròn 999.9 (baolamdong.vn)', { kind: 'html', url: 'https://baolamdong.vn/gia-vang/gia-vang-phu-quy', label: 'Nhẫn tròn Phú Quý 999.9', path: '0,2', mult: 1 }],
      ['Vàng Phú Quý – Vàng trang sức 999 (baolamdong.vn)', { kind: 'html', url: 'https://baolamdong.vn/gia-vang/gia-vang-phu-quy', label: 'Vàng trang sức 999', path: '0,2', mult: 1 }],
      ['Vàng Phú Quý – Vàng miếng SJC (baolamdong.vn)', { kind: 'html', url: 'https://baolamdong.vn/gia-vang/gia-vang-phu-quy', label: 'Vàng miếng SJC', path: '0,2', mult: 1 }]];
    const readSrcs = body => { $$('.src', body).forEach(el => { const o = srcs[+el.dataset.i]; if (!o) return; $$('[data-k]', el).forEach(f => { o[f.dataset.k] = f.dataset.k === 'mult' ? (parseFloat(String(f.value).replace(',', '.')) || 1) : f.value.trim(); }); }); };
    const one = (o, i) => '<div class="src" data-i="' + i + '"><div class="row"><b class="grow">' + (i ? 'Nguồn dự phòng ' + i : 'Nguồn chính') + '</b>' + (i ? '<button type="button" class="btn sm ghost" data-up="' + i + '" title="Đưa lên trước">↑</button>' : '') + '<button type="button" class="btn sm ghost" data-del="' + i + '">Xóa</button></div>' +
      '<select class="f sm" data-k="kind">' + KIND.map(([k, l]) => '<option value="' + k + '"' + (o.kind === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
      (o.kind !== 'vcb' ? '<div class="small mute" style="margin-top:6px">' + (o.kind === 'json' ? 'Địa chỉ API' : 'Địa chỉ trang web') + '</div><input class="f sm" data-k="url" placeholder="Địa chỉ trang, vd. https://…" value="' + esc(o.url || '') + '" autocomplete="off" inputmode="url">' : '') +
      '<div class="two"><div><div class="small mute" style="margin-top:6px">' + (o.kind === 'json' ? 'Đường dẫn giá mua|giá bán' : o.kind === 'vcb' ? 'Mã tiền' : 'Nhãn (chữ đứng ngay trước giá)') + '</div>' + (o.kind === 'json' ? '<input class="f sm" data-k="path" placeholder="data.0.buy|data.0.sell" value="' + esc(o.path || '') + '">' : '<input class="f sm" data-k="label" placeholder="' + (o.kind === 'vcb' ? 'Mã tiền, vd. JPY' : 'Nhãn ngay trước con số, vd. JPY') + '" value="' + esc(o.label || '') + '">') + '</div>' +
      '<div><div class="small mute" style="margin-top:6px">' + (o.kind === 'html' ? 'Vị trí số mua,bán · nhân với' : o.kind === 'vcb' ? 'Loại giá' : 'Nhân giá với') + '</div><div class="row" style="gap:6px">' + (o.kind === 'html' ? '<input class="f sm" data-k="path" placeholder="vị trí mua,bán vd. 0,2" value="' + esc(o.path || '') + '" title="Đếm từ 0 các số đứng sau nhãn">' : '') +
        (o.kind === 'vcb' ? '<select class="f sm" data-k="field"><option value="transfer"' + (o.field !== 'buy' ? ' selected' : '') + '>Mua chuyển khoản</option><option value="buy"' + (o.field === 'buy' ? ' selected' : '') + '>Mua tiền mặt</option></select>' : '<input class="f sm" data-k="mult" style="max-width:90px" title="Nhân giá lấy về với (trang ghi nghìn đồng → 1000)" placeholder="× 1" value="' + esc(o.mult && o.mult !== 1 ? o.mult : '') + '">') + '</div></div></div>' +
      '<div class="row" style="gap:8px;margin-top:4px"><button type="button" class="btn sm" data-test="' + i + '">Kiểm tra nguồn này</button><span class="small mute grow">' + (o.kind === 'html' ? 'App tìm nhãn trên trang rồi lấy các con số ngay sau nhãn' : o.kind === 'json' ? 'Đường dẫn tới giá mua|giá bán trong dữ liệu JSON' : 'Chỉ dùng được khi Vietcombank không chặn') + '</span></div><div class="small" data-res="' + i + '"></div></div>';
    const draw = body => {
      $('#srcBox', body).innerHTML = '<h2>Nguồn cập nhật giá tự động</h2><p class="small mute">Máy chủ thử <b>nguồn chính</b> trước; nếu lỗi, giá bằng 0 hoặc lệch quá 25% so với giá đang lưu thì tự chuyển sang <b>nguồn dự phòng</b> kế tiếp và báo lại. Không có nguồn nào = nhập giá tay.</p>' +
        (srcs.length ? srcs.map(one).join('') : '<div class="empty small">Chưa có nguồn – giá nhập tay.</div>') +
        '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn sm" id="srcAdd">+ Thêm nguồn (nhập địa chỉ)</button><select class="f sm" id="srcPre" style="max-width:100%;flex:1"><option value="">+ Thêm từ mẫu có sẵn…</option>' + PRESETS().map(([l], k) => '<option value="' + k + '">' + esc(l) + '</option>').join('') + '</select>' + (srcs.length > 1 ? '<button type="button" class="btn sm" id="srcAll">Kiểm tra tất cả</button>' : '') + '</div><div class="small" id="srcAllRes"></div>';
      $('#srcAdd', body).onclick = () => { readSrcs(body); srcs.push({ kind: 'html', url: '', label: code(), path: '', mult: 1, field: 'transfer' }); draw(body); const u = $$('.src [data-k="url"]', body).pop(); if (u) u.focus(); };
      $('#srcPre', body).onchange = e => { if (e.target.value === '') return; readSrcs(body); srcs.push(Object.assign({}, PRESETS()[+e.target.value][1])); draw(body); };
      $$('[data-del]', body).forEach(b => b.onclick = () => { readSrcs(body); srcs.splice(+b.dataset.del, 1); draw(body); });
      $$('[data-up]', body).forEach(b => b.onclick = () => { readSrcs(body); const k = +b.dataset.up; [srcs[k - 1], srcs[k]] = [srcs[k], srcs[k - 1]]; draw(body); });
      $$('.src [data-k="kind"]', body).forEach(sel => sel.onchange = () => { readSrcs(body); draw(body); });
      $$('[data-test]', body).forEach(b => b.onclick = async () => { readSrcs(body); const k = +b.dataset.test; b.disabled = true; await test(body, k); b.disabled = false; });
      if ($('#srcAll', body)) $('#srcAll', body).onclick = async () => {
        readSrcs(body); const box = $('#srcAllRes', body); box.textContent = 'Đang kiểm tra ' + srcs.length + ' nguồn…'; const ok = [];
        for (let k = 0; k < srcs.length; k++) if (await test(body, k)) ok.push(k);
        box.innerHTML = ok.length ? (ok[0] === 0 ? '<span class="good">✔ Nguồn chính dùng được.</span>' : '<span class="warn">Nguồn chính lỗi – máy chủ sẽ lấy từ nguồn dự phòng ' + ok[0] + '. Có thể bấm ↑ để đưa nguồn này lên làm nguồn chính.</span>') : '<span class="bad">✘ Không nguồn nào lấy được giá – cần thêm nguồn khác (nhập địa chỉ trang web khác) hoặc nhập giá tay.</span>';
      };
    };
    const test = async (body, k) => {
      const o = srcs[k], box = $('[data-res="' + k + '"]', body); if (!box) return false;
      if (o.kind !== 'vcb' && !/^https?:\/\//i.test(o.url || '')) { box.innerHTML = '<span class="bad">Nhập địa chỉ trang bắt đầu bằng https://</span>'; return false; }
      if (!navigator.onLine) { box.innerHTML = '<span class="bad">Cần có mạng để kiểm tra.</span>'; return false; }
      box.textContent = 'Đang đọc trang…';
      try {
        const { data, error } = await Sync.client().functions.invoke('update-prices', { body: { code: code(), test: o } });
        if (error) throw error;
        if (!data.ok) { box.innerHTML = '<span class="bad">✘ ' + esc(data.error) + '</span><div class="small mute">→ Thử nguồn khác: sửa nhãn/địa chỉ, chọn mẫu có sẵn, hoặc thêm nguồn dự phòng.</div>'; return false; }
        const ix = String(o.path || '').match(/^\s*(\d+)\s*,\s*(\d+)\s*$/);
        box.innerHTML = '<span class="' + (data.warn ? 'warn' : 'good') + '">' + (data.warn ? '⚠ ' : '✔ ') + 'Đọc được: mua <b>' + fmtD(data.buy, 2) + '</b>' + (data.sell ? ' · bán <b>' + fmtD(data.sell, 2) + '</b>' : '') + ' (' + esc(data.source) + ')</span>' +
          (data.last ? '<div class="small mute">Giá đang lưu: ' + fmtD(data.last, 2) + (data.deviation != null ? ' · chênh ' + (data.deviation >= 0 ? '+' : '') + (Math.round(data.deviation * 1000) / 10) + '%' : '') + '</div>' : '') +
          (data.warn ? '<div class="small warn">' + esc(data.warn) + '</div>' : '') +
          (data.numbers ? '<div class="small mute">Các số sau nhãn: ' + data.numbers.map((n, q) => { const used = ix ? (q === +ix[1] || q === +ix[2]) : false; return '<span class="pill' + (used ? ' on' : '') + '">[' + q + '] ' + fmtD(n, 2) + '</span>'; }).join(' ') + '</div><div class="small mute">Nếu lấy nhầm số, gõ lại ô "vị trí mua,bán" theo số trong ngoặc vuông, vd. 0,2.</div>' : '') +
          (data.snippet ? '<div class="small mute">Đoạn trang: “' + esc(data.snippet.slice(0, 160)) + '…”</div>' : '');
        return !data.warn;
      } catch (e) { box.innerHTML = '<span class="bad">' + esc(await fnErr(e, 'update-prices')) + '</span>'; return false; }
    };
    formModal({ title: isNew ? 'Thêm mã giá' : 'Mã ' + c.code, row: c, wide: true,
      fields: [{ k: 'code', label: 'Mã', req: true, half: true }, { k: 'grp', label: 'Nhóm', type: 'select', req: true, opts: ['Ngoại tệ', 'Vàng', 'Khác'], half: true }, { k: 'name', label: 'Tên' },
        { k: 'hold_unit', label: 'Đơn vị nắm giữ', half: true, ph: 'chỉ, USD' }, { k: 'quote_unit', label: 'Đơn vị niêm yết', half: true, ph: 'lượng, USD' }, { k: 'factor', label: 'Hệ số (giữ / niêm yết)', type: 'number', help: 'VD giữ theo chỉ, niêm yết theo lượng → 0,1' }],
      extra: '<div class="card srcbox" id="srcBox"></div>',
      bind: body => draw(body),
      onDelete: isNew ? null : async () => { await remove('price_codes', c); this.render(false); },
      onSave: async v => {
        const body = $('#modalBody'); readSrcs(body);
        const clean = srcs.filter(o => o.kind === 'vcb' || (o.url && /^https?:\/\//i.test(o.url)));
        if (clean.length < srcs.length) return 'Có nguồn chưa nhập địa chỉ trang (https://…) – nhập hoặc xóa nguồn đó.';
        if (clean.some(o => o.kind === 'html' && !o.label)) return 'Nguồn trang web cần có Nhãn.';
        const m = clean[0] || { kind: 'manual' };
        await save('price_codes', Object.assign({}, c, v, { code: v.code.toUpperCase(), factor: v.factor || 1,
          src_kind: m.kind, src_url: m.url || null, src_label: m.label || null, src_path: m.path || null, src_mult: m.mult || 1, src_field: m.field || 'transfer',
          src_alt: clean.slice(1).map(o => ({ kind: o.kind, url: o.url || null, label: o.label || null, path: o.path || null, mult: o.mult || 1, field: o.field || 'transfer' })) }));
        this.render(false);
      } });
  },
  holdForm(x) {
    const isNew = !x; x = x || { id: uuid(), acquired: todayStr(), qty: 0, unit_cost: 0, sold: false };
    formModal({ title: isNew ? 'Thêm lô nắm giữ' : 'Lô ' + (x.lot || x.code), row: x,
      fields: [{ k: 'lot', label: 'Mã lô', half: true }, { k: 'code', label: 'Tài sản', type: 'select', req: true, opts: () => D.price_codes.map(c => [c.code, c.code + ' – ' + (c.name || '')]), half: true },
        { k: 'acquired', label: 'Ngày mua / nhận', type: 'date', half: true }, { k: 'qty', label: 'Số lượng', type: 'number', req: true, half: true }, { k: 'unit_cost', label: 'Giá mua / đơn vị nắm giữ', type: 'number' },
        { k: 'source', label: 'Nguồn', half: true, list: () => ['Mua', 'Được tặng', 'Có từ trước'] }, { k: 'purpose', label: 'Mục đích', half: true, list: () => ['Quỹ dự phòng', 'Đầu tư dài hạn', 'Của hồi môn/để dành cho con', 'Chi tiêu du lịch/công tác', 'Khác'] },
        { k: 'place', label: 'Nơi cất giữ', half: true }, { k: 'keeper', label: 'Người giữ', half: true }, { k: 'sold', label: 'Đã bán / đổi', type: 'check' }, { k: 'note', label: 'Ghi chú' }],
      onDelete: isNew ? null : async () => { await remove('holdings', x); this.render(false); }, onSave: async v => { await save('holdings', Object.assign({}, x, v, { sold: !!v.sold, unit_cost: v.unit_cost || 0 })); this.render(false); } });
  },

  /* ---------- Bảo hiểm ---------- */
  insurance() {
    $('#view').innerHTML = '<div class="kpis">' + kpi('Tổng phí năm', fmtS(sum(D.insurance, x => x.annual_premium))) + kpi('Tổng số tiền bảo hiểm', fmtS(sum(D.insurance, x => x.sum_assured))) + '</div>' +
      D.insurance.map(x => '<div class="card link" data-i="' + x.id + '"><div class="row"><b class="grow">' + esc(x.product) + '</b><b>' + fmtS(x.annual_premium) + '/năm</b></div><div class="small mute">' + esc(['Người được BH: ' + (x.insured || ''), 'STBH ' + fmtS(x.sum_assured), x.payer ? 'người đóng: ' + x.payer : '', x.maturity ? 'đáo hạn ' + dFull(x.maturity) : '', x.beneficiary ? 'thụ hưởng: ' + x.beneficiary : ''].filter(Boolean).join(' · ')) + '</div>' + (x.note ? '<div class="small">' + esc(x.note) + '</div>' : '') + '</div>').join('') +
      '<button class="btn block primary" id="iAdd">+ Thêm hợp đồng</button><p class="small mute">Lịch đóng phí nên tạo ở Việc → Lịch mốc (nhóm Bảo hiểm) để được nhắc.</p>';
    $$('[data-i]').forEach(e => e.onclick = () => this.insForm(byId('insurance', e.dataset.i)));
    $('#iAdd').onclick = () => this.insForm(null);
  },
  insForm(x) {
    const isNew = !x; x = x || { id: uuid() };
    formModal({ title: isNew ? 'Thêm hợp đồng bảo hiểm' : 'Sửa hợp đồng', row: x,
      fields: [{ k: 'product', label: 'Công ty / sản phẩm', req: true }, { k: 'insured', label: 'Người được BH', half: true }, { k: 'payer', label: 'Người đóng phí', half: true },
        { k: 'annual_premium', label: 'Phí năm', type: 'money', half: true }, { k: 'sum_assured', label: 'Số tiền bảo hiểm', type: 'money', half: true }, { k: 'maturity', label: 'Đáo hạn', type: 'date', half: true }, { k: 'beneficiary', label: 'Người thụ hưởng', half: true }, { k: 'note', label: 'Ghi chú', type: 'textarea' }],
      onDelete: isNew ? null : async () => { await remove('insurance', x); this.render(false); }, onSave: async v => { await save('insurance', Object.assign({}, x, v)); this.render(false); } });
  }
};
