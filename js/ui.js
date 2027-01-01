/* =====================================================================
   GIAO DIỆN DÙNG CHUNG: định dạng, thông báo, cửa sổ, biểu mẫu, biểu đồ
   ===================================================================== */
const Views = {};            // mỗi màn hình: Views.x = { title, render(first, params), fab?, parent? }
const { pad, ymd, parseD, addDays, parseMoney } = Core;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const todayStr = () => ymd(new Date());
const ymNow = () => todayStr().slice(0, 7);
const dimYm = ym => Core.dim(+ym.slice(0, 4), +ym.slice(5, 7));
const addMonth = (ym, k) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const ymLabel = ym => 'Tháng ' + (+ym.slice(5, 7)) + '/' + ym.slice(0, 4);
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WDL = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const dLabel = s => { if (!s) return ''; const d = parseD(s); return WDL[d.getDay()] + ', ' + d.getDate() + '/' + (d.getMonth() + 1); };
const dShort = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + (s.slice(0, 4) !== todayStr().slice(0, 4) ? '/' + s.slice(2, 4) : '') : '';
const dFull = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
const fmt = n => Math.round(+n || 0).toLocaleString('vi-VN');
const fmtD = (n, k) => (+n || 0).toLocaleString('vi-VN', { maximumFractionDigits: k == null ? 2 : k });
const fmtS = n => { n = +n || 0; const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ' : a >= 1e6 ? (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr' : fmt(n); };
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const sum = (arr, f) => arr.reduce((s, x) => s + (+(f ? f(x) : x) || 0), 0);
const groupBy = (arr, f) => { const m = new Map(); arr.forEach(x => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; };
const dl = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

/* ---------------- Biểu tượng ---------------- */
const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  tx: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  habit: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  todo: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 10l2 2 4-4M8 16h8"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  report: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  plan: '<path d="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z"/>',
  book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  repeat: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
  pin: '<path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>', down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  warn: '<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
  dl: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>'
};
const ic = (n, cls) => '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24">' + (ICONS[n] || '') + '</svg>';

/* ---------------- Thông báo nhỏ ---------------- */
let toastT;
function toast(msg, kind, ms) { const t = $('#toast'); t.textContent = msg; t.className = 'toast ' + (kind || ''); t.hidden = false; t.onclick = null; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms || (kind === 'bad' ? 6000 : 2600)); }

/* ---------------- Cửa sổ (chống đóng nhầm khi bôi chữ kéo ra ngoài) ---------------- */
const UI = { modalDirty: false, stale: false };
let downTarget = null;
document.addEventListener('pointerdown', e => { downTarget = e.target; }, true);
const backdropClick = (e, el) => e.target === el && downTarget === el;
function openModal(html, bind, wide) {
  const b = $('#modalBody'); b.dataset.gen = (+b.dataset.gen || 0) + 1; b.innerHTML = html; b.classList.toggle('wide', !!wide); $('#modal').hidden = false; UI.modalDirty = false;
  bind && bind(b);
}
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; UI.modalDirty = false; if (UI.stale) { UI.stale = false; App.rerender(); } }
function initModal() {
  $('#modalBody').addEventListener('input', () => { UI.modalDirty = true; });
  $('#modal').addEventListener('click', async e => {
    if (!backdropClick(e, $('#modal'))) return;
    if (UI.modalDirty && !await ask('Đóng cửa sổ và bỏ dữ liệu đang nhập?', 'Bỏ dữ liệu')) return;
    closeModal();
  });
  window.addEventListener('beforeunload', e => { if (UI.modalDirty && !$('#modal').hidden) { e.preventDefault(); e.returnValue = ''; } });
}
function ask(msg, ok, danger) {
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'modal'; w.style.zIndex = 40; w.style.alignItems = 'center';
    w.innerHTML = '<div class="sheet" style="max-width:420px;border-radius:18px"><p style="margin:4px 0 0;white-space:pre-line">' + esc(msg) + '</p><div class="acts"><span class="sp"></span><button class="btn" data-a="0">Hủy</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-a="1">' + esc(ok || 'Đồng ý') + '</button></div></div>';
    w.addEventListener('click', e => { const a = e.target.dataset && e.target.dataset.a; if (a !== undefined || backdropClick(e, w)) { w.remove(); res(a === '1'); } });
    document.body.appendChild(w);
  });
}

