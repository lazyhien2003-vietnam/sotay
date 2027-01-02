/* =====================================================================
   VIỆC: việc cần làm (bắt đầu – kết thúc, lặp, nhắc, địa điểm, khách mời),
   lịch mốc (dương / âm lịch), hành động theo mục tiêu 20 năm
   ===================================================================== */
const TdS = { tab: 'todo', view: 'today', list: '', q: '', msGroup: '', acFilter: 'todo' };
const REP = [['none', 'Không lặp'], ['daily', 'Hằng ngày'], ['weekdays', 'Ngày làm việc (T2–T6)'], ['weekly', 'Hằng tuần'], ['monthly', 'Hằng tháng'], ['yearly', 'Hằng năm']];
const REPL = Object.fromEntries(REP);
const PRI = ['Cao', 'Trung bình', 'Thấp'];
const AC_PRI = ['A - Quan trọng & gấp', 'B - Quan trọng', 'C - Gấp', 'D - Khác'];
const ST_L = { open: 'Chưa bắt đầu', doing: 'Đang làm', done: 'Hoàn thành', cancelled: 'Hủy' };
const MS_GROUPS = ['Sinh nhật', 'Ngày giỗ', 'Lễ Tết (âm lịch)', 'Bảo hiểm', 'Học tập', 'Sức khỏe', 'Xe', 'Hằng tháng', 'Kế hoạch', 'Khác'];
const REMIND_OPTS = [[0, 'Đúng giờ'], [5, '5 phút'], [10, '10 phút'], [15, '15 phút'], [30, '30 phút'], [60, '1 giờ'], [120, '2 giờ'], [1440, '1 ngày'], [2880, '2 ngày'], [10080, '1 tuần']];
const remindList = it => String(it.remind || '').split(',').map(x => x.trim()).filter(x => x !== '').map(Number).filter(n => !isNaN(n));
const offLabel = m => m === 0 ? 'đúng giờ' : m % 10080 === 0 ? m / 10080 + ' tuần' : m % 1440 === 0 ? m / 1440 + ' ngày' : m % 60 === 0 ? m / 60 + ' giờ' : m + ' phút';
const remCfg = () => setting('reminder', { hour: '08:00', defaults: [15], milestoneDays: 3 });

/* ---------- Gõ nhanh: "Gọi mẹ mai 9h !cao #Gia đình *tuần từ nay đến 31/3 @Vincom ^15p,1n" ---------- */
function tdParse(txt, today) {
  let s = ' ' + txt + ' ', due = '', time = '', pri = '', list = '', rep = '', loc = '', remind = '', from = '', to = '';
  const take = (re, f) => { s = s.replace(re, (...m) => { f(m); return ' '; }); };
  const dTok = t => { const f = fold(t); if (/^(nay|hom nay)$/.test(f)) return today; if (/^(mai|ngay mai)$/.test(f)) return addDays(today, 1); if (/^(mot|ngay kia)$/.test(f)) return addDays(today, 2);
    const m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/); if (!m) return ''; const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +today.slice(0, 4);
    let c = y + '-' + pad(+m[2]) + '-' + pad(+m[1]); if (!m[3] && c < addDays(today, -31)) c = (y + 1) + c.slice(4); return c; };
  const D_ = '(hôm nay|hom nay|nay|ngày mai|ngay mai|mai|ngày kia|ngay kia|mốt|mot|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)';
  take(new RegExp('\\s(?:từ|tu)\\s+' + D_ + '(?=\\s)', 'i'), m => from = dTok(m[1]));
  take(new RegExp('\\s(?:đến|den|tới|toi)\\s+' + D_ + '(?=\\s)', 'i'), m => to = dTok(m[1]));
  take(/\s@"([^"]+)"/, m => loc = m[1]); take(/\s@(\S+)/, m => loc = m[1]);
  take(/\s\^([\dpgnht,]+)(?=\s)/i, m => { remind = m[1].split(',').map(x => { const mm = x.match(/^(\d+)([pgnht]?)$/i); if (!mm) return null; const n = +mm[1], u = (mm[2] || 'p').toLowerCase(); return n * ({ p: 1, g: 60, h: 60, n: 1440, t: 10080 })[u]; }).filter(x => x != null).join(','); });
  take(/\s!(cao|thấp|thap|tb|trung bình)(?=\s)/i, m => pri = /cao/i.test(m[1]) ? 'Cao' : /th/i.test(m[1]) ? 'Thấp' : 'Trung bình');
  take(/\s\*(ngày|ngay|nlv|tuần|tuan|tháng|thang|năm|nam)(?=\s)/i, m => { const f = fold(m[1]); rep = f === 'ngay' ? 'daily' : f === 'nlv' ? 'weekdays' : f === 'tuan' ? 'weekly' : f === 'thang' ? 'monthly' : 'yearly'; });
  take(/\s(\d{1,2})(?:h|g|:)(\d{2})?(?=\s)/i, m => time = pad(+m[1]) + ':' + (m[2] || '00'));
  take(/\s(hôm nay|hom nay|nay|ngày mai|ngay mai|mai|ngày kia|ngay kia|mốt|mot)(?=\s)/i, m => due = dTok(m[1]));
  take(/\s(tuần sau|tuan sau)(?=\s)/i, () => due = addDays(today, 7));
  take(/\s(t[2-7]|cn)(?=\s)/i, m => { const w = /cn/i.test(m[1]) ? 0 : +m[1][1] - 1; let d = addDays(today, 1); while (Core.dow(d) !== w) d = addDays(d, 1); due = d; });
  take(/\s(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)(?=\s)/, m => due = dTok(m[1]));
  const lists = [...new Set(D.items.map(i => i.list).filter(Boolean))].sort((a, b) => b.length - a.length);
  const hm = s.match(/\s#(\S+(?:\s\S+)*)/);
  if (hm) { const rest = hm[1]; const found = lists.find(l => fold(rest).startsWith(fold(l))); if (found) { list = found; s = s.replace('#' + rest.slice(0, found.length), ' '); } else { const w = rest.split(/\s/)[0]; list = w.replace(/_/g, ' '); s = s.replace('#' + w, ' '); } }
  let start = '', end = '';
  if (rep) { start = from || due || today; end = to; } else { start = from; end = to || due; }
  return { title: s.replace(/\s+/g, ' ').trim(), start, end, time, pri, list, rep, loc, remind };
}

