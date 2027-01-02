/* =====================================================================
   KẾ HOẠCH & KPI: KPI theo năm (tự tính hoặc nhập tay), mục tiêu 4 giai
   đoạn, kế hoạch & rà soát tháng. SỔ TAY HOẠCH ĐỊNH: đọc file Word.
   ===================================================================== */
const PlS = { tab: 'kpi', year: new Date().getFullYear(), month: ymNow() };
const PLAN_F = [['finance', 'Tài chính'], ['career', 'Sự nghiệp'], ['health', 'Sức khỏe'], ['family', 'Con cái & gia đình'], ['grandparents', 'Ông bà'], ['self', 'Phát triển bản thân'], ['milestones', 'Mốc / lịch cố định']];
const REVIEW_F = [['safe', 'Tài chính an toàn?'], ['health_tradeoff', 'Có đánh đổi sức khỏe?'], ['cared', 'Người thân được quan tâm?'], ['good', 'Điều làm tốt'], ['hard', 'Khó khăn'], ['decisions', 'Quyết định đã thống nhất'], ['priorities', '3 ưu tiên tháng tới'], ['with', 'Người cùng rà soát']];
Views.plan = {
  title: 'Kế hoạch & KPI', parent: 'more',
  render() {
    $('#view').innerHTML = tabs([['kpi', 'KPI theo năm'], ['phase', '4 giai đoạn'], ['month', 'Kế hoạch tháng']], PlS.tab) + '<div id="plBody"></div>';
    $$('[data-tab]').forEach(b => b.onclick = () => { PlS.tab = b.dataset.tab; this.render(); });
    this[PlS.tab]();
  },
  kpi() {
    const y = PlS.year, gs = D.goals;
    const running = y >= new Date().getFullYear();   // năm chưa kết thúc: chỉ tạm tính, chưa chấm đạt / chưa đạt
    const rows = gs.map(g => { const t = g.targets && g.targets[y], a = kpiActual(g, y); const ok = t == null || !a || a.v == null || (running && !(g.actuals || {})[y]) ? null : g.direction === '<=' ? a.v <= +t : a.v >= +t; return { g, t, a, ok }; });
    const shown = x => x == null ? '–' : (Math.abs(x) < 1 && x !== 0 ? Math.round(x * 1000) / 10 + '%' : fmtD(x, 1));
    $('#plBody').innerHTML = '<div class="month"><button data-y="-1">‹</button><b>Năm ' + y + '</b><button data-y="1">›</button></div>' +
      '<div class="kpis">' + kpi('Đạt', rows.filter(r => r.ok === true).length, 'good') + kpi('Chưa đạt', rows.filter(r => r.ok === false).length, 'bad') + kpi(running ? 'Đang theo dõi' : 'Chưa có số liệu', rows.filter(r => r.ok === null).length) + kpi('Tổng KPI', rows.length) + '</div>' +
      groupByArea(rows).map(([code, arr]) => '<div class="card"><h2>' + esc(areaName(code)) + '</h2>' + arr.map(({ g, t, a, ok }) => '<div class="list-i link" data-g="' + g.id + '"><div class="m">' + esc(g.name) + '<div class="small mute">' + esc(g.unit || '') + ' · mục tiêu ' + esc(g.direction) + ' ' + shown(t) + (a && a.auto ? ' · tự tính' + (running ? ' (tạm tính đến nay)' : '') : '') + '</div></div><b class="' + (ok === true ? 'good' : ok === false ? 'bad' : 'mute') + '">' + (a ? shown(a.v) : '–') + ' ' + (ok === true ? '✔' : ok === false ? '✘' : '') + '</b></div>').join('') + '</div>').join('') +
      '<button class="btn block primary" id="gAdd">+ Thêm KPI</button>';
    $$('[data-y]').forEach(b => b.onclick = () => { PlS.year += +b.dataset.y; this.kpi(); });
    $$('[data-g]').forEach(e => e.onclick = () => this.goalForm(byId('goals', e.dataset.g)));
    $('#gAdd').onclick = () => this.goalForm(null);
  },
  goalForm(g) {
    const isNew = !g, y = PlS.year; g = g || { id: uuid(), direction: '>=', targets: {}, actuals: {}, sort: D.goals.length };
    const a = !isNew ? kpiActual(g, y) : null;
    formModal({ title: isNew ? 'Thêm KPI' : 'KPI', row: Object.assign({}, g, { t: (g.targets || {})[y], act: (g.actuals || {})[y] }),
      intro: a && a.auto ? 'Số tự tính năm ' + y + ': <b>' + fmtD(a.v, 2) + '</b> (nhập "Thực tế" để ghi đè).' : '',
      fields: [{ k: 'code', label: 'Mã lĩnh vực', half: true, list: () => D.phases.map(p => p.code) }, { k: 'unit', label: 'Đơn vị', half: true }, { k: 'name', label: 'KPI', req: true },
        { k: 'direction', label: 'Chiều', type: 'select', req: true, opts: [['>=', '≥ (càng cao càng tốt)'], ['<=', '≤ (càng thấp càng tốt)']], half: true }, { k: 'auto', label: 'Tự tính từ dữ liệu', type: 'select', opts: Object.entries(AUTO_KPI).map(([k, v]) => [k, v[0]]), half: true },
        { k: 't', label: 'Mục tiêu năm ' + y, type: 'number', half: true }, { k: 'act', label: 'Thực tế năm ' + y + ' (nhập tay)', type: 'number', half: true }],
      onDelete: isNew ? null : async () => { await remove('goals', g); this.render(); },
      onSave: async v => { const targets = Object.assign({}, g.targets); if (v.t == null) delete targets[y]; else targets[y] = v.t; const actuals = Object.assign({}, g.actuals); if (v.act == null) delete actuals[y]; else actuals[y] = v.act;
        await save('goals', Object.assign({}, g, { code: v.code, unit: v.unit, name: v.name, direction: v.direction, auto: v.auto || null, targets, actuals })); this.render(); } });
  },
  phase() {
    $('#plBody').innerHTML = '<div class="card"><div class="phases"><div class="ph-h"><b>Lĩnh vực</b><b>GĐ1 2027–2031</b><b>GĐ2 2032–2036</b><b>GĐ3 2037–2041</b><b>GĐ4 2042–2046</b></div>' +
      D.phases.map(p => '<div class="ph-r link" data-p="' + p.id + '"><b>' + esc(p.code + ' · ' + p.area) + '</b>' + ['gd1', 'gd2', 'gd3', 'gd4'].map(k => '<span>' + esc(p[k] || '') + '</span>').join('') + '</div>').join('') + '</div>' + (D.phases.length ? '' : empty('Chưa có mục tiêu giai đoạn.')) + '</div><button class="btn block primary" id="pAdd">+ Thêm lĩnh vực</button>';
    $$('[data-p]').forEach(e => e.onclick = () => this.phaseForm(byId('phases', e.dataset.p)));
    $('#pAdd').onclick = () => this.phaseForm(null);
  },
  phaseForm(p) {
    const isNew = !p; p = p || { id: uuid(), sort: D.phases.length };
    formModal({ title: isNew ? 'Thêm lĩnh vực' : p.area, row: p, fields: [{ k: 'code', label: 'Mã', req: true, half: true }, { k: 'area', label: 'Lĩnh vực', req: true, half: true }, { k: 'gd1', label: 'GĐ1 2027–2031: Vững nền', type: 'textarea' }, { k: 'gd2', label: 'GĐ2 2032–2036', type: 'textarea' }, { k: 'gd3', label: 'GĐ3 2037–2041', type: 'textarea' }, { k: 'gd4', label: 'GĐ4 2042–2046', type: 'textarea' }],
      onDelete: isNew ? null : async () => { await remove('phases', p); this.render(); }, onSave: async v => { await save('phases', Object.assign({}, p, v)); this.render(); } });
  },
  month() {
    const ym = PlS.month, mp = byId('monthly_plans', ym) || { id: ym, month: ym + '-01', plan: {}, review: {} }, s = summarize(monthTx(ym));
    $('#plBody').innerHTML = monthNav(ym) + '<div class="card"><h2>Kế hoạch ' + ymLabel(ym).toLowerCase() + '</h2><label class="l">Chủ đề tháng</label><input class="f" id="mpTheme" value="' + esc(mp.theme || '') + '">' +
      PLAN_F.map(([k, l]) => '<label class="l">' + l + '</label><textarea class="f" rows="2" data-pl="' + k + '">' + esc((mp.plan || {})[k] || '') + '</textarea>').join('') +
      '<div class="two"><div><label class="l">Mục tiêu tích lũy</label><input class="f" id="mpSave" inputmode="decimal" value="' + (mp.saving_target ? fmt(mp.saving_target) : '') + '"></div><div><label class="l">Thực tế tích lũy (từ giao dịch)</label><div class="big-num sm ' + (mp.saving_target && s.tl >= mp.saving_target ? 'good' : '') + '">' + fmt(s.tl) + '</div></div></div>' + (() => { const T = ltTargets(), r1 = s.thu ? s.tl / s.thu : null, fundFrom = sum(s.chiTx.filter(t => { const c = catOf(t); return c.fund_code && D.funds.some(f => f.code === c.fund_code && f.active); }), t => +t.amount), sm = s.chi - fundFrom + sum(D.funds.filter(f => f.active), f => fundAllocMonth(f, ym)), r2 = s.thu ? (s.thu - sm) / s.thu : null;
        return '<div class="two"><div><label class="l">Tỷ lệ tích lũy (mục tiêu ≥ ' + pctS(T.saving_rate) + ')</label><b class="' + (r1 == null ? '' : r1 >= T.saving_rate ? 'good' : 'warn') + '">' + pctS(r1) + '</b></div><div><label class="l">Thặng dư sau trích quỹ (≥ ' + pctS(T.surplus_rate) + ')</label><b class="' + (r2 == null ? '' : r2 >= T.surplus_rate ? 'good' : 'warn') + '">' + pctS(r2) + '</b></div></div><a href="#" class="small" id="tgEd">Sửa mục tiêu tỷ lệ</a>'; })() + '</div>' +
      '<div class="card"><h2>Rà soát cuối tháng (họp gia đình)</h2>' + REVIEW_F.map(([k, l]) => '<label class="l">' + l + '</label><textarea class="f" rows="2" data-rv="' + k + '">' + esc((mp.review || {})[k] || '') + '</textarea>').join('') + '</div>' +
      '<button class="btn block primary" id="mpOk">Lưu kế hoạch & rà soát</button>';
    bindMonth(k => { PlS.month = addMonth(PlS.month, k); this.month(); });
    $('#tgEd').onclick = e => { e.preventDefault(); targetsForm(() => this.month()); };
    $('#mpOk').onclick = async () => {
      const plan = {}, review = {}; $$('[data-pl]').forEach(t => { if (t.value.trim()) plan[t.dataset.pl] = t.value.trim(); }); $$('[data-rv]').forEach(t => { if (t.value.trim()) review[t.dataset.rv] = t.value.trim(); });
      const st = $('#mpSave').value ? parseMoney($('#mpSave').value) : null; if (st != null && isNaN(st)) return toast('Mục tiêu tích lũy chưa đúng số', 'bad');
      await save('monthly_plans', Object.assign({}, mp, { theme: $('#mpTheme').value.trim() || null, plan, review, saving_target: st })); toast('✔ Đã lưu');
    };
  }
};
function areaName(code) { const p = D.phases.find(x => x.code === code); return p ? code + ' · ' + p.area : (code || 'Khác'); }
function groupByArea(rows) { return [...groupBy(rows, r => r.g.code || '')]; }