/* =====================================================================
   BIỂU MẪU TỔNG QUÁT
   fields: [{k, label, type, opts, req, ph, help, half, min, max, show(v)}]
   type: text | textarea | number | money | date | month | time | select | check | lines
   ===================================================================== */
function fieldHtml(f, v) {
  const id = 'ff_' + f.k, val = v == null ? '' : v;
  const lab = '<label class="l" for="' + id + '">' + esc(f.label) + (f.req ? ' <b class="bad">*</b>' : '') + '</label>';
  let inp;
  switch (f.type) {
    case 'textarea': inp = '<textarea class="f" id="' + id + '" rows="' + (f.rows || 3) + '" placeholder="' + esc(f.ph || '') + '">' + esc(val) + '</textarea>'; break;
    case 'lines': inp = '<textarea class="f" id="' + id + '" rows="' + (f.rows || 3) + '" placeholder="' + esc(f.ph || '') + '">' + esc(Array.isArray(val) ? val.join('\n') : val) + '</textarea>'; break;
    case 'select': inp = '<select class="f" id="' + id + '">' + (f.req ? '' : '<option value="">–</option>') + (typeof f.opts === 'function' ? f.opts() : f.opts).map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(ov) + '"' + (String(ov) === String(val) ? ' selected' : '') + '>' + esc(ol) + '</option>'; }).join('') + '</select>'; break;
    case 'checks': { const sel = new Set(Array.isArray(val) ? val : []); const opts = typeof f.opts === 'function' ? f.opts() : f.opts;
      return lab + '<div class="checks" id="' + id + '">' + (opts.length ? opts.map(o => { const [ov, ol, sub] = Array.isArray(o) ? o : [o, o]; return '<label class="ck-row"><input type="checkbox" value="' + esc(ov) + '"' + (sel.has(ov) ? ' checked' : '') + '> <span>' + esc(ol) + (sub ? ' <span class="small mute">' + esc(sub) + '</span>' : '') + '</span></label>'; }).join('') : '<div class="small mute">' + esc(f.none || 'Chưa có mục nào') + '</div>') + '</div>' + (f.help ? '<div class="small mute">' + esc(f.help) + '</div>' : ''); }
    case 'check': return '<label class="ck-row"><input type="checkbox" id="' + id + '"' + (val ? ' checked' : '') + '> ' + esc(f.label) + '</label>' + (f.help ? '<div class="small mute">' + esc(f.help) + '</div>' : '');
    case 'money': inp = '<input class="f" id="' + id + '" inputmode="decimal" autocomplete="off" value="' + (val === '' ? '' : esc(fmt(val))) + '" placeholder="' + esc(f.ph || '65k · 1,5tr') + '"><div class="small mute" data-mh="' + id + '"></div>'; break;
    case 'date': inp = '<input class="f" id="' + id + '" type="date" value="' + esc(val) + '">'; break;
    case 'month': inp = '<input class="f" id="' + id + '" type="month" value="' + esc(String(val).slice(0, 7)) + '">'; break;
    case 'time': inp = '<input class="f" id="' + id + '" type="time" value="' + esc(val) + '">'; break;
    case 'number': inp = '<input class="f" id="' + id + '" inputmode="decimal" value="' + esc(val) + '" placeholder="' + esc(f.ph || '') + '">'; break;
    default: inp = '<input class="f" id="' + id + '" value="' + esc(val) + '" placeholder="' + esc(f.ph || '') + '" autocomplete="off"' + (f.list ? ' list="' + id + '_l"' : '') + '>' + (f.list ? '<datalist id="' + id + '_l">' + f.list().map(o => '<option value="' + esc(o) + '">').join('') + '</datalist>' : '');
  }
  return lab + inp + (f.help ? '<div class="small mute">' + esc(f.help) + '</div>' : '');
}
function readField(f) {
  const el = $('#ff_' + f.k); if (!el) return undefined;
  if (f.type === 'checks') return $$('input[type=checkbox]', el).filter(x => x.checked).map(x => x.value);
  const v = el.type === 'checkbox' ? el.checked : el.value.trim();
  if (f.type === 'money') return v === '' ? null : parseMoney(v);
  if (f.type === 'number') return v === '' ? null : parseFloat(v.replace(',', '.'));
  if (f.type === 'month') return v ? v + '-01' : null;
  if (f.type === 'lines') return v ? v.split('\n').map(x => x.trim()).filter(Boolean) : [];
  if (f.type === 'check') return v;
  return v === '' ? null : v;
}
/** Cửa sổ biểu mẫu. onSave(vals) → trả về false/thông báo lỗi để giữ cửa sổ */
function formModal(o) {
  const row = o.row || {};
  let html = '<h3>' + esc(o.title) + '</h3>' + (o.intro ? '<p class="small mute">' + o.intro + '</p>' : '');
  let pend = [];
  const flush = () => { if (pend.length) { html += pend.length === 2 ? '<div class="two">' + pend.map(x => '<div>' + x + '</div>').join('') + '</div>' : '<div>' + pend[0] + '</div>'; pend = []; } };
  o.fields.forEach(f => {
    const v = row[f.k] !== undefined ? row[f.k] : f.def;
    const h = '<div class="fw" data-fk="' + f.k + '">' + fieldHtml(f, f.type === 'month' && v ? String(v).slice(0, 7) : v) + '</div>';
    if (f.half) { pend.push(h); if (pend.length === 2) flush(); } else { flush(); html += h; }
  });
  flush();
  html += (o.extra || '') + '<div class="err-t" id="fmE"></div><div class="acts">' + (o.onDelete ? '<button class="btn danger" id="fmDel">' + esc(o.delLabel || 'Xóa') + '</button>' : '') + (o.buttons || '') + '<span class="sp"></span><button class="btn" id="fmX">Hủy</button><button class="btn primary" id="fmOk">' + esc(o.okLabel || 'Lưu') + '</button></div>';
  openModal(html, body => {
    const vals = () => { const r = {}; o.fields.forEach(f => { const v = readField(f); if (v !== undefined) r[f.k] = v; }); return r; };
    const gen = body.dataset.gen;   // trình nghe cũ của cửa sổ trước không chạy khi đã mở cửa sổ khác
    const refresh = () => { if (body.dataset.gen !== gen) return; const v = vals(); o.fields.forEach(f => { if (f.show) $('[data-fk="' + f.k + '"]', body).hidden = !f.show(v); }); $$('[data-mh]', body).forEach(h => { const x = parseMoney($('#' + h.dataset.mh).value); h.textContent = isNaN(x) ? ($('#' + h.dataset.mh).value ? 'Chưa hiểu số tiền' : '') : '= ' + fmt(x) + ' đ'; }); o.onChange && o.onChange(v, body); };
    body.addEventListener('input', refresh); body.addEventListener('change', refresh); refresh();
    $('#fmX').onclick = closeModal;
    $('#fmOk').onclick = async () => {
      const v = vals(); $('#fmE').textContent = '';
      for (const f of o.fields) {
        if (f.show && !f.show(v)) { delete v[f.k]; continue; }
        if (f.req && (v[f.k] == null || v[f.k] === '' || (typeof v[f.k] === 'number' && isNaN(v[f.k])))) return $('#fmE').textContent = 'Nhập "' + f.label + '".';
        if ((f.type === 'money' || f.type === 'number') && v[f.k] != null && isNaN(v[f.k])) return $('#fmE').textContent = '"' + f.label + '" chưa đúng dạng số.';
      }
      $('#fmOk').disabled = true;
      try { const r = await o.onSave(v, row); if (typeof r === 'string') { $('#fmE').textContent = r; $('#fmOk').disabled = false; return; } if (r !== false) closeModal(); }
      catch (e) { $('#fmE').textContent = e.message || String(e); }
      if ($('#fmOk')) $('#fmOk').disabled = false;
    };
    if ($('#fmDel')) $('#fmDel').onclick = async () => { if (await ask(o.delAsk || 'Xóa mục này?', o.delLabel || 'Xóa', true)) { await o.onDelete(row); closeModal(); } };
    o.bind && o.bind(body, vals);
    const first = $('input.f,textarea.f', body); if (first && !o.noFocus && window.innerWidth > 700) first.focus();
  }, o.wide);
}

