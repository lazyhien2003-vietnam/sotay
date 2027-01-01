/* =====================================================================
   THÓI QUEN: tick hằng ngày (màn hình đứng yên), số điếu thuốc, cân nặng,
   danh sách thói quen, bảng cả tháng, sách đang đọc
   ===================================================================== */
const HbS = { tab: 'day', month: ymNow(), day: new Date().getDate(), grid: false };
Views.habits = {
  title: 'Thói quen',
  render(first) {
    const keep = !first && HbS.tab === 'day' ? { y: window.scrollY, x: ($('#days') || {}).scrollLeft } : null;
    $('#view').innerHTML = tabs([['day', 'Hằng ngày'], ['list', 'Danh sách'], ['books', 'Sách']], HbS.tab) + '<div id="hbBody"></div>';
    $$('[data-tab]').forEach(b => b.onclick = () => { HbS.tab = b.dataset.tab; this.render(true); });
    if (HbS.tab === 'day') this.day(first); else if (HbS.tab === 'list') this.list(); else Books.render($('#hbBody'));
    if (keep) { if ($('#days')) $('#days').scrollLeft = keep.x; window.scrollTo(0, keep.y); }
  },
  day(first) {
    const ym = HbS.month, n = dimYm(ym); if (HbS.day > n) HbS.day = n;
    const day = ym + '-' + pad(HbS.day), today = todayStr(), st = habitMonthStats(ym);
    let strip = ''; for (let d = 1; d <= n; d++) { const ds = ym + '-' + pad(d); strip += '<button data-d="' + d + '" class="' + (d === HbS.day ? 'on ' : '') + (ds === today ? 'today' : '') + '"><small>' + WD[Core.dow(ds)] + '</small><b>' + d + '</b></button>'; }
    const cig = metric('cigarettes', day), w = metric('weight', day);
    $('#hbBody').innerHTML = monthNav(ym) + '<div class="days" id="days">' + strip + '</div>' +
      '<div class="row small" style="margin:0 2px 8px"><b>' + dLabel(day) + '</b><span class="sp"></span><span class="mute">TB tháng: ' + Math.round(st.avg * 100) + '%</span><button class="btn sm" id="gridT">' + (HbS.grid ? 'Ẩn bảng' : 'Bảng tháng') + '</button></div>' +
      (HbS.grid ? this.grid(ym) : '') +
      '<div id="hbRows">' + (st.list.length ? st.list.map(x => this.row(x.h, ym, day)).join('') : empty('Chưa có thói quen cho tháng này. Thêm ở tab Danh sách.')) + '</div>' +
      '<div class="card"><h2>Chỉ số sức khỏe – ' + dShort(day) + '</h2>' +
      '<div class="list-i"><div class="m">Số điếu thuốc<div class="small mute">TB tháng: ' + (metricAvg('cigarettes', ym + '-01', ym + '-31') ? fmtD(metricAvg('cigarettes', ym + '-01', ym + '-31').avg, 1) + ' điếu/ngày' : '–') + '</div></div><div class="stepper"><button class="btn" data-cig="-1">−</button><b id="cigV">' + (cig == null ? '–' : fmt(cig)) + '</b><button class="btn" data-cig="1">+</button></div></div>' +
      '<div class="list-i"><div class="m">Cân nặng (kg)<div class="small mute">Nên cân 1 lần/tuần</div></div><input class="f" id="wV" inputmode="decimal" style="width:100px;text-align:right" value="' + (w == null ? '' : fmtD(w, 1)) + '" placeholder="kg"></div></div>';
    bindMonth(k => { HbS.month = addMonth(HbS.month, k); HbS.day = HbS.month === ymNow() ? new Date().getDate() : 1; this.render(true); this.center(); });
    $$('#days button').forEach(b => b.onclick = () => { HbS.day = +b.dataset.d; this.render(false); this.center(); });
    $('#gridT').onclick = () => { HbS.grid = !HbS.grid; this.render(false); };
    this.bindRows();
    $$('[data-cig]').forEach(b => b.onclick = async () => { const cur = metric('cigarettes', day) || 0, v = Math.max(0, cur + +b.dataset.cig); await save('daily_metrics', { id: 'cigarettes:' + day, metric: 'cigarettes', day, value: v }); $('#cigV').textContent = fmt(v); });
    $('#wV').onchange = async e => { const v = parseFloat(e.target.value.replace(',', '.')); if (e.target.value && (isNaN(v) || v < 20 || v > 250)) return toast('Cân nặng chưa hợp lý', 'bad'); await save('daily_metrics', { id: 'weight:' + day, metric: 'weight', day, value: e.target.value ? v : null }); toast('✔ Đã lưu cân nặng'); };
    $$('.gcell').forEach(c => c.onclick = () => this.toggle(c.dataset.h, c.dataset.d, c));
    if (first) this.center();
  },
  row(h, ym, day) {
    const on = habitDone(h.id, day), c = habitCount(h, ym + '-01', ym + '-' + pad(dimYm(ym))), t = habitTarget(h, ym), p = Math.round(Math.min(1, c / t) * 100);
    return '<div class="hb' + (on ? ' on' : '') + '" data-h="' + h.id + '"><div class="ck">' + (on ? '✓' : '') + '</div><div class="m">' + esc(h.name) + '<small>' + esc(h.area || '') + ' · ' + c + '/' + (h.target ? t + ' lần' : 'mỗi ngày') + '</small></div><div class="p ' + (p >= 80 ? 'good' : p >= 60 ? 'warn' : 'mute') + '">' + p + '%</div></div>';
  },
  bindRows() { $$('#hbRows .hb').forEach(el => el.onclick = () => this.toggle(el.dataset.h, HbS.month + '-' + pad(HbS.day), el)); },
  /** Tick: cập nhật đúng dòng tại chỗ – màn hình đứng yên */
  async toggle(hid, day, el) {
    const h = byId('habits', hid); if (!h) return;
    const on = !habitDone(hid, day), row = { id: logKey(hid, day), habit_id: hid, day, done: on };
    const p = save('habit_logs', row);
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) { }
    await p;
    if (el && el.classList.contains('gcell')) { el.classList.toggle('on', on); el.textContent = on ? '✓' : ''; return; }
    const y = window.scrollY, nel = document.createElement('div'); nel.innerHTML = this.row(h, HbS.month, day); const fresh = nel.firstChild;
    el.replaceWith(fresh); fresh.onclick = () => this.toggle(hid, day, fresh); window.scrollTo(0, y);
  },
  center() { const dd = $('#days'), b = dd && dd.querySelector('button.on'); if (b) dd.scrollLeft += (b.getBoundingClientRect().left - dd.getBoundingClientRect().left) - (dd.clientWidth - b.offsetWidth) / 2; },
  grid(ym) {
    const hs = habitsOfMonth(ym), n = dimYm(ym);
    return '<div class="card mgrid"><table class="grid-t"><tr><th></th>' + [...Array(n)].map((_, i) => '<th>' + (i + 1) + '</th>').join('') + '</tr>' +
      hs.map(h => '<tr><td class="hn">' + esc(h.name) + '</td>' + [...Array(n)].map((_, i) => { const d = ym + '-' + pad(i + 1), on = habitDone(h.id, d); return '<td class="gcell' + (on ? ' on' : '') + '" data-h="' + h.id + '" data-d="' + d + '">' + (on ? '✓' : '') + '</td>'; }).join('') + '</tr>').join('') + '</table></div>';
  },
  list() {
    const today = todayStr();
    const all = D.habits.slice().sort((a, b) => ((a.valid_to && a.valid_to < today) - (b.valid_to && b.valid_to < today)) || a.sort - b.sort);
    $('#hbBody').innerHTML = '<div class="card">' + (all.length ? all.map(h => { const off = h.valid_to && h.valid_to < today;
      return '<div class="list-i link" data-h="' + h.id + '"><div class="m">' + esc(h.name) + '<div class="small mute">' + esc(h.area || '') + ' · ' + (h.target ? h.target + ' lần/tháng' : 'mỗi ngày') + ' · từ ' + dShort(h.valid_from) + (off ? ' · <span class="warn">đã ngừng từ ' + dFull(addDays(h.valid_to, 1)) + '</span>' : '') + '</div></div><span class="mute">›</span></div>'; }).join('') : empty('Chưa có thói quen.')) +
      '<button class="btn block" id="hbAdd" style="margin-top:10px">+ Thêm thói quen</button></div>' +
      '<p class="small mute">Sửa tên / mục tiêu áp dụng cho mọi tháng. Muốn đổi hẳn sang thói quen khác mà vẫn giữ nguyên tháng cũ: bấm "Ngừng theo dõi" rồi thêm thói quen mới. Số lượng thói quen không giới hạn.</p>';
    $$('#hbBody [data-h]').forEach(el => el.onclick = () => this.form(byId('habits', el.dataset.h)));
    $('#hbAdd').onclick = () => this.form(null);
  },
  form(h) {
    const isNew = !h, today = todayStr();
    h = h || { id: uuid(), name: '', area: '', target: null, valid_from: ymNow() + '-01', valid_to: null, sort: D.habits.length };
    const off = h.valid_to && h.valid_to < today;
    formModal({
      title: isNew ? 'Thêm thói quen' : 'Sửa thói quen', row: h,
      fields: [{ k: 'name', label: 'Tên', req: true }, { k: 'area', label: 'Lĩnh vực', half: true, list: () => [...new Set(D.habits.map(x => x.area).filter(Boolean))] },
        { k: 'target', label: 'Mục tiêu / tháng', type: 'number', half: true, ph: 'trống = mỗi ngày' }, { k: 'valid_from', label: 'Bắt đầu theo dõi từ', type: 'date', req: true }],
      buttons: isNew ? '' : off ? '<button class="btn" id="hOn">Theo dõi lại</button>' : '<button class="btn danger" id="hOff">Ngừng theo dõi</button>',
      onSave: async v => { if (v.target != null && !(v.target >= 1 && v.target <= 31)) return 'Mục tiêu từ 1 đến 31 lần/tháng (để trống = mỗi ngày).'; await save('habits', Object.assign({}, h, v, { target: v.target ? Math.round(v.target) : null })); this.render(true); },
      bind: () => {
        if ($('#hOff')) $('#hOff').onclick = async () => { if (!await ask('Ngừng theo dõi "' + h.name + '" từ hôm nay? Dữ liệu các ngày trước vẫn giữ.', 'Ngừng')) return; await save('habits', Object.assign({}, h, { valid_to: addDays(today, -1) })); closeModal(); this.render(true); };
        if ($('#hOn')) $('#hOn').onclick = async () => { await save('habits', Object.assign({}, h, { valid_to: null })); closeModal(); this.render(true); };
      }
    });
  }
};