/* ---------------- SỔ TAY HOẠCH ĐỊNH (file Word lưu trong kho riêng Supabase) ---------------- */
const HbkS = { size: +(localStorage.getItem('sotay-hb-size') || 100) };
Views.handbook = {
  title: 'Sổ tay hoạch định', parent: 'more',
  async render() {
    $('#view').innerHTML = '<div class="card noprint"><div class="row" style="gap:8px;flex-wrap:wrap"><input class="f grow" id="hbQ" placeholder="Tìm mục…"><button class="btn sm" data-fs="-10">A−</button><button class="btn sm" data-fs="10">A+</button><label class="btn sm">Tải file Word lên<input type="file" id="hbUp" accept=".docx" hidden></label></div><div class="small mute" id="hbInfo"></div></div><div id="hbToc" class="card toc"></div><div id="hbDoc" class="card doc">Đang mở…</div>';
    $$('[data-fs]').forEach(b => b.onclick = () => { HbkS.size = Math.max(60, Math.min(200, HbkS.size + +b.dataset.fs)); localStorage.setItem('sotay-hb-size', HbkS.size); $('#hbDoc').style.fontSize = HbkS.size + '%'; });
    $('#hbUp').onchange = e => this.upload(e.target.files[0]);
    let html = null;
    try { const c = await caches.open('sotay-docs'); const r = await c.match('handbook.html'); if (r) html = await r.text(); } catch (e) { }
    if (navigator.onLine) { try { const fresh = await this.fetchDoc(); if (fresh) html = fresh; } catch (e) { if (!html) $('#hbInfo').textContent = 'Chưa đọc được file: ' + (e.message || e); } }
    if (!html) { $('#hbDoc').innerHTML = empty('Chưa có sổ tay. Bấm "Tải file Word lên" và chọn file SO_TAY_HOACH_DINH_20NAM_2027-2046.docx – file được lưu riêng tư trong Supabase và mở được cả khi mất mạng.'); $('#hbToc').hidden = true; return; }
    this.show(html);
  },
  async fetchDoc() {
    const sb = Sync.client(), u = Sync.user() || (await Sync.session() || {}).user; if (!u) return null;
    const { data, error } = await sb.storage.from('sotay').download(u.id + '/handbook.docx');
    if (error) { if (/not found|404|Object not found/i.test(error.message || '')) return null; throw error; }
    await loadScript('vendor/mammoth.browser.min.js');
    const r = await mammoth.convertToHtml({ arrayBuffer: await data.arrayBuffer() });
    try { const c = await caches.open('sotay-docs'); await c.put('handbook.html', new Response(r.value, { headers: { 'content-type': 'text/html' } })); } catch (e) { }
    return r.value;
  },
  show(html) {
    const doc = $('#hbDoc'); doc.innerHTML = html; doc.style.fontSize = HbkS.size + '%';
    const hs = $$('h1,h2,h3', doc); hs.forEach((h, i) => h.id = 'hb' + i);
    $('#hbToc').innerHTML = '<details open><summary><b>Mục lục</b> <span class="small mute">(' + hs.length + ' mục)</span></summary>' + hs.map((h, i) => '<a class="t' + h.tagName[1] + '" href="#hb' + i + '">' + esc(h.textContent) + '</a>').join('') + '</details>';
    $$('#hbToc a').forEach(a => a.onclick = e => { e.preventDefault(); $(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth' }); });
    $('#hbQ').oninput = e => { const q = fold(e.target.value); $$('#hbToc a').forEach(a => a.hidden = q && !fold(a.textContent).includes(q)); };
  },
  async upload(f) {
    if (!f) return; if (!navigator.onLine) return toast('Cần có mạng để tải file lên', 'bad');
    const u = Sync.user() || (await Sync.session() || {}).user;
    $('#hbInfo').textContent = 'Đang tải lên…';
    const { error } = await Sync.client().storage.from('sotay').upload(u.id + '/handbook.docx', f, { upsert: true, contentType: f.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    if (error) return $('#hbInfo').textContent = 'Lỗi tải lên: ' + error.message + ' (kiểm tra đã chạy 02_v2_mo_rong.sql).';
    $('#hbInfo').textContent = '✔ Đã lưu ' + f.name + ' (' + Math.round(f.size / 1024) + ' KB)';
    this.render();
  }
};