/* ---------------- Thanh chọn tháng, thẻ, tab ---------------- */
const monthNav = (ym, id) => '<div class="month" data-mn="' + (id || '') + '"><button data-m="-1" aria-label="Tháng trước">‹</button><b>' + ymLabel(ym) + '</b><button data-m="1" aria-label="Tháng sau">›</button></div>';
function bindMonth(f, root) { $$('.month [data-m]', root).forEach(b => b.onclick = () => f(+b.dataset.m)); }
const tabs = (list, cur, attr) => '<div class="tabs">' + list.map(([k, l]) => '<button class="' + (k === cur ? 'on' : '') + '" data-' + (attr || 'tab') + '="' + k + '">' + l + '</button>').join('') + '</div>';
const bar = (p, cls) => '<div class="bar"><i class="' + (cls || (p > 1 ? 'over' : p > .9 ? 'near' : '')) + '" style="width:' + Math.max(0, Math.min(100, p * 100)).toFixed(1) + '%"></i></div>';
const kpi = (label, val, cls, sub) => '<div class="kpi"><small>' + label + '</small><b class="' + (cls || '') + '">' + val + '</b>' + (sub ? '<span class="small mute">' + sub + '</span>' : '') + '</div>';
const empty = t => '<div class="empty">' + t + '</div>';
const backLink = (to, label) => '<button class="btn ghost back" data-go="' + to + '">‹ ' + esc(label) + '</button>';

