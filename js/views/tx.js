/* =====================================================================
   GIAO DỊCH: danh sách tháng, tìm nhanh, tìm nâng cao, thêm/sửa/xóa, CSV
   ===================================================================== */
const TxS = { month: ymNow(), q: '', adv: null, chk: false };
const LOAI_ORDER = ['Chi', 'Thu', 'Tích lũy', 'Chuyển nội bộ', 'Cho vay', 'Thu hồi', 'Công tác', 'Vàng – ngoại tệ'];
const NEED_CODE = ['Cho vay', 'Thu hồi', 'Công tác', 'Vàng – ngoại tệ'];
function catOptions(sel) {
  return '<option value="">– Chọn hạng mục –</option>' + LOAI_ORDER.map(l => { const cs = D.categories.filter(c => c.loai === l); return cs.length ? '<optgroup label="' + esc(l) + '">' + cs.map(c => '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</optgroup>' : ''; }).join('');
}
function txMatch(t, toks) {
  if (!toks.length) return true;
  const hay = fold([t.description, t.note, t.link_code, catOf(t).name, catOf(t).nhom, (byId('accounts', t.account_id) || {}).name, t.amount, fmt(t.amount), dFull(t.tx_date)].join(' '));
  return toks.every(k => k[0] === '-' ? !hay.includes(k.slice(1)) : hay.includes(k));
}
function tokens(q) { const out = []; String(q || '').replace(/"([^"]+)"|(\S+)/g, (m, a, b) => { out.push(fold(a || b)); }); return out.filter(x => x && x !== '-'); }

Views.tx = {
  title: 'Giao dịch', fab: () => Views.tx.form(null), fabLabel: 'Thêm giao dịch', keepScroll: true,
  render(first) {
    if (first || !$('#txList')) {
      $('#view').innerHTML = (TxS.adv ? '<div class="card adv-on"><div class="row"><b>' + ic('search') + ' Tìm nâng cao</b><span class="sp"></span><button class="btn sm" id="advEdit">Sửa bộ lọc</button><button class="btn sm" id="advOff">Tắt</button></div><div class="small mute" id="advDesc"></div></div>' : monthNav(TxS.month)) +
        '<div class="row" style="gap:8px;margin-bottom:10px"><input class="f grow" id="txQ" type="search" placeholder="Tìm: cà phê, 65k, VCB, -grab…" value="' + esc(TxS.q) + '"><button class="btn" id="advBtn" title="Tìm nâng cao">' + ic('search') + '</button><button class="btn" id="csvBtn" title="Xuất CSV">' + ic('dl') + '</button></div>' +
        '<div id="txChk"></div><div id="txSum"></div><div id="txList"></div>';
      bindMonth(k => { TxS.month = addMonth(TxS.month, k); this.render(true); });
      let tm; $('#txQ').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { TxS.q = e.target.value; this.draw(); }, 200); };
      $('#advBtn').onclick = () => this.advForm();
      $('#csvBtn').onclick = () => this.csv(this.current());
      if ($('#advOff')) { $('#advOff').onclick = () => { TxS.adv = null; this.render(true); }; $('#advEdit').onclick = () => this.advForm(); }
    }
    this.draw();
  },
  current() {
    const a = TxS.adv, toks = tokens(TxS.q);
    let list = a ? txIn(a.from || '0000-01-01', a.to || '9999-12-31') : monthTx(TxS.month);
    if (a) list = list.filter(t => (!a.loai || loaiOf(t) === a.loai) && (!a.cat || t.category_id === a.cat) && (!a.acc || t.account_id === a.acc) && (a.min == null || +t.amount >= a.min) && (a.max == null || +t.amount <= a.max) && (!a.code || fold(t.link_code).includes(fold(a.code))));
    list = list.filter(t => txMatch(t, toks));
    const dup = txDupMap(); this.issues = list.map(t => [t, txCheck(t, dup)]).filter(x => x[1]);
    if (TxS.chk || (a && a.chk)) { const ids = new Set(this.issues.map(x => x[0].id)); list = list.filter(t => ids.has(t.id)); }
    const sort = a && a.sort || 'new';
    list.sort(sort === 'old' ? (x, y) => x.tx_date.localeCompare(y.tx_date) : sort === 'big' ? (x, y) => y.amount - x.amount : (x, y) => y.tx_date.localeCompare(x.tx_date) || String(y.updated_at || '').localeCompare(String(x.updated_at || '')));
    return list;
  },
  draw() {
    const list = this.current(), s = summarize(list), iss = new Map((this.issues || []).map(([t, r]) => [t.id, r]));
    const nBad = [...iss.values()].filter(r => r[0] === 'bad').length;
    $('#txChk').innerHTML = iss.size || TxS.chk ? '<div class="chips" style="margin:0 0 8px"><span class="chip' + (TxS.chk ? ' on' : '') + '" id="chkChip">' + (nBad ? '✘' : '⚠') + ' Cần kiểm tra (' + iss.size + ')</span>' + (TxS.chk ? '<span class="small mute" style="align-self:center">đang lọc – bấm lại để bỏ lọc</span>' : '') + '</div>' : '';
    if ($('#chkChip')) $('#chkChip').onclick = () => { TxS.chk = !TxS.chk; this.draw(); };
    if ($('#advDesc')) { const a = TxS.adv; $('#advDesc').textContent = [a.from ? 'từ ' + dFull(a.from) : '', a.to ? 'đến ' + dFull(a.to) : '', a.loai, a.cat && (byId('categories', a.cat) || {}).name, a.acc && (byId('accounts', a.acc) || {}).name, a.min != null ? '≥ ' + fmtS(a.min) : '', a.max != null ? '≤ ' + fmtS(a.max) : '', a.code ? 'mã ' + a.code : ''].filter(Boolean).join(' · ') || 'Toàn bộ sổ giao dịch'; }
    $('#txSum').innerHTML = '<div class="small mute" style="margin:0 4px 6px">' + list.length + ' giao dịch · thu <b class="good">' + fmt(s.thu) + '</b> · chi <b class="bad">' + fmt(s.chi) + '</b>' + (s.tl ? ' · tích lũy <b class="tl">' + fmt(s.tl) + '</b>' : '') + '</div>' +
      (TxS.adv && list.length ? '<details class="card"><summary><b>Phân bổ theo hạng mục</b></summary>' + [...s.byCat].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([c, v]) => '<div class="row small"><span class="grow">' + esc((byId('categories', c) || {}).name || '?') + '</span><b>' + fmt(v) + '</b></div>').join('') + '</details>' : '');
    if (!list.length) { $('#txList').innerHTML = empty(TxS.q || TxS.adv ? 'Không tìm thấy giao dịch phù hợp.' : 'Chưa có giao dịch trong tháng. Bấm + để thêm.'); return; }
    let h = '', day = ''; const shown = list.slice(0, 400);
    shown.forEach(t => {
      if (t.tx_date !== day && (!TxS.adv || TxS.adv.sort !== 'big')) { day = t.tx_date; const ds = sum(list.filter(x => x.tx_date === day && loaiOf(x) === 'Chi'), x => x.amount); h += '<div class="day-h"><span>' + dLabel(day) + (TxS.adv ? ' ' + day.slice(0, 4) : '') + '</span><span>' + (ds ? 'Chi ' + fmt(ds) : '') + '</span></div>'; }
      const c = catOf(t), l = c.loai || '', a = byId('accounts', t.account_id);
      const cls = l === 'Thu' || l === 'Thu hồi' ? 'good' : l === 'Chi' ? 'bad' : l === 'Tích lũy' ? 'tl' : 'mute';
      const ck = iss.get(t.id);
      h += '<div class="tx' + (ck ? ' chk-' + ck[0] : '') + '" data-id="' + t.id + '"' + (ck ? ' title="' + esc(ck[1]) + '"' : '') + '>' + (t._dirty ? '<span class="dot" title="Chưa gửi lên máy chủ"></span>' : '') + '<div class="m"><b>' + esc(t.description || c.name || '(không mô tả)') + '</b><small>' + esc([TxS.adv && TxS.adv.sort === 'big' ? dFull(t.tx_date) : '', c.name, a && a.name, t.link_code].filter(Boolean).join(' · ')) + '</small></div><div class="a ' + cls + '">' + (l === 'Thu' || l === 'Thu hồi' ? '+' : l === 'Chi' ? '−' : '') + fmt(t.amount) + '</div></div>';
    });
    if (list.length > shown.length) h += '<div class="small mute" style="text-align:center;padding:10px">Hiện 400/' + list.length + ' dòng – thu hẹp bộ lọc hoặc xuất CSV để xem đủ.</div>';
    $('#txList').innerHTML = h;
    $$('#txList .tx').forEach(el => el.onclick = () => this.form(byId('transactions', el.dataset.id)));
  },
  advForm() {
    const a = TxS.adv || { from: addMonth(ymNow(), -2) + '-01', to: todayStr(), sort: 'new' };
    const per = [['', 'Tùy chọn'], ['m0', 'Tháng này'], ['m1', 'Tháng trước'], ['m3', '3 tháng'], ['m6', '6 tháng'], ['y0', 'Năm nay'], ['y1', 'Năm trước'], ['all', 'Toàn bộ']];
    formModal({
      title: 'Tìm nâng cao', row: a, okLabel: 'Tìm',
      extra: '<div class="chips" id="perChips">' + per.slice(1).map(([k, l]) => '<span class="chip sm" data-per="' + k + '">' + l + '</span>').join('') + '</div>',
      fields: [
        { k: 'from', label: 'Từ ngày', type: 'date', half: true }, { k: 'to', label: 'Đến ngày', type: 'date', half: true },
        { k: 'loai', label: 'Loại', type: 'select', opts: LOAI_ORDER, half: true },
        { k: 'sort', label: 'Sắp xếp', type: 'select', req: true, opts: [['new', 'Mới nhất'], ['old', 'Cũ nhất'], ['big', 'Số tiền lớn nhất']], half: true },
        { k: 'cat', label: 'Hạng mục', type: 'select', opts: () => D.categories.map(c => [c.id, c.loai + ' · ' + c.name]) },
        { k: 'acc', label: 'Tài khoản / ví', type: 'select', opts: () => D.accounts.map(x => [x.id, x.name]) },
        { k: 'min', label: 'Số tiền từ', type: 'money', half: true }, { k: 'max', label: 'Số tiền đến', type: 'money', half: true },
        { k: 'code', label: 'Mã liên kết', type: 'text', ph: 'CV001, CT2611…' },
        { k: 'chk', label: 'Chỉ giao dịch cần kiểm tra (thiếu mã liên kết, nghi trùng, lỗi dữ liệu)', type: 'check' }
      ],
      bind: body => $$('[data-per]', body).forEach(c => c.onclick = () => {
        const t = todayStr(), y = +t.slice(0, 4), m = ymNow(), k = c.dataset.per;
        const r = { m0: [m + '-01', t], m1: [addMonth(m, -1) + '-01', addMonth(m, -1) + '-' + pad(dimYm(addMonth(m, -1)))], m3: [addMonth(m, -2) + '-01', t], m6: [addMonth(m, -5) + '-01', t], y0: [y + '-01-01', t], y1: [(y - 1) + '-01-01', (y - 1) + '-12-31'], all: ['', ''] }[k];
        $('#ff_from').value = r[0]; $('#ff_to').value = r[1];
      }),
      onSave: v => { TxS.adv = v; this.render(true); }
    });
  },
  csv(list) {
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = [['Ngày', 'Hạng mục', 'Loại', 'Nhóm', 'Mô tả', 'Số tiền', 'Tài khoản', 'Mã liên kết', 'Ghi chú']]
      .concat(list.slice().sort((a, b) => a.tx_date.localeCompare(b.tx_date)).map(t => { const c = catOf(t); return [dFull(t.tx_date), c.name, c.loai, c.nhom, t.description, t.amount, (byId('accounts', t.account_id) || {}).name, t.link_code, t.note]; }));
    dl('giao_dich_' + todayStr() + '.csv', new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  },
  form(t, preset) {
    const isNew = !t; let last = {}; try { last = JSON.parse(localStorage.getItem('sotay-last-tx') || '{}'); } catch (e) { }
    t = t || Object.assign({ id: uuid(), tx_date: TxS.month === ymNow() || TxS.adv ? todayStr() : TxS.month + '-01', amount: '', category_id: last.cat || '', account_id: last.acc || '', description: '', link_code: '', note: '' }, preset || {});
    const recent = [...new Map(D.transactions.slice().sort((a, b) => b.tx_date.localeCompare(a.tx_date)).slice(0, 300).filter(x => x.description).map(x => [x.description + '|' + x.category_id, x])).values()].slice(0, 6);
    const codes = [...new Set(D.transactions.map(x => x.link_code).filter(Boolean).concat(D.loans.map(l => l.code)))].sort();
    openModal('<h3>' + (isNew ? 'Thêm giao dịch' : 'Sửa giao dịch') + '</h3>' +
      (isNew && recent.length ? '<div class="chips" style="margin-bottom:4px">' + recent.map((x, i) => '<span class="chip sm" data-tpl="' + i + '">' + esc(x.description.slice(0, 22)) + '</span>').join('') + '</div>' : '') +
      '<label class="l" for="fA">Số tiền <span class="mute">(65k · 1,5tr · =650k+400k)</span></label><input class="f" id="fA" inputmode="decimal" autocomplete="off" value="' + esc(t.amount === '' ? '' : fmt(t.amount)) + '"><div class="small mute" id="fAH"></div>' +
      '<label class="l" for="fC">Hạng mục</label><select class="f" id="fC">' + catOptions(t.category_id) + '</select><div class="small mute" id="fCH"></div>' +
      '<label class="l" for="fDs">Mô tả</label><input class="f" id="fDs" value="' + esc(t.description) + '" autocomplete="off">' +
      '<div class="two"><div><label class="l" for="fD">Ngày</label><input class="f" id="fD" type="date" value="' + esc(t.tx_date) + '"></div>' +
      '<div><label class="l" for="fAc">Tài khoản / ví</label><select class="f" id="fAc"><option value="">–</option>' + D.accounts.map(a => '<option value="' + a.id + '"' + (a.id === t.account_id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></div></div>' +
      '<div class="two"><div><label class="l" for="fL">Mã liên kết</label><input class="f" id="fL" value="' + esc(t.link_code) + '" list="fLL" placeholder="CV/CT/VG…" autocomplete="off"><datalist id="fLL">' + codes.map(c => '<option value="' + esc(c) + '">').join('') + '</datalist></div><div><label class="l" for="fN">Ghi chú</label><input class="f" id="fN" value="' + esc(t.note) + '" autocomplete="off"></div></div>' +
      (() => { const ck = !isNew && txCheck(t, txDupMap()); return ck ? '<div class="small ' + ck[0] + '" id="fCk">' + (ck[0] === 'bad' ? '✘ ' : '⚠ ') + 'Cần kiểm tra: ' + esc(ck[1]) + (/trùng/.test(ck[1]) ? ' · <a href="#" id="fCkOk">Không trùng – bỏ cảnh báo</a>' : '') + '</div>' : ''; })() +
      '<div class="small warn" id="fDup"></div><div class="err-t" id="fE"></div>' +
      '<div class="acts">' + (isNew ? '' : '<button class="btn danger" id="fDel">Xóa</button>') + '<span class="sp"></span><button class="btn" id="fX">Hủy</button>' + (isNew ? '<button class="btn" id="fMore">Lưu & thêm tiếp</button>' : '') + '<button class="btn primary" id="fOk">Lưu</button></div>', () => {
      const hint = () => { const v = parseMoney($('#fA').value); $('#fAH').textContent = isNaN(v) ? ($('#fA').value ? 'Chưa hiểu số tiền' : '') : '= ' + fmt(v) + ' đ'; dup(); };
      const chint = () => { const c = byId('categories', $('#fC').value); const sv = savingOf(c); $('#fCH').textContent = c ? [c.loai, c.nhom, c.fund_code ? 'trừ vào quỹ dự chi ' + c.fund_code : '', sv ? (sv.kind === 'debt' && sv.pay_mode === 'direct' ? 'trả thẳng, giảm ' + ((byId('assets', sv.debt_asset_id) || {}).name || 'nợ') : 'cộng vào quỹ tích lũy ' + sv.code + ' – ' + sv.name) : '', c.note].filter(Boolean).join(' · ') : ''; dup(); };
      if ($('#fCkOk')) $('#fCkOk').onclick = async e => { e.preventDefault(); const same = D.transactions.filter(o => o.tx_date === t.tx_date && o.category_id === t.category_id && Math.round(+o.amount) === Math.round(+t.amount)).map(o => o.id);
        await saveSetting('tx_ok', [...new Set((setting('tx_ok') || []).concat(same))].slice(-2000)); $('#fCk').textContent = '✔ Đã ghi nhận không trùng'; };
      const dup = () => { const v = parseMoney($('#fA').value), d = $('#fD').value, c = $('#fC').value; const x = !isNaN(v) && D.transactions.find(o => o.id !== t.id && o.tx_date === d && o.category_id === c && +o.amount === v); $('#fDup').textContent = x ? '⚠ Đã có giao dịch cùng ngày, cùng hạng mục, cùng số tiền' + (x.description ? ' ("' + x.description + '")' : '') + '.' : ''; };
      $('#fA').addEventListener('input', hint); $('#fC').addEventListener('change', chint); $('#fD').addEventListener('change', dup); hint(); chint();
      $$('[data-tpl]').forEach(c => c.onclick = () => { const x = recent[+c.dataset.tpl]; $('#fC').value = x.category_id; $('#fDs').value = x.description; $('#fAc').value = x.account_id || ''; $('#fA').value = fmt(x.amount); hint(); chint(); $('#fA').focus(); $('#fA').select(); });
      if (isNew && window.innerWidth > 700) setTimeout(() => $('#fA').focus(), 50);
      $('#fX').onclick = closeModal;
      const doSave = async more => {
        const amt = parseMoney($('#fA').value), cat = $('#fC').value, d = $('#fD').value;
        if (isNaN(amt) || amt <= 0) return $('#fE').textContent = 'Nhập số tiền lớn hơn 0.';
        if (!cat) return $('#fE').textContent = 'Chọn hạng mục.';
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return $('#fE').textContent = 'Chọn ngày.';
        const c = byId('categories', cat);
        if (c && NEED_CODE.includes(c.loai) && !$('#fL').value.trim()) return $('#fE').textContent = 'Loại "' + c.loai + '" cần Mã liên kết (ví dụ mã khoản vay, mã chuyến công tác).';
        const row = Object.assign({}, t, { tx_date: d, amount: amt, category_id: cat, account_id: $('#fAc').value || null, description: $('#fDs').value.trim(), link_code: $('#fL').value.trim() || null, note: $('#fN').value.trim() || null, deleted: false });
        await save('transactions', row);
        localStorage.setItem('sotay-last-tx', JSON.stringify({ cat, acc: row.account_id }));
        toast('✔ Đã lưu ' + fmt(amt) + ' đ' + (navigator.onLine ? '' : ' (trên máy, sẽ gửi khi có mạng)'));
        if (more) { t = { id: uuid(), tx_date: d, amount: '', category_id: cat, account_id: row.account_id, description: '', link_code: '', note: '' }; ['#fA', '#fDs', '#fL', '#fN'].forEach(s => $(s).value = ''); $('#fE').textContent = ''; hint(); UI.modalDirty = false; $('#fA').focus(); App.rerender(); }
        else { closeModal(); if (App.view === 'tx' && !TxS.adv) TxS.month = d.slice(0, 7); App.rerender(); }
      };
      $('#fOk').onclick = () => doSave(false);
      if ($('#fMore')) $('#fMore').onclick = () => doSave(true);
      if ($('#fDel')) $('#fDel').onclick = async () => { if (!await ask('Xóa giao dịch ' + fmt(t.amount) + ' đ?', 'Xóa', true)) return; await remove('transactions', t); closeModal(); App.rerender(); toast('Đã xóa'); };
    });
  }
};