/* ---------------- Sách đang đọc ---------------- */
const Books = {
  render(root) {
    const y = todayStr().slice(0, 4), ym = ymNow();
    const reading = D.books.filter(b => !b.finished), done = D.books.filter(b => b.finished).sort((a, b) => b.finished.localeCompare(a.finished));
    const finY = done.filter(b => b.finished.startsWith(y)).length, finPY = done.filter(b => b.finished.startsWith(String(y - 1))).length, finM = done.filter(b => b.finished.startsWith(ym)).length;
    const pagesY = sum(D.reading_logs.filter(l => l.day.startsWith(y)), l => Math.max(0, l.to_page - l.from_page));
    const months = [...Array(12)].map((_, i) => y + '-' + pad(i + 1));
    root.innerHTML = '<div class="kpis">' + kpi('Đọc xong tháng này', finM) + kpi('Năm nay', finY, '', 'năm trước ' + finPY) + kpi('Đang đọc', reading.length) + kpi('Số trang năm nay', fmt(pagesY)) + '</div>' +
      '<div class="card"><div class="row"><h2 class="grow">Đang đọc</h2><button class="btn sm primary" id="bkAdd">+ Thêm sách</button></div>' +
      (reading.length ? reading.map(b => { const p = b.total_pages ? b.current_page / b.total_pages : 0;
        return '<div class="book"><div class="row"><div class="grow"><b>' + esc(b.title) + '</b><div class="small mute">' + esc([b.format, b.author, b.started ? 'từ ' + dShort(b.started) : ''].filter(Boolean).join(' · ')) + '</div></div><button class="btn sm" data-bk="' + b.id + '">Sửa</button></div>' + bar(p, 'good') +
          '<div class="row small"><span class="mute">' + fmt(b.current_page) + '/' + (b.total_pages ? fmt(b.total_pages) : '?') + ' trang · ' + Math.round(p * 100) + '%</span><span class="sp"></span><input class="f sm" style="width:90px" inputmode="numeric" placeholder="trang" data-pg="' + b.id + '"><button class="btn sm" data-up="' + b.id + '">Cập nhật</button><button class="btn sm" data-fin="' + b.id + '">Đọc xong</button></div></div>'; }).join('') : empty('Chưa có sách đang đọc.')) + '</div>' +
      '<div class="card"><h2>Số cuốn đọc xong theo tháng</h2>' + chartBars(months.map(m => m.slice(5)), [{ name: 'Năm ' + y, values: months.map(m => done.filter(b => b.finished.startsWith(m)).length) }, { name: 'Năm ' + (y - 1), values: months.map(m => done.filter(b => b.finished.startsWith(String(y - 1) + m.slice(4))).length), color: 'var(--c3)' }], { h: 170 }) + '</div>' +
      '<div class="card"><h2>Đã đọc xong</h2>' + (done.length ? done.map(b => '<div class="list-i link" data-bk="' + b.id + '"><div class="m">' + esc(b.title) + '<div class="small mute">' + esc([b.author, dFull(b.finished), b.rating ? '★'.repeat(b.rating) : ''].filter(Boolean).join(' · ')) + '</div></div></div>').join('') : empty('Chưa có.')) + '</div>';
    $('#bkAdd').onclick = () => this.form(null);
    $$('[data-bk]', root).forEach(e => e.onclick = () => this.form(byId('books', e.dataset.bk)));
    $$('[data-up]', root).forEach(e => e.onclick = async () => { const b = byId('books', e.dataset.up), v = parseInt($('[data-pg="' + b.id + '"]').value, 10); if (isNaN(v) || v < 0) return toast('Nhập số trang đang đọc đến', 'bad'); if (b.total_pages && v > b.total_pages) return toast('Vượt tổng số trang', 'bad'); await this.setPage(b, v); toast('✔ Đã cập nhật: trang ' + v); Books.render(root); });
    $$('[data-fin]', root).forEach(e => e.onclick = () => this.finish(byId('books', e.dataset.fin), root));
  },
  async setPage(b, v) {
    if (v !== b.current_page) await save('reading_logs', { id: uuid(), book_id: b.id, day: todayStr(), from_page: b.current_page || 0, to_page: v });
    await save('books', Object.assign({}, b, { current_page: v, started: b.started || todayStr() }));
  },
  finish(b, root) {
    formModal({
      title: 'Đọc xong "' + b.title + '"', row: { finished: todayStr(), rating: b.rating || 5 },
      fields: [{ k: 'finished', label: 'Ngày đọc xong', type: 'date', req: true, half: true }, { k: 'rating', label: 'Đánh giá', type: 'select', opts: [[5, '★★★★★'], [4, '★★★★'], [3, '★★★'], [2, '★★'], [1, '★']], half: true }, { k: 'note', label: 'Cảm nhận', type: 'textarea' }],
      onSave: async v => {
        if (b.total_pages && b.current_page < b.total_pages) await this.setPage(b, b.total_pages);
        await save('books', Object.assign({}, byId('books', b.id), { finished: v.finished, rating: v.rating ? +v.rating : null, note: v.note || b.note }));
        const y = v.finished.slice(0, 4), ym = v.finished.slice(0, 7), nY = D.books.filter(x => x.finished && x.finished.startsWith(y)).length, nM = D.books.filter(x => x.finished && x.finished.startsWith(ym)).length;
        const days = b.started ? Core.diffDays(b.started, v.finished) + 1 : null;
        toast('🎉 Cuốn thứ ' + nM + ' trong tháng, thứ ' + nY + ' trong năm' + (days ? ' · ' + days + ' ngày' + (b.total_pages ? ', ' + Math.round(b.total_pages / days) + ' trang/ngày' : '') : ''), '', 6000);
        Books.render(root);
      }
    });
  },
  form(b) {
    const isNew = !b; b = b || { id: uuid(), format: 'Bản cứng', current_page: 0, started: todayStr() };
    formModal({
      title: isNew ? 'Thêm sách' : 'Sửa sách', row: b,
      fields: [{ k: 'title', label: 'Tiêu đề', req: true }, { k: 'author', label: 'Tác giả', half: true }, { k: 'format', label: 'Định dạng', type: 'select', req: true, opts: ['Bản cứng', 'Điện tử', 'Sách nói'], half: true },
        { k: 'total_pages', label: 'Tổng số trang', type: 'number', half: true }, { k: 'current_page', label: 'Đang đọc đến trang', type: 'number', half: true },
        { k: 'started', label: 'Ngày bắt đầu', type: 'date', half: true }, { k: 'finished', label: 'Ngày kết thúc', type: 'date', half: true },
        { k: 'rating', label: 'Đánh giá (1–5)', type: 'number' }, { k: 'note', label: 'Ghi chú / cảm nhận', type: 'textarea' }],
      onDelete: isNew ? null : async () => { await remove('books', b); App.rerender(); },
      onSave: async v => {
        if (v.total_pages != null && v.current_page != null && v.current_page > v.total_pages) return 'Trang đang đọc lớn hơn tổng số trang.';
        if (v.rating != null && !(v.rating >= 1 && v.rating <= 5)) return 'Đánh giá từ 1 đến 5.';
        const cp = v.current_page == null ? 0 : Math.round(v.current_page);
        if (!isNew && cp !== b.current_page) await save('reading_logs', { id: uuid(), book_id: b.id, day: todayStr(), from_page: b.current_page || 0, to_page: cp });
        await save('books', Object.assign({}, b, v, { current_page: cp, total_pages: v.total_pages == null ? null : Math.round(v.total_pages), rating: v.rating == null ? null : Math.round(v.rating) }));
        App.rerender();
      }
    });
  }
};