/* =====================================================================
   BIỂU ĐỒ SVG GỌN (cột nhóm, đường, vành khuyên)
   ===================================================================== */
const CHART_COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];
function chartBars(labels, series, o) {
  o = o || {}; const W = 640, H = o.h || 220, L = 52, B = 26, T = 10, R = 8;
  const max = Math.max(1, ...series.flatMap(s => s.values.map(v => Math.abs(v || 0))));
  const n = labels.length, gw = (W - L - R) / n, bw = Math.min(26, (gw - 6) / series.length);
  const y = v => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = max * i / 4, yy = y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" class="grid"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end" class="axis">' + fmtS(v) + '</text>'; }
  labels.forEach((lb, i) => {
    const x0 = L + gw * i + (gw - bw * series.length) / 2;
    series.forEach((s, k) => { const v = Math.max(0, s.values[i] || 0); g += '<rect x="' + (x0 + k * bw) + '" y="' + y(v) + '" width="' + (bw - 2) + '" height="' + Math.max(0, H - B - y(v)) + '" rx="2" fill="' + (s.color || CHART_COLORS[k]) + '"><title>' + esc(s.name + ' ' + lb + ': ' + fmt(s.values[i])) + '</title></rect>'; });
    if (n <= 14 || i % Math.ceil(n / 12) === 0) g += '<text x="' + (L + gw * i + gw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="axis">' + esc(lb) + '</text>';
  });
  if (o.line) { const pts = o.line.values.map((v, i) => (L + gw * i + gw / 2) + ',' + y(v || 0)).join(' '); g += '<polyline points="' + pts + '" fill="none" stroke="' + (o.line.color || 'var(--ink)') + '" stroke-width="2" stroke-dasharray="5 4"/>'; }
  const legend = series.concat(o.line ? [o.line] : []).map((s, k) => '<span><i style="background:' + (s.color || CHART_COLORS[k]) + '"></i>' + esc(s.name) + '</span>').join('');
  return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + g + '</svg><div class="legend">' + legend + '</div></div>';
}
function chartLine(labels, series, o) {
  o = o || {}; const W = 640, H = o.h || 200, L = 52, B = 26, T = 10, R = 8;
  const all = series.flatMap(s => s.values.filter(v => v != null)); const max = Math.max(1, ...all), min = o.zero === false ? Math.min(...all) : 0;
  const n = Math.max(2, labels.length), x = i => L + (W - L - R) * i / (n - 1), y = v => T + (H - T - B) * (1 - (v - min) / ((max - min) || 1));
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = min + (max - min) * i / 4, yy = y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" class="grid"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end" class="axis">' + (o.fmt || fmtS)(v) + '</text>'; }
  labels.forEach((lb, i) => { if (labels.length <= 12 || i % Math.ceil(labels.length / 10) === 0 || i === labels.length - 1) g += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" class="axis">' + esc(lb) + '</text>'; });
  series.forEach((s, k) => { const pts = s.values.map((v, i) => v == null ? null : x(i) + ',' + y(v)).filter(Boolean).join(' '); g += '<polyline points="' + pts + '" fill="none" stroke="' + (s.color || CHART_COLORS[k]) + '" stroke-width="' + (s.dash ? 1.6 : 2.4) + '"' + (s.dash ? ' stroke-dasharray="5 4"' : '') + '/>'; });
  if (o.marker != null) g += '<line x1="' + x(o.marker) + '" x2="' + x(o.marker) + '" y1="' + T + '" y2="' + (H - B) + '" class="mark"/>';
  return '<div class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img">' + g + '</svg><div class="legend">' + series.map((s, k) => '<span><i style="background:' + (s.color || CHART_COLORS[k]) + '"></i>' + esc(s.name) + '</span>').join('') + '</div></div>';
}
function chartDonut(parts, o) {
  o = o || {}; const tot = sum(parts, p => p.value) || 1; let a = -Math.PI / 2, g = '';
  parts.forEach((p, k) => { const f = p.value / tot, a2 = a + f * Math.PI * 2, big = f > .5 ? 1 : 0, r = 80, cx = 100, cy = 100;
    if (f >= .999) g += '<circle cx="100" cy="100" r="80" fill="' + (p.color || CHART_COLORS[k % 6]) + '"/>';
    else g += '<path d="M' + cx + ' ' + cy + ' L' + (cx + r * Math.cos(a)) + ' ' + (cy + r * Math.sin(a)) + ' A' + r + ' ' + r + ' 0 ' + big + ' 1 ' + (cx + r * Math.cos(a2)) + ' ' + (cy + r * Math.sin(a2)) + 'Z" fill="' + (p.color || CHART_COLORS[k % 6]) + '"><title>' + esc(p.label + ': ' + fmt(p.value)) + '</title></path>'; a = a2; });
  g += '<circle cx="100" cy="100" r="50" fill="var(--card)"/><text x="100" y="96" text-anchor="middle" class="axis">' + esc(o.center || 'Tổng') + '</text><text x="100" y="116" text-anchor="middle" class="big">' + fmtS(tot) + '</text>';
  return '<div class="donut"><svg viewBox="0 0 200 200">' + g + '</svg><div class="legend v">' + parts.map((p, k) => '<span><i style="background:' + (p.color || CHART_COLORS[k % 6]) + '"></i>' + esc(p.label) + ' <b>' + Math.round(p.value / tot * 100) + '%</b></span>').join('') + '</div></div>';
}

/** Giải thích lỗi khi gọi Edge Function (mã trạng thái + lời máy chủ) */
async function fnErr(e, name) {
  const res = e && e.context;
  let st = res && res.status, body = '';
  try { if (res && typeof res.text === 'function') body = (await res.clone().text()).slice(0, 300); } catch (x) { }
  try { const j = JSON.parse(body); body = j.error || j.message || j.msg || body; } catch (x) { }
  if (st === 404) return 'Chưa có Edge Function tên "' + name + '" (mã 404). Kiểm tra tên function trên Supabase phải đúng "' + name + '".';
  if (st === 401 || st === 403) return 'Máy chủ từ chối (mã ' + st + (body ? ': ' + body : '') + '). Thường do chưa tắt "Verify JWT" của function "' + name + '".';
  if (st) return 'Function "' + name + '" báo lỗi (mã ' + st + ')' + (body ? ': ' + body : '') + '.';
  return 'Không kết nối được tới function "' + name + '" (' + (e && e.message || e) + ').';
}