Views.todo = {
  title: 'Việc', fab: () => Views.todo.fabAct(), fabLabel: 'Thêm', keepScroll: true,
  fabAct() { if (TdS.tab === 'todo') this.form(null); else if (TdS.tab === 'ms') this.msForm(null); else this.acForm(null); },
  render(first, params) {
    if (params && params.focus && first) { const it = byId('items', params.focus.split(':')[0]); if (it) { TdS.tab = it.kind === 'milestone' ? 'ms' : it.kind === 'action' ? 'ac' : 'todo'; setTimeout(() => it.kind === 'milestone' ? this.msForm(it) : it.kind === 'action' ? this.acForm(it) : this.form(it), 50); } }
    $('#view').innerHTML = tabs([['todo', 'Việc cần làm'], ['ms', 'Lịch mốc'], ['ac', 'Hành động']], TdS.tab) + '<div id="tdBody"></div>';
    $$('[data-tab]').forEach(b => b.onclick = () => { TdS.tab = b.dataset.tab; this.render(true); });
    ({ todo: () => this.todos(), ms: () => this.milestones(), ac: () => this.actions() })[TdS.tab]();
  },

  /* ================= VIỆC CẦN LÀM ================= */
  bucket(it, d, today) {
    if (!d) return [9, 'Không hạn'];
    if (it.repeat === 'none' && it.start_date && it.start_date <= today && d > today) return [1.5, 'Đang thực hiện'];
    if (d < today) return [0, 'Quá hạn']; if (d === today) return [1, 'Hôm nay']; if (d === addDays(today, 1)) return [2, 'Ngày mai'];
    if (d <= addDays(today, 7)) return [3, '7 ngày tới']; return [4, 'Sau này'];
  },
  todos() {
    const today = todayStr(), v = TdS.view;
    const lists = [...new Set(D.items.filter(i => i.kind === 'todo').map(i => i.list).filter(Boolean))].sort();
    let items = D.items.filter(i => i.kind === 'todo').map(it => ({ it, d: itemOpen(it) ? currentOcc(it, today) : it.due_date }));
    const toks = tokens(TdS.q);
    items = items.filter(({ it, d }) => {
      if (TdS.list && it.list !== TdS.list) return false;
      if (toks.length && !toks.every(k => fold([it.title, it.note, it.list, it.location].join(' ')).includes(k))) return false;
      if (v === 'done') return !itemOpen(it);
      if (!itemOpen(it)) return false;
      if (v === 'today') return d && (d <= today || (it.repeat === 'none' && it.start_date && it.start_date <= today));
      if (v === 'week') return d && d <= addDays(today, 7);
      if (v === 'imp') return it.priority === 'Cao';
      if (v === 'nodate') return !d;
      return true;
    });
    const done7 = D.items.filter(i => i.kind === 'todo' && i.done_at && i.done_at.slice(0, 10) >= addDays(today, -6)).length + D.item_occurrences.filter(o => o.status === 'done' && o.done_at && o.done_at.slice(0, 10) >= addDays(today, -6)).length;
    const od = D.items.filter(i => i.kind === 'todo' && itemOpen(i)).filter(i => { const d = currentOcc(i, today); return d && d < today; }).length;
    const tdN = D.items.filter(i => i.kind === 'todo' && itemOpen(i) && currentOcc(i, today) === today).length;
    let h = '<div class="kpis four">' + kpi('Quá hạn', od, od ? 'bad' : '') + kpi('Hôm nay', tdN) + kpi('Xong 7 ngày', done7, 'good') + kpi('Chuỗi ngày', this.streak(), '', 'ngày liên tiếp') + '</div>' +
      '<div class="card qadd"><div class="row" style="gap:8px"><input class="f grow" id="qIn" placeholder="Thêm nhanh: Gọi mẹ mai 9h !cao #Gia đình" autocomplete="off"><button class="btn primary" id="qBtn">Thêm</button><button class="btn" id="qFull" title="Biểu mẫu đầy đủ">☰</button></div><div class="chips" id="qPrev"></div>' +
      '<div class="small mute">Ngày: <code>nay</code> <code>mai</code> <code>t6</code> <code>25/1</code> · giờ <code>9h30</code> · <code>!cao</code> · <code>#Danh sách</code> · lặp <code>*ngày</code> <code>*nlv</code> <code>*tuần</code> <code>*tháng</code> kèm <code>từ nay đến 31/3</code> · nơi <code>@Vincom</code> · nhắc <code>^15p,1n</code></div></div>' +
      '<div class="chips scroll">' + [['today', 'Hôm nay'], ['week', '7 ngày'], ['all', 'Tất cả'], ['imp', 'Quan trọng'], ['nodate', 'Không hạn'], ['done', 'Đã xong']].map(([k, l]) => '<span class="chip' + (v === k ? ' on' : '') + '" data-tv="' + k + '">' + l + '</span>').join('') + '</div>' +
      '<div class="row" style="gap:8px;margin:8px 0"><select class="f" id="tdList" style="max-width:48%"><option value="">Mọi danh sách</option>' + lists.map(l => '<option' + (l === TdS.list ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select><input class="f grow" id="tdQ" type="search" placeholder="Tìm việc…" value="' + esc(TdS.q) + '"></div>';
    if (!items.length) h += empty(v === 'today' ? 'Không có việc cho hôm nay 🎉' : 'Không có việc.');
    else if (v === 'done') h += items.sort((a, b) => String(b.it.done_at || '').localeCompare(String(a.it.done_at || ''))).slice(0, 200).map(x => this.row(x.it, x.d, today)).join('') + '<button class="btn block" id="tdClean" style="margin-top:8px">Dọn việc đã xong hơn 30 ngày</button>';
    else {
      const groups = new Map(); items.forEach(x => { const b = this.bucket(x.it, x.d, today); if (!groups.has(b[0])) groups.set(b[0], [b[1], []]); groups.get(b[0])[1].push(x); });
      const po = { Cao: 0, 'Trung bình': 1, 'Thấp': 2 };
      [...groups.keys()].sort((a, b) => a - b).forEach(k => { const [lab, arr] = groups.get(k); arr.sort((a, b) => (a.d || '9').localeCompare(b.d || '9') || (po[a.it.priority] - po[b.it.priority]) || String(a.it.due_time || '99').localeCompare(String(b.it.due_time || '99')));
        h += '<div class="day-h"><span class="' + (k === 0 ? 'bad' : '') + '">' + lab + '</span><span>' + arr.length + '</span></div>' + arr.map(x => this.row(x.it, x.d, today)).join(''); });
    }
    $('#tdBody').innerHTML = h;
    $$('[data-tv]').forEach(c => c.onclick = () => { TdS.view = c.dataset.tv; this.render(false); });
    $('#tdList').onchange = e => { TdS.list = e.target.value; this.render(false); };
    let tm; $('#tdQ').oninput = e => { clearTimeout(tm); tm = setTimeout(() => { TdS.q = e.target.value; this.render(false); setTimeout(() => { const q = $('#tdQ'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 0); }, 300); };
    this.bindRows($('#tdBody'));
    this.bindQuick($('#qIn'), $('#qBtn'), $('#qPrev'));
    $('#qFull').onclick = () => this.form(null, tdParse($('#qIn').value || '', today));
    if ($('#tdClean')) $('#tdClean').onclick = async () => { const old = D.items.filter(i => i.kind === 'todo' && i.status === 'done' && i.done_at && i.done_at.slice(0, 10) < addDays(today, -30)); if (!old.length) return toast('Không có việc nào cần dọn'); if (!await ask('Xóa ' + old.length + ' việc đã xong hơn 30 ngày?', 'Xóa', true)) return; for (const it of old) await remove('items', it); this.render(false); };
  },
  streak() { const days = new Set(D.items.filter(i => i.done_at).map(i => i.done_at.slice(0, 10)).concat(D.item_occurrences.filter(o => o.status === 'done' && o.done_at).map(o => o.done_at.slice(0, 10)))); let n = 0, d = todayStr(); if (!days.has(d)) d = addDays(d, -1); while (days.has(d)) { n++; d = addDays(d, -1); } return n; },
  row(it, d, today) {
    const done = !itemOpen(it) || (it.repeat !== 'none' && d && occState(it, d) === 'done');
    const over = !done && d && d < today, steps = it.steps || [], sd = steps.filter(s => s.done).length;
    const rem = remindList(it);
    const meta = [d ? '<span class="' + (over ? 'bad' : d === today ? 'warn' : '') + '">' + ic('cal') + ' ' + (d === today ? 'Hôm nay' : d === addDays(today, 1) ? 'Ngày mai' : dShort(d)) + (it.due_time ? ' ' + it.due_time : '') + '</span>' : '',
      it.repeat !== 'none' ? '<span>' + ic('repeat') + ' ' + REPL[it.repeat] + (it.repeat_end ? ' đến ' + dShort(it.repeat_end) : '') + '</span>' : (it.start_date && !done && it.start_date < (it.due_date || '9') ? '<span>từ ' + dShort(it.start_date) + '</span>' : ''),
      it.list ? '<span>#' + esc(it.list) + '</span>' : '', steps.length ? '<span>' + sd + '/' + steps.length + ' bước</span>' : '',
      it.location ? '<span>' + ic('pin') + ' ' + esc(it.location) + '</span>' : '', rem.length ? '<span>' + ic('bell') + ' ' + rem.map(offLabel).join(', ') + '</span>' : ''].filter(Boolean).join('');
    return '<div class="td' + (done ? ' done' : '') + (it.priority === 'Cao' ? ' hi' : '') + '" data-it="' + it.id + '" data-d="' + (d || '') + '"><button class="tck" aria-label="Đánh dấu xong">' + (done ? '✓' : '') + '</button><div class="m"><b>' + esc(it.title) + '</b><div class="meta">' + meta + '</div></div></div>';
  },
  bindRows(root) {
    $$('.td', root).forEach(el => {
      const it = byId('items', el.dataset.it);
      $('.tck', el).onclick = e => { e.stopPropagation(); this.tick(it, el.dataset.d); };
      el.onclick = () => it.kind === 'action' ? this.acForm(it) : it.kind === 'milestone' ? this.msForm(it) : this.form(it);
    });
  },
  async tick(it, d) {
    const now = new Date().toISOString();
    if (it.kind === 'action') { const on = it.status !== 'done'; await save('items', Object.assign({}, it, { status: on ? 'done' : 'open', progress: on ? 100 : it.progress === 100 ? 0 : it.progress, done_at: on ? now : null })); App.rerender(); return; }
    if (it.repeat === 'none' || !d) {
      const on = itemOpen(it);
      await save('items', Object.assign({}, it, { status: on ? 'done' : 'open', done_at: on ? now : null }));
      App.rerender();
      toast(on ? '✔ Đã xong' : 'Đã đưa lại vào danh sách', '', 4000);
      if (on) { $('#toast').textContent += ' · chạm để hoàn tác'; $('#toast').onclick = async () => { await save('items', Object.assign({}, byId('items', it.id), { status: 'open', done_at: null })); App.rerender(); $('#toast').hidden = true; }; }
      return;
    }
    const cur = occState(it, d);
    if (cur) { await remove('item_occurrences', byId('item_occurrences', occKey(it.id, d))); if (!itemOpen(it)) await save('items', Object.assign({}, it, { status: 'open', done_at: null })); App.rerender(); toast('Đã bỏ đánh dấu lần ' + dShort(d)); return; }
    await save('item_occurrences', { id: occKey(it.id, d), item_id: it.id, occ_date: d, status: 'done', done_at: now });
    const steps = it.steps || []; if (steps.some(s => s.done)) await save('items', Object.assign({}, byId('items', it.id), { steps: steps.map(s => Object.assign({}, s, { done: false })) }));
    const nx = currentOcc(byId('items', it.id), todayStr());
    if (!nx && it.kind === 'todo') { await save('items', Object.assign({}, byId('items', it.id), { status: 'done', done_at: now })); toast('🎉 Đã hoàn thành cả chuỗi lặp (lần cuối ' + dShort(d) + ')', '', 5000); }
    else toast('✔ Đã xong lần ' + dShort(d) + (nx ? ' – lần tới: ' + dShort(nx) : ''), '', 4000);
    App.rerender();
  },
  bindQuick(inp, btn, prev, onDone) {
    const today = todayStr();
    const show = () => { const p = tdParse(inp.value, today); prev.innerHTML = !inp.value.trim() ? '' : [p.end ? '<span class="chip sm">' + ic('cal') + (p.rep ? ' ' + dShort(p.start) + ' → ' + dShort(p.end) : ' ' + dShort(p.end)) + '</span>' : (p.start ? '<span class="chip sm">từ ' + dShort(p.start) + '</span>' : ''), p.time ? '<span class="chip sm">' + p.time + '</span>' : '', p.pri ? '<span class="chip sm">!' + p.pri + '</span>' : '', p.list ? '<span class="chip sm">#' + esc(p.list) + '</span>' : '', p.rep ? '<span class="chip sm">' + ic('repeat') + ' ' + REPL[p.rep] + (p.end ? ' (' + Core.countOcc({ repeat: p.rep, start_date: p.start, repeat_end: p.end }) + ' lần)' : '') + '</span>' + (p.end ? '' : '<span class="chip sm bad">thiếu "đến …"</span>') : '', p.loc ? '<span class="chip sm">' + ic('pin') + esc(p.loc) + '</span>' : '', p.remind ? '<span class="chip sm">' + ic('bell') + p.remind.split(',').map(x => offLabel(+x)).join(', ') + '</span>' : ''].join(''); };
    inp.addEventListener('input', show);
    const add = async () => {
      const p = tdParse(inp.value, today); if (!p.title) return;
      if (p.rep && !p.end) return toast('Việc lặp lại cần ngày kết thúc – thêm "đến 31/3".', 'bad');
      if (!p.rep && !p.end && TdS.view === 'today') p.end = today;
      const def = remCfg().defaults || [];
      await save('items', { id: uuid(), kind: 'todo', title: p.title, list: p.list || TdS.list || null, priority: p.pri || 'Trung bình', status: 'open', progress: 0, start_date: p.start || null, due_date: p.rep ? null : (p.end || null), due_time: p.time || null, repeat: p.rep || 'none', repeat_end: p.rep ? p.end : null, lunar: false, remind: p.remind || ((p.end || p.start) && def.length ? def.join(',') : null), location: p.loc || null, sort: 0 });
      inp.value = ''; prev.innerHTML = ''; toast('✔ Đã thêm "' + p.title + '"'); onDone ? onDone() : App.rerender();
    };
    btn.onclick = add; inp.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  },
  form(it, pre) {
    const isNew = !it, today = todayStr(), def = remCfg().defaults || [];
    it = it || { id: uuid(), kind: 'todo', title: pre && pre.title || '', list: pre && pre.list || TdS.list || null, priority: pre && pre.pri || 'Trung bình', status: 'open', progress: 0, start_date: pre && pre.start || null, due_date: pre && !pre.rep ? pre.end || null : null, due_time: pre && pre.time || null, repeat: pre && pre.rep || 'none', repeat_end: pre && pre.rep ? pre.end : null, remind: pre && pre.remind || def.join(','), location: pre && pre.loc || null, steps: [], guests: [] };
    const rem = new Set(remindList(it));
    const lists = [...new Set(D.items.map(i => i.list).filter(Boolean))];
    const stepsTxt = (it.steps || []).map(s => (s.done ? '[x] ' : '') + s.t).join('\n');
    const guestsTxt = (it.guests || []).map(g => [g.name, g.phone, g.email].filter(x => x != null).join(' | ')).join('\n');
    openModal('<h3>' + (isNew ? 'Thêm việc' : 'Sửa việc') + '</h3>' +
      '<label class="l" for="tT">Việc</label><input class="f" id="tT" value="' + esc(it.title) + '">' +
      '<div class="two"><div><label class="l" for="tR">Lặp lại</label><select class="f" id="tR">' + REP.map(([k, l]) => '<option value="' + k + '"' + (k === it.repeat ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div><div><label class="l" for="tP">Ưu tiên</label><select class="f" id="tP">' + PRI.map(p => '<option' + (p === it.priority ? ' selected' : '') + '>' + p + '</option>').join('') + '</select></div></div>' +
      '<div class="two"><div><label class="l" id="tSL" for="tS">Bắt đầu</label><input class="f" id="tS" type="date" value="' + esc(it.start_date || '') + '"></div><div><label class="l" id="tEL" for="tE">Hạn</label><input class="f" id="tE" type="date" value="' + esc((it.repeat !== 'none' ? it.repeat_end : it.due_date) || '') + '"><div class="chips" style="margin-top:6px"><span class="chip sm" data-qd="' + today + '">Hôm nay</span><span class="chip sm" data-qd="' + addDays(today, 1) + '">Mai</span><span class="chip sm" data-qd="' + addDays(today, 7) + '">Tuần sau</span><span class="chip sm" data-qd="">Không hạn</span></div></div></div>' +
      '<p class="small mute" id="tRH"></p>' +
      '<div class="two"><div><label class="l" for="tH">Giờ</label><input class="f" id="tH" type="time" value="' + esc(it.due_time || '') + '"></div><div><label class="l" for="tL">Danh sách</label><input class="f" id="tL" list="tLL" value="' + esc(it.list || '') + '"><datalist id="tLL">' + lists.map(l => '<option value="' + esc(l) + '">').join('') + '</datalist></div></div>' +
      '<label class="l">' + ic('bell') + ' Nhắc trước (thông báo đẩy tới điện thoại)</label><div class="chips" id="tRem">' + REMIND_OPTS.map(([m, l]) => '<span class="chip sm' + (rem.has(m) ? ' on' : '') + '" data-rm="' + m + '">' + l + '</span>').join('') + '</div><div class="small mute" id="tRemH"></div>' +
      '<details' + (it.location || it.travel_min || (it.guests || []).length || it.duration_min ? ' open' : '') + '><summary class="l">Địa điểm, thời gian di chuyển, khách mời</summary>' +
      '<div class="two"><div><label class="l" for="tLoc">Địa điểm</label><input class="f" id="tLoc" value="' + esc(it.location || '') + '"></div><div><label class="l" for="tTr">Di chuyển (phút)</label><div class="row" style="gap:6px"><input class="f grow" id="tTr" inputmode="numeric" value="' + esc(it.travel_min || '') + '"><button class="btn sm" id="tTrE" type="button" title="Ước tính bằng Google Maps">' + ic('pin') + ' Ước tính</button></div></div></div><div class="small" id="tTrR"></div>' +
      '<div class="small mute">Mọi mức nhắc được cộng thêm thời gian di chuyển. ' + (it.location ? '<a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(it.location) + '">Mở bản đồ</a>' : '') + '</div>' +
      '<label class="l" for="tDu">Thời lượng (phút)</label><input class="f" id="tDu" inputmode="numeric" value="' + esc(it.duration_min || '') + '">' +
      '<label class="l" for="tG">Khách mời – mỗi dòng: tên | số điện thoại | email</label><textarea class="f" id="tG" rows="2" placeholder="Mẹ | 0912345678">' + esc(guestsTxt) + '</textarea></details>' +
      '<label class="l" for="tSt">Các bước (mỗi dòng một bước, [x] = đã xong)</label><textarea class="f" id="tSt" rows="3">' + esc(stepsTxt) + '</textarea>' +
      '<label class="l" for="tN">Ghi chú</label><textarea class="f" id="tN" rows="2">' + esc(it.note || '') + '</textarea>' +
      '<div class="err-t" id="tEr"></div><div class="acts">' + (isNew ? '' : '<button class="btn danger" id="tDel">Xóa</button>' + ((it.guests || []).length ? '<button class="btn" id="tInv">Mời</button>' : '')) + '<span class="sp"></span><button class="btn" id="tX">Hủy</button><button class="btn primary" id="tOk">Lưu</button></div>', () => {
      const gen = $('#modalBody').dataset.gen;
      const upd = () => {
        if ($('#modalBody').dataset.gen !== gen || !$('#tR')) return;   // trình nghe của cửa sổ cũ
        const r = $('#tR').value, isRep = r !== 'none', s = $('#tS').value, e = $('#tE').value;
        $('#tSL').innerHTML = isRep ? 'Bắt đầu lặp <b class="bad">*</b>' : 'Bắt đầu <small class="mute">(không bắt buộc)</small>';
        $('#tEL').innerHTML = isRep ? 'Kết thúc lặp <b class="bad">*</b>' : 'Hạn';
        if (isRep && !s && !e) $('#tS').value = today;
        const s2 = $('#tS').value;
        $('#tRH').innerHTML = isRep ? (s2 && e ? (e < s2 ? '<span class="bad">Ngày kết thúc phải sau ngày bắt đầu.</span>' : ic('repeat') + ' Nhắc <b>' + Core.countOcc({ repeat: r, start_date: s2, repeat_end: e }) + ' lần</b> từ ' + dShort(s2) + ' đến ' + dShort(e) + ' – ngoài khoảng này không nhắc nữa.') : 'Chọn ngày bắt đầu và ngày kết thúc để giới hạn số lần nhắc.') : (s2 && e ? (e < s2 ? '<span class="bad">Hạn phải từ ngày bắt đầu trở đi.</span>' : 'Thực hiện ' + (Core.diffDays(s2, e) + 1) + ' ngày, từ ' + dShort(s2) + ' đến ' + dShort(e) + '.') : '');
        const offs = $$('#tRem .on').map(x => +x.dataset.rm), tr = +$('#tTr').value || 0, d = isRep ? (s2 ? Core.nextOcc({ repeat: r, start_date: s2, repeat_end: e }, s2 > today ? s2 : today) : '') : e;
        const h = $('#tH').value || remCfg().hour || '08:00';
        $('#tRemH').innerHTML = offs.length && d ? 'Lần ' + dShort(d) + ': chuông reo ' + offs.sort((a, b) => b - a).map(o => { const t = new Date(d + 'T' + h + ':00'); t.setMinutes(t.getMinutes() - o - tr); return (ymd(t) === d ? '' : dShort(ymd(t)) + ' ') + pad(t.getHours()) + ':' + pad(t.getMinutes()); }).join(', ') + (tr ? ' (đã cộng ' + tr + ' phút di chuyển)' : '') + (!$('#tH').value ? ' · việc không ghi giờ nhắc theo giờ mặc định ' + h : '') : (offs.length ? 'Chọn ngày để có nhắc.' : 'Không nhắc.');
      };
      $('#modalBody').addEventListener('input', upd); $('#modalBody').addEventListener('change', upd);
      $$('#tRem [data-rm]').forEach(c => c.onclick = () => { c.classList.toggle('on'); UI.modalDirty = true; upd(); });
      $$('[data-qd]').forEach(c => c.onclick = () => { $('#tE').value = c.dataset.qd; upd(); });
      upd(); if (isNew && window.innerWidth > 700) $('#tT').focus();
      $('#tX').onclick = closeModal;
      $('#tTrE').onclick = async () => {
        const out = $('#tTrR'); out.className = 'small mute'; out.textContent = 'Đang hỏi Google Maps…';
        try {
          const r = await travelEstimate($('#tLoc').value.trim(), $('#tE').value || $('#tS').value || todayStr(), $('#tH').value);
          const buf = Math.ceil(r.minutes * 1.15 / 5) * 5;   // cộng ~15% dự phòng, làm tròn 5 phút
          $('#tTr').value = buf; UI.modalDirty = true;
          out.className = 'small good'; out.textContent = '≈ ' + r.minutes + ' phút, ' + fmtD(r.km, 1) + ' km' + (r.via ? ' qua ' + r.via : '') + (r.traffic ? ' (đã tính kẹt xe giờ khởi hành)' : '') + ' → ghi ' + buf + ' phút (cộng dự phòng). Đến: ' + r.to;
        } catch (err) { out.className = 'small bad'; out.textContent = err.message; }
      };
      if ($('#tInv')) $('#tInv').onclick = () => invite(it);
      if ($('#tDel')) $('#tDel').onclick = async () => { if (!await ask('Xóa việc "' + it.title + '"?', 'Xóa', true)) return; await remove('items', it); closeModal(); App.rerender(); };
      $('#tOk').onclick = async () => {
        const title = $('#tT').value.trim(), r = $('#tR').value, s = $('#tS').value || null, e = $('#tE').value || null;
        if (!title) return $('#tEr').textContent = 'Nhập nội dung việc.';
        if (r !== 'none' && (!s || !e)) return $('#tEr').textContent = 'Việc lặp lại cần cả ngày bắt đầu và ngày kết thúc.';
        if (s && e && e < s) return $('#tEr').textContent = 'Ngày kết thúc (hạn) phải từ ngày bắt đầu trở đi.';
        if (r !== 'none' && !Core.countOcc({ repeat: r, start_date: s, repeat_end: e })) return $('#tEr').textContent = 'Không có lần lặp nào trong khoảng đã chọn.';
        const guests = $('#tG').value.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const p = x.split('|').map(y => y.trim()); return { name: p[0] || '', phone: p[1] || '', email: p[2] || '' }; });
        const steps = $('#tSt').value.split('\n').map(x => x.trim()).filter(Boolean).map(x => ({ t: x.replace(/^\[x\]\s*/i, ''), done: /^\[x\]/i.test(x) }));
        const row = Object.assign({}, it, { title, repeat: r, priority: $('#tP').value, start_date: s, due_date: r === 'none' ? e : null, repeat_end: r === 'none' ? null : e, due_time: $('#tH').value || null, list: $('#tL').value.trim() || null,
          remind: $$('#tRem .on').map(x => x.dataset.rm).join(',') || null, location: $('#tLoc').value.trim() || null, travel_min: +$('#tTr').value || null, duration_min: +$('#tDu').value || null, guests, steps, note: $('#tN').value.trim() || null });
        if (!isNew && it.status === 'done' && r !== 'none' && currentOcc(row, today)) { row.status = 'open'; row.done_at = null; }
        await save('items', row); closeModal(); App.rerender();
        toast('✔ Đã lưu' + (row.remind && !setting('push_public_key') ? ' – bật thông báo đẩy ở Cài đặt để điện thoại đổ chuông' : ''), '', 3500);
        if (guests.some(g => g.phone) && isNew) setTimeout(() => invite(row), 300);
      };
    });
  },

  /* ================= LỊCH MỐC ================= */
  milestones() {
    const today = todayStr();
    const ms = D.items.filter(i => i.kind === 'milestone').map(it => ({ it, d: currentOcc(it, today) })).filter(x => !TdS.msGroup || x.it.list === TdS.msGroup);
    ms.sort((a, b) => (a.d || '9').localeCompare(b.d || '9'));
    const groups = [...new Set(D.items.filter(i => i.kind === 'milestone').map(i => i.list).filter(Boolean))];
    const in30 = ms.filter(x => x.d && x.d <= addDays(today, 30));
    const nextGio = ms.find(x => x.d && (x.it.list === 'Ngày giỗ' || /^giỗ/i.test(x.it.title)));
    $('#tdBody').innerHTML = '<div class="kpis four">' + kpi('Trong 30 ngày', in30.length) + kpi('Tổng tiền dự kiến 30 ngày', fmtS(sum(in30, x => x.it.amount))) + kpi('Ngày giỗ gần nhất', nextGio ? dShort(nextGio.d) : '–', '', nextGio ? esc(nextGio.it.title) : '') + kpi('Tổng số mốc', D.items.filter(i => i.kind === 'milestone').length) + '</div>' +
      '<div class="chips scroll"><span class="chip' + (!TdS.msGroup ? ' on' : '') + '" data-mg="">Tất cả</span>' + groups.map(g => '<span class="chip' + (g === TdS.msGroup ? ' on' : '') + '" data-mg="' + esc(g) + '">' + esc(g) + '</span>').join('') + '</div>' +
      (ms.length ? ms.map(({ it, d }) => { const k = d ? Core.diffDays(today, d) : null, st = d && occState(it, d);
        return '<div class="ms link" data-it="' + it.id + '"><div class="when ' + (k === 0 ? 'bad' : k != null && k <= 3 ? 'warn' : '') + '"><b>' + (d ? d.slice(8, 10) : '–') + '</b><small>' + (d ? 'th ' + +d.slice(5, 7) : '') + '</small></div><div class="m"><b>' + esc(it.title) + '</b><div class="meta"><span>' + esc(it.list || '') + '</span>' + (it.lunar ? '<span>' + it.lunar_day + '/' + it.lunar_month + ' ÂL</span>' : '') + (d ? '<span>' + dLabel(d).split(',')[0] + '</span>' : '') + (it.amount ? '<span>' + fmtS(it.amount) + '</span>' : '') + (it.owner ? '<span>' + esc(it.owner) + '</span>' : '') + '</div></div><div class="cnt">' + (st ? '<span class="good">✓ ' + (st === 'done' ? 'xong' : 'bỏ qua') + '</span>' : k === 0 ? '<b class="bad">Hôm nay</b>' : k != null ? 'còn <b>' + k + '</b> ngày' : '') + '</div></div>'; }).join('') : empty('Chưa có mốc. Bấm + để thêm sinh nhật, ngày giỗ, phí bảo hiểm…'));
    $$('[data-mg]').forEach(c => c.onclick = () => { TdS.msGroup = c.dataset.mg; this.render(false); });
    $$('.ms').forEach(el => el.onclick = () => this.msForm(byId('items', el.dataset.it)));
  },
  msForm(it) {
    const isNew = !it, today = todayStr(), mr = remCfg().milestoneDays || 3;
    it = it || { id: uuid(), kind: 'milestone', repeat: 'yearly', lunar: false, remind: String(mr * 1440), list: 'Sinh nhật' };
    const sd = it.start_date ? Core.parseD(it.start_date) : new Date();
    const cur = !isNew ? currentOcc(it, today) : null, st = cur && occState(it, cur);
    const row = { title: it.title, list: it.list, cal: it.lunar ? 'Âm' : 'Dương', repeat: it.repeat, day: it.lunar ? it.lunar_day : sd.getDate(), month: it.lunar ? it.lunar_month : sd.getMonth() + 1, year: it.repeat === 'none' ? sd.getFullYear() : null, amount: it.amount, owner: it.owner, days: remindList(it).length ? Math.round(Math.max(...remindList(it)) / 1440) : '', note: it.note };
    formModal({
      title: isNew ? 'Thêm mốc' : 'Sửa mốc', row,
      intro: cur ? 'Lần tới: <b>' + dLabel(cur) + '/' + cur.slice(0, 4) + '</b>' + (it.lunar ? ' (' + Core.lunarLabel(cur) + ')' : '') + (movedFrom(it, cur) ? ' · <span class="warn">đã dời từ ' + dShort(movedFrom(it, cur)) + '</span>' : '') + (st ? ' · <span class="good">đã đánh dấu ' + (st === 'done' ? 'xong' : 'bỏ qua') + '</span>' : '') : '',
      fields: [{ k: 'title', label: 'Sự kiện', req: true }, { k: 'list', label: 'Nhóm', list: () => [...new Set(MS_GROUPS.concat(D.items.filter(i => i.kind === 'milestone').map(i => i.list).filter(Boolean)))], half: true },
        { k: 'repeat', label: 'Lặp lại', type: 'select', req: true, opts: [['yearly', 'Hằng năm'], ['monthly', 'Hằng tháng'], ['none', 'Một lần']], half: true },
        { k: 'cal', label: 'Lịch', type: 'select', req: true, opts: ['Dương', 'Âm'], half: true, show: v => v.repeat === 'yearly' },
        { k: 'day', label: 'Ngày', type: 'number', req: true, half: true }, { k: 'month', label: 'Tháng', type: 'number', half: true, show: v => v.repeat !== 'monthly' }, { k: 'year', label: 'Năm', type: 'number', half: true, show: v => v.repeat === 'none' },
        { k: 'amount', label: 'Số tiền dự kiến', type: 'money', half: true }, { k: 'owner', label: 'Người phụ trách', half: true },
        { k: 'days', label: 'Nhắc trước (ngày)', type: 'number', help: 'Thông báo đẩy lúc ' + (remCfg().hour || '08:00') + ' của ngày đó và đúng ngày mốc' }, { k: 'note', label: 'Ghi chú', type: 'textarea' }],
      onChange: (v, body) => { const h = $('#msPrev', body) || (() => { const d = document.createElement('div'); d.id = 'msPrev'; d.className = 'small good'; $('#fmE', body).before(d); return d; })(); const x = this.msBuild(it, v); h.textContent = x.error ? '' : (x.row ? 'Lần tới: ' + (Core.nextOcc(x.row, today, 800) ? dLabel(Core.nextOcc(x.row, today, 800)) + '/' + Core.nextOcc(x.row, today, 800).slice(0, 4) : '–') : ''); },
      buttons: cur && !st ? '<button class="btn" id="msDone">Xong lần này</button><button class="btn" id="msSkip">Bỏ qua lần này</button><button class="btn" id="msMove">Dời lịch</button>' + (movedFrom(it, cur) ? '<button class="btn" id="msUnmove">Hủy dời</button>' : '') : st ? '<button class="btn" id="msUndo">Bỏ đánh dấu</button>' : '',
      onDelete: isNew ? null : async () => { await remove('items', it); App.rerender(); },
      onSave: async v => { const x = this.msBuild(it, v); if (x.error) return x.error; await save('items', x.row); App.rerender(); },
      bind: () => {
        const mark = async s => { await save('item_occurrences', { id: occKey(it.id, cur), item_id: it.id, occ_date: cur, status: s, done_at: new Date().toISOString() }); closeModal(); App.rerender(); toast(s === 'done' ? '✔ Đã xong ' + it.title : 'Đã bỏ qua lần này'); };
        if ($('#msDone')) $('#msDone').onclick = () => mark('done');
        if ($('#msSkip')) $('#msSkip').onclick = () => mark('skipped');
        if ($('#msUndo')) $('#msUndo').onclick = async () => { await remove('item_occurrences', byId('item_occurrences', occKey(it.id, cur))); closeModal(); App.rerender(); };
        if ($('#msMove')) $('#msMove').onclick = () => this.moveForm(it, cur);
        if ($('#msUnmove')) $('#msUnmove').onclick = async () => { const f = movedFrom(it, cur); await remove('item_occurrences', byId('item_occurrences', occKey(it.id, f))); closeModal(); App.rerender(); toast('Đã trả về ngày ' + dShort(f)); };
      }
    });
  },
  /** Dời một lần của mốc/việc lặp sang ngày khác: lần cũ ghi "đã dời", ngày mới thành lần cần làm (có nhắc) */
  moveForm(it, cur) {
    const today = todayStr();
    formModal({ title: 'Dời lịch: ' + it.title, intro: 'Lần đang dời: <b>' + dLabel(cur) + '/' + cur.slice(0, 4) + '</b>. Các lần sau vẫn giữ lịch cũ.' + (it.remind ? ' Thông báo đẩy sẽ nhắc theo ngày mới.' : ''),
      row: { to: addDays(cur < today ? today : cur, 1), time: it.due_time || '' },
      fields: [{ k: 'to', label: 'Sang ngày', type: 'date', req: true, half: true }, { k: 'note', label: 'Lý do (không bắt buộc)', half: true }],
      extra: '<div class="chips">' + [['+1 ngày', 1], ['+3 ngày', 3], ['+1 tuần', 7], ['Cuối tuần', 'w']].map(([l, k]) => '<span class="chip sm" data-mv="' + k + '">' + l + '</span>').join('') + '</div>',
      bind: body => $$('[data-mv]', body).forEach(c => c.onclick = () => { const k = c.dataset.mv, base = cur < today ? today : cur; $('#ff_to').value = k === 'w' ? addDays(base, (6 - Core.dow(base) + 7) % 7 || 7) : addDays(base, +k); }),
      onSave: async v => {
        if (v.to === cur) return 'Chọn ngày khác ngày đang dời.';
        if (v.to < today) return 'Ngày mới phải từ hôm nay trở đi.';
        const orig = movedFrom(it, cur) || cur;   // dời tiếp một lần đã dời: sửa luôn bản ghi gốc
        await save('item_occurrences', { id: occKey(it.id, orig), item_id: it.id, occ_date: orig, status: 'moved', moved_to: v.to, note: v.note || null, done_at: new Date().toISOString() });
        App.rerender(); toast('Đã dời ' + it.title + ' sang ' + dLabel(v.to));
      } });
  },
  msBuild(it, v) {
    const day = Math.round(+v.day), month = Math.round(+v.month || 1), lunar = v.repeat === 'yearly' && v.cal === 'Âm';
    if (!(day >= 1 && day <= (lunar ? 30 : 31))) return { error: 'Ngày không hợp lệ.' };
    if (v.repeat !== 'monthly' && !(month >= 1 && month <= 12)) return { error: 'Tháng từ 1 đến 12.' };
    let start;
    if (v.repeat === 'none') { const y = Math.round(+v.year || new Date().getFullYear()); if (day > Core.dim(y, month)) return { error: 'Tháng ' + month + '/' + y + ' không có ngày ' + day + '.' }; start = y + '-' + pad(month) + '-' + pad(day); }
    else if (v.repeat === 'monthly') start = '2020-01-' + pad(day);
    else if (lunar) start = Core.fromLunar(day, month, 2020, false) || '2020-01-01';
    else start = '2020-' + pad(month) + '-' + pad(Math.min(day, Core.dim(2020, month)));
    const days = v.days == null ? null : Math.max(0, Math.round(v.days));
    return { row: Object.assign({}, it, { title: v.title, list: v.list || null, repeat: v.repeat, lunar, lunar_day: lunar ? day : null, lunar_month: lunar ? month : null, start_date: start, due_date: null, repeat_end: null, amount: v.amount, owner: v.owner || null, remind: days == null ? null : (days ? days * 1440 + ',0' : '0'), note: v.note || null }) };
  },

  /* ================= HÀNH ĐỘNG ================= */
  actions() {
    const today = todayStr(), f = TdS.acFilter, ym = ymNow();
    const all = D.items.filter(i => i.kind === 'action');
    const list = all.filter(it => f === 'all' ? true : f === 'done' ? it.status === 'done' : f === 'doing' ? it.status === 'doing' : f === 'over' ? itemOpen(it) && it.due_date && it.due_date < today : f === 'month' ? itemOpen(it) && it.due_date && it.due_date.slice(0, 7) === ym : itemOpen(it));
    const areas = groupBy(all, it => it.area || 'Khác');
    $('#tdBody').innerHTML = '<div class="card"><h2>Tiến độ theo lĩnh vực</h2>' + [...areas].map(([a, arr]) => { const p = sum(arr, x => x.status === 'done' ? 100 : x.progress) / arr.length / 100; return '<div class="cat"><div class="row"><span class="grow">' + esc(a) + '</span><span class="small mute">' + arr.filter(x => x.status === 'done').length + '/' + arr.length + '</span><b>' + Math.round(p * 100) + '%</b></div>' + bar(p, 'good') + '</div>'; }).join('') + (all.length ? '' : empty('Chưa có hành động.')) + '</div>' +
      '<div class="chips scroll">' + [['todo', 'Cần làm'], ['over', 'Quá hạn'], ['month', 'Hạn trong tháng'], ['doing', 'Đang làm'], ['done', 'Hoàn thành'], ['all', 'Tất cả']].map(([k, l]) => '<span class="chip' + (f === k ? ' on' : '') + '" data-af="' + k + '">' + l + '</span>').join('') + '</div>' +
      list.sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9')).map(it => { const over = itemOpen(it) && it.due_date && it.due_date < today, soon = itemOpen(it) && it.due_date && it.due_date <= addDays(today, 14);
        return '<div class="ac ' + (it.status === 'done' ? 'ok' : over ? 'over' : soon ? 'soon' : '') + '" data-it="' + it.id + '"><div class="row"><b class="grow">' + esc(it.title) + '</b><span class="pill">' + ST_L[it.status] + '</span></div><div class="meta"><span>' + esc(it.area || '') + (it.goal_code ? ' · ' + esc(it.goal_code) : '') + '</span>' + (it.owner ? '<span>' + esc(it.owner) + '</span>' : '') + (it.due_date ? '<span class="' + (over ? 'bad' : '') + '">hạn ' + dFull(it.due_date) + '</span>' : '') + (it.priority ? '<span>' + esc(it.priority.split(' - ')[0]) + '</span>' : '') + '</div>' + bar((it.status === 'done' ? 100 : it.progress) / 100, 'good') + (it.done_when ? '<div class="small mute">Xong khi: ' + esc(it.done_when) + '</div>' : '') + '</div>'; }).join('') + (list.length ? '' : empty('Không có hành động phù hợp.'));
    $$('[data-af]').forEach(c => c.onclick = () => { TdS.acFilter = c.dataset.af; this.render(false); });
    $$('.ac').forEach(el => el.onclick = () => this.acForm(byId('items', el.dataset.it)));
  },
  acForm(it) {
    const isNew = !it;
    it = it || { id: uuid(), kind: 'action', status: 'open', progress: 0, priority: 'B - Quan trọng', repeat: 'none', start_date: todayStr() };
    const areas = [...new Set(D.phases.map(p => p.area).concat(D.items.filter(i => i.kind === 'action').map(i => i.area)).filter(Boolean))];
    formModal({
      title: isNew ? 'Thêm hành động' : 'Sửa hành động', row: it,
      fields: [{ k: 'title', label: 'Hành động cụ thể', req: true }, { k: 'area', label: 'Lĩnh vực', list: () => areas, half: true }, { k: 'goal_code', label: 'Mã mục tiêu', list: () => D.phases.map(p => p.code), half: true },
        { k: 'done_when', label: 'Xong khi…', type: 'textarea', rows: 2 }, { k: 'owner', label: 'Người phụ trách', half: true }, { k: 'priority', label: 'Ưu tiên', type: 'select', opts: AC_PRI, half: true },
        { k: 'start_date', label: 'Bắt đầu', type: 'date', half: true }, { k: 'due_date', label: 'Hạn chót', type: 'date', half: true },
        { k: 'status', label: 'Trạng thái', type: 'select', req: true, opts: Object.entries(ST_L), half: true }, { k: 'progress', label: '% tiến độ', type: 'number', half: true }, { k: 'note', label: 'Ghi chú / vướng mắc', type: 'textarea' }],
      onDelete: isNew ? null : async () => { await remove('items', it); App.rerender(); },
      onSave: async v => {
        if (v.start_date && v.due_date && v.due_date < v.start_date) return 'Hạn chót phải sau ngày bắt đầu.';
        let p = v.progress == null ? 0 : Math.round(v.progress); if (p < 0 || p > 100) return '% tiến độ từ 0 đến 100.';
        if (v.status === 'done') p = 100;
        await save('items', Object.assign({}, it, v, { progress: p, done_at: v.status === 'done' ? (it.done_at || new Date().toISOString()) : null, remind: it.remind || (v.due_date ? String(remCfg().milestoneDays * 1440 || 4320) : null) }));
        App.rerender();
      }
    });
  },

  /* ================= Khối ở trang Tổng quan ================= */
  homeBlock(root) {
    const today = todayStr();
    const items = D.items.filter(i => i.kind === 'todo' && itemOpen(i)).map(it => ({ it, d: currentOcc(it, today) })).filter(x => x.d && x.d <= today).sort((a, b) => a.d.localeCompare(b.d));
    const ms = D.items.filter(i => i.kind === 'milestone').map(it => ({ it, d: currentOcc(it, today) })).filter(x => x.d && x.d <= addDays(today, 7) && !occState(x.it, x.d)).sort((a, b) => a.d.localeCompare(b.d));
    root.innerHTML = '<div class="card"><div class="row"><h2 class="grow">Việc hôm nay</h2><a class="small" data-go="todo">Tất cả ›</a></div>' +
      (items.length ? items.slice(0, 8).map(x => this.row(x.it, x.d, today)).join('') : '<div class="small mute">Không có việc đến hạn hôm nay.</div>') +
      (ms.length ? '<div class="day-h"><span>Mốc trong 7 ngày</span></div>' + ms.map(({ it, d }) => '<div class="row small al2" data-go="todo"><span class="grow">' + esc(it.title) + '</span><span class="' + (d === today ? 'bad' : 'mute') + '">' + (d === today ? 'hôm nay' : dShort(d)) + '</span></div>').join('') : '') +
      '<div class="row" style="gap:8px;margin-top:10px"><input class="f grow" id="hqIn" placeholder="Thêm việc cho hôm nay…"><button class="btn primary" id="hqBtn">Thêm</button></div><div class="chips" id="hqPrev"></div></div>';
    this.bindRows(root);
    const v0 = TdS.view; TdS.view = 'today';
    this.bindQuick($('#hqIn'), $('#hqBtn'), $('#hqPrev'), () => App.rerender());
    TdS.view = v0;
  }
};

/* ---------------- Mời khách: SMS / Zalo / Gọi / Email ---------------- */
function invite(it) {
  const d = it.repeat !== 'none' ? currentOcc(it, todayStr()) : it.due_date;
  const txt = 'Mời anh/chị: ' + it.title + (d ? ' – ' + dLabel(d) + '/' + d.slice(0, 4) : '') + (it.due_time ? ' lúc ' + it.due_time : '') + (it.location ? ' tại ' + it.location + ' (bản đồ: https://maps.google.com/?q=' + encodeURIComponent(it.location) + ')' : '') + '.';
  const gs = (it.guests || []).filter(g => g.phone || g.email);
  openModal('<h3>Mời tham gia</h3><p class="small mute">App soạn sẵn lời mời – anh bấm gửi trong ứng dụng nhắn tin. Zalo không cho điền sẵn nội dung nên lời mời được sao chép để anh dán.</p><textarea class="f" id="ivT" rows="4">' + esc(txt) + '</textarea>' +
    gs.map((g, i) => '<div class="list-i"><div class="m"><b>' + esc(g.name || g.phone || g.email) + '</b><div class="small mute">' + esc([g.phone, g.email].filter(Boolean).join(' · ')) + '</div></div>' + (g.phone ? '<button class="btn sm" data-iv="sms" data-i="' + i + '">SMS</button><button class="btn sm" data-iv="zalo" data-i="' + i + '">Zalo</button><a class="btn sm" href="tel:' + esc(g.phone) + '">Gọi</a>' : '') + (g.email ? '<button class="btn sm" data-iv="mail" data-i="' + i + '">Email</button>' : '') + '</div>').join('') +
    '<div class="acts"><span class="sp"></span><button class="btn" id="ivX">Đóng</button></div>', () => {
    $('#ivX').onclick = closeModal;
    $$('[data-iv]').forEach(b => b.onclick = async () => {
      const g = gs[+b.dataset.i], t = $('#ivT').value, ph = String(g.phone || '').replace(/[^\d+]/g, '');
      if (b.dataset.iv === 'sms') location.href = 'sms:' + ph + (/iPhone|iPad|Mac/.test(navigator.userAgent) ? '&' : '?') + 'body=' + encodeURIComponent(t);
      else if (b.dataset.iv === 'mail') location.href = 'mailto:' + g.email + '?subject=' + encodeURIComponent(it.title) + '&body=' + encodeURIComponent(t);
      else { try { await navigator.clipboard.writeText(t); toast('Đã sao chép lời mời – dán vào khung chat Zalo'); } catch (e) { } window.open('https://zalo.me/' + ph.replace(/^\+84/, '0'), '_blank'); }
    });
  });
}
