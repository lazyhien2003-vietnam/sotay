/* =====================================================================
   SỔ TAY CUỘC ĐỜI – BẢN THỬ PWA (Giao dịch + Thói quen, chạy offline)
   ===================================================================== */
const APP_VERSION = '0.1.2';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const todayStr = () => ymd(new Date());
const ymNow = () => todayStr().slice(0, 7);
const dim = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const addMonth = (ym, k) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const ymLabel = ym => 'Tháng ' + (+ym.slice(5, 7)) + '/' + ym.slice(0, 4);
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WDL = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const dLabel = s => { const d = new Date(s + 'T00:00:00'); return WDL[d.getDay()] + ', ' + d.getDate() + '/' + (d.getMonth() + 1); };
const fmt = n => Math.round(n || 0).toLocaleString('vi-VN');
const fmtS = n => { const a = Math.abs(n || 0); return a >= 1e9 ? (n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' tỷ' : a >= 1e6 ? (n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + ' tr' : fmt(n); };
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

/** "65k" · "1,5tr" · "2 tỷ" · "120.000" · "=650k+400k" → số đồng */
function parseMoney(s) {
  s = String(s || '').trim().toLowerCase().replace(/\s+/g, '').replace(/đ$/, '');
  if (!s) return NaN;
  if (s[0] === '=') {
    const parts = s.slice(1).match(/[+-]?[^+-]+/g) || [];
    let t = 0; for (const p of parts) { const v = parseMoney(p.replace(/^[+-]/, '')); if (isNaN(v)) return NaN; t += p[0] === '-' ? -v : v; } return t;
  }
  const m = s.match(/^([\d.,]+)(k|ng|nghìn|ngàn|tr|triệu|trieu|m|tỷ|ty|tỉ|ti|b)?$/);
  if (!m) return NaN;
  const unit = m[2] ? ({ k: 1e3, ng: 1e3, 'nghìn': 1e3, 'ngàn': 1e3, tr: 1e6, 'triệu': 1e6, trieu: 1e6, m: 1e6, 'tỷ': 1e9, ty: 1e9, 'tỉ': 1e9, ti: 1e9, b: 1e9 })[m[2]] : 1;
  let num = m[1];
  if (unit > 1) num = num.replace(',', '.');               // 1,5tr = 1.5 triệu
  else num = num.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.');   // 120.000 / 120,000
  const v = parseFloat(num); return isNaN(v) ? NaN : Math.round(v * unit);
}

/* ---------------- Trạng thái & dữ liệu trong bộ nhớ ---------------- */
const S = { view: 'home', month: ymNow(), hbMonth: ymNow(), hbDay: new Date().getDate(), q: '', modalDirty: false };
const D = { accounts: [], categories: [], budgets: [], habits: [], transactions: [], habit_logs: [], cat: new Map(), acc: new Map(), log: new Map() };
async function loadData() {
  for (const t of TABLES) D[t] = (await DB.all(t)).filter(r => !r.deleted);
  D.categories.sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, 'vi'));
  D.accounts.sort((a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name, 'vi'));
  D.habits.sort((a, b) => (a.sort - b.sort));
  D.cat = new Map(D.categories.map(c => [c.id, c])); D.acc = new Map(D.accounts.map(a => [a.id, a]));
  D.log = new Map(D.habit_logs.map(l => [l.id, l]));
}

/* ---------------- Thông báo nhỏ ---------------- */
let toastT;
function toast(msg, kind, ms) { const t = $('#toast'); t.textContent = msg; t.className = 'toast ' + (kind || ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms || (kind === 'bad' ? 6000 : 2600)); }

/* ---------------- Cửa sổ (chống đóng nhầm khi bôi chữ kéo ra ngoài) ---------------- */
let downTarget = null;
document.addEventListener('pointerdown', e => { downTarget = e.target; }, true);
const backdropClick = (e, el) => e.target === el && downTarget === el;
function openModal(html, bind) {
  $('#modalBody').innerHTML = html; $('#modal').hidden = false; S.modalDirty = false;
  bind && bind($('#modalBody'));
}
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; S.modalDirty = false; if (S.stale) { S.stale = false; rerender(); } }
$('#modalBody').addEventListener('input', () => { S.modalDirty = true; });
$('#modal').addEventListener('click', async e => {
  if (!backdropClick(e, $('#modal'))) return;
  if (S.modalDirty && !await ask('Đóng cửa sổ và bỏ dữ liệu đang nhập?', 'Bỏ dữ liệu')) return;
  closeModal();
});
window.addEventListener('beforeunload', e => { if (S.modalDirty && !$('#modal').hidden) { e.preventDefault(); e.returnValue = ''; } });
function ask(msg, ok) {
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'modal'; w.style.zIndex = 40; w.style.alignItems = 'center';
    w.innerHTML = '<div class="sheet" style="max-width:400px;border-radius:18px"><p style="margin:4px 0 0">' + esc(msg) + '</p><div class="acts"><span class="sp"></span><button class="btn" data-a="0">Hủy</button><button class="btn primary" data-a="1">' + esc(ok || 'Đồng ý') + '</button></div></div>';
    w.addEventListener('click', e => { const a = e.target.dataset && e.target.dataset.a; if (a !== undefined || backdropClick(e, w)) { w.remove(); res(a === '1'); } });
    document.body.appendChild(w);
  });
}

/* =====================================================================
   KHỞI ĐỘNG
   ===================================================================== */
async function boot() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') registerSW();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
  if (!Sync.configured) return gateSetup();
  const ses = await Sync.session();
  if (!ses) return gateLogin();
  await afterLogin(ses.user);
}
async function afterLogin(user) {
  const prev = await DB.meta('uid');
  if (prev && prev !== user.id) await DB.clearAll();          // máy này trước đó của tài khoản khác
  await DB.meta('uid', user.id); await DB.meta('email', user.email);
  if (Lock.hasPin() && !Lock.unlocked) return Lock.show(() => startApp());
  startApp();
}
let started = false;
async function startApp() {
  $('#screen').innerHTML = ''; $('#app').hidden = false;
  if (started) { rerender(); return; }
  started = true;
  await loadData();
  Sync.subscribe(renderChip);
  Sync.onPulled = async () => { await loadData(); if (!$('#modal').hidden) S.stale = true; else rerender(); };
  DB.onChange = () => Sync.kick();
  $$('#nav a').forEach(a => a.onclick = () => go(a.dataset.v));
  $('#fab').onclick = () => txForm(null);
  $('#syncChip').onclick = () => { if (!navigator.onLine) return toast('Đang ngoại tuyến – dữ liệu vẫn lưu trên máy, sẽ gửi khi có mạng.'); Sync.now(); };
  Lock.watch();
  go('home');
  if (!D.categories.length) toast('Đang tải dữ liệu lần đầu…', '', 4000);
  Sync.start();
}
function renderChip(s) {
  const c = $('#syncChip'); if (!c) return;
  let t, k;
  if (s.needLogin) { t = 'Đăng nhập lại để đồng bộ'; k = 'err'; }
  else if (s.errors) { t = '⚠ ' + s.errors + ' thay đổi lỗi'; k = 'err'; }
  else if (!s.online) { t = 'Ngoại tuyến' + (s.pending ? ' · ' + s.pending + ' chờ gửi' : ''); k = 'off'; }
  else if (s.syncing) { t = '⟳ Đang đồng bộ'; k = 'wait'; }
  else if (s.pending) { t = s.pending + ' chờ gửi'; k = 'wait'; }
  else if (!s.lastSync) { t = 'Chưa đồng bộ'; k = 'wait'; }
  else { t = '✓ Đã đồng bộ'; k = 'ok'; }
  c.textContent = t; c.className = 'chip ' + k;
  if (s.needLogin) c.onclick = () => go('settings');
  if (S.view === 'settings' && $('#syncBox')) renderSyncBox(s);
}

/* ---------------- Màn hình chưa cấu hình / đăng nhập ---------------- */
function gate(html) { $('#app').hidden = true; $('#screen').innerHTML = '<div class="gate"><div class="box"><img src="icons/icon-192.png" alt="">' + html + '</div></div>'; }
function gateSetup() {
  gate('<h2>Chưa kết nối Supabase</h2><p class="mute">Mở file <code>config.js</code>, dán <b>Project URL</b> và <b>publishable key</b> của dự án Supabase rồi tải lại trang. Xem Hướng dẫn triển khai, Bước 4. Chú ý viết đúng dạng <code>SUPABASE_URL: \'https://…\'</code>, không dán dạng <code>NEXT_PUBLIC_…=</code>.</p>');
}
function gateLogin(msg) {
  const mode = localStorage.getItem('sotay-login-mode') === 'link' ? 'link' : 'pw';
  gate('<h2>Đăng nhập</h2>' + (msg ? '<p class="mute small">' + esc(msg) + '</p>' : '') +
    '<label class="l" for="lgE">Email</label><input class="f" id="lgE" type="email" autocomplete="username" inputmode="email" placeholder="ban@gmail.com">' +
    // --- Cách 1: mật khẩu (khuyên dùng trên iPhone) ---
    '<div id="lgPw"' + (mode === 'pw' ? '' : ' hidden') + '><label class="l" for="lgP">Mật khẩu</label><input class="f" id="lgP" type="password" autocomplete="current-password">' +
    '<div class="err-t" id="lgErrP"></div><button class="btn primary block" id="lgBtnP">Đăng nhập</button>' +
    '<p class="small mute" style="margin-top:14px">Chưa đặt mật khẩu? <a href="#" id="toLink">Đăng nhập bằng link qua email</a> (nên làm trên máy tính), rồi vào Cài đặt → Mật khẩu đăng nhập.</p></div>' +
    // --- Cách 2: link / mã qua email ---
    '<div id="lgLink"' + (mode === 'link' ? '' : ' hidden') + '><p class="small mute" style="margin:8px 0 0">Supabase gửi email có nút <b>Sign in</b>. Trên máy tính: bấm thẳng vào nút đó. Trên điện thoại: nên dùng mật khẩu (nhấn giữ link trên iPhone sẽ làm link bị dùng mất).</p>' +
    '<div id="lgCodeBox" hidden><label class="l" for="lgC">Dán đường link trong email (hoặc nhập mã số nếu email có mã)</label><textarea class="f" id="lgC" rows="3" autocomplete="one-time-code" placeholder="https://….supabase.co/auth/v1/verify?token=…"></textarea></div>' +
    '<div class="err-t" id="lgErr"></div><button class="btn primary block" id="lgBtn">Gửi email đăng nhập</button>' +
    '<p class="small mute" style="margin-top:14px"><a href="#" id="toPw">← Đăng nhập bằng mật khẩu</a></p></div>');
  const e = $('#lgE'), c = $('#lgC'), b = $('#lgBtn'), er = $('#lgErr');
  e.value = localStorage.getItem('sotay-last-email') || '';
  const viMsg = x => { const m = (x && x.message) || String(x);
    return /invalid login credentials/i.test(m) ? 'Sai email hoặc mật khẩu (hoặc tài khoản chưa đặt mật khẩu).'
      : /email not confirmed/i.test(m) ? 'Email chưa được xác nhận – đăng nhập một lần bằng link qua email trên máy tính.'
      : /rate|security purposes|after \d+ seconds/i.test(m) && !/email rate/i.test(m) ? 'Thao tác quá nhanh – đợi khoảng 1 phút rồi thử lại.'
      : /expired|invalid/i.test(m) ? 'Link/mã sai, đã dùng rồi hoặc đã hết hạn – gửi email mới rồi dùng link mới nhất.'
      : /signups? not allowed|not allowed for otp/i.test(m) ? 'Email này chưa có quyền vào app.'
      : /email rate limit|over_email_send/i.test(m) ? 'Đã hết lượt gửi email trong giờ này (bộ gửi mặc định của Supabase chỉ cho 2 email/giờ) – thử lại sau.' : m; };
  const getEmail = errEl => { const v = e.value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(v)) { errEl.textContent = 'Email chưa đúng.'; return null; } return v; };
  const sw = m => { localStorage.setItem('sotay-login-mode', m); $('#lgPw').hidden = m !== 'pw'; $('#lgLink').hidden = m !== 'link'; };
  $('#toLink').onclick = ev => { ev.preventDefault(); sw('link'); };
  $('#toPw').onclick = ev => { ev.preventDefault(); sw('pw'); };
  // Mật khẩu
  const bp = $('#lgBtnP'), erp = $('#lgErrP');
  bp.onclick = async () => {
    erp.textContent = ''; if (!navigator.onLine) { erp.textContent = 'Cần có mạng để đăng nhập.'; return; }
    const email = getEmail(erp); if (!email) return;
    if (!$('#lgP').value) { erp.textContent = 'Nhập mật khẩu.'; return; }
    bp.disabled = true;
    try { const user = await Sync.signInPassword(email, $('#lgP').value); localStorage.setItem('sotay-last-email', email); await afterLogin(user); }
    catch (x) { erp.textContent = viMsg(x); }
    bp.disabled = false;
  };
  $('#lgP').addEventListener('keydown', ev => { if (ev.key === 'Enter') bp.click(); });
  // Link qua email
  let step = 1;
  b.onclick = async () => {
    er.textContent = '';
    if (!navigator.onLine) { er.textContent = 'Cần có mạng để đăng nhập lần đầu.'; return; }
    const email = getEmail(er); if (!email) return;
    b.disabled = true;
    try {
      if (step === 1) {
        await Sync.sendCode(email); localStorage.setItem('sotay-last-email', email);
        step = 2; $('#lgCodeBox').hidden = false; e.disabled = true; b.textContent = 'Đăng nhập';
        er.innerHTML = '<span class="mute">Đã gửi email tới ' + esc(email) + '. Trên máy tính: bấm nút Sign in trong email. Kiểm tra cả thư rác.</span>';
      } else {
        const v = c.value.trim(); let user;
        if (/https?:\/\//.test(v)) user = await Sync.verifyLink(v);
        else {
          const code = v.replace(/\D/g, '');
          if (code.length < 6) { er.textContent = 'Dán đường link trong email, hoặc nhập mã 6–8 chữ số.'; b.disabled = false; return; }
          user = await Sync.verifyCode(email, code);
        }
        await afterLogin(user);
      }
    } catch (x) { er.textContent = viMsg(x); }
    b.disabled = false;
  };
  (mode === 'pw' ? (e.value ? $('#lgP') : e) : e).focus();
}

/* ---------------- Khóa bằng mã PIN trên thiết bị ---------------- */
const Lock = (() => {
  const KEY = 'sotay-pin', TKEY = 'sotay-lock-min';
  let unlocked = false, hiddenAt = 0, fails = 0, waitUntil = 0;
  const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  async function hash(pin, salt) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, k, 256);
    return [...new Uint8Array(bits)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  async function set(pin) { const salt = uuid(); localStorage.setItem(KEY, JSON.stringify({ salt, h: await hash(pin, salt) })); unlocked = true; }
  function clear() { localStorage.removeItem(KEY); }
  const minutes = () => +(localStorage.getItem(TKEY) || 5);
  function show(onOk) {
    gate('<h2>Mở khóa</h2><p class="mute small">Nhập mã PIN của thiết bị này.</p><input class="f pin" id="pinI" type="password" inputmode="numeric" maxlength="8" autocomplete="off"><div class="err-t" id="pinE"></div><button class="btn primary block" id="pinB">Mở khóa</button><p class="small mute" style="margin-top:14px">Quên PIN? <a href="#" id="pinF">Đăng xuất và đăng nhập lại bằng email</a>.</p>');
    const i = $('#pinI'); i.focus();
    const go = async () => {
      if (Date.now() < waitUntil) { $('#pinE').textContent = 'Sai nhiều lần – đợi ' + Math.ceil((waitUntil - Date.now()) / 1000) + ' giây.'; return; }
      const p = get(); if (!p) { unlocked = true; return onOk(); }
      if (await hash(i.value, p.salt) === p.h) { unlocked = true; fails = 0; onOk(); }
      else { fails++; i.value = ''; if (fails >= 5) { waitUntil = Date.now() + 60000; fails = 0; } $('#pinE').textContent = 'Sai mã PIN.'; }
    };
    $('#pinB').onclick = go; i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    $('#pinF').onclick = async e => { e.preventDefault(); if (!await ask('Đăng xuất trên máy này? Thay đổi chưa gửi lên máy chủ sẽ mất.', 'Đăng xuất')) return; clear(); await Sync.signOut(); await DB.clearAll(); location.reload(); };
  }
  function watch() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (get() && hiddenAt && Date.now() - hiddenAt > minutes() * 60000) { unlocked = false; $('#app').hidden = true; show(() => { $('#screen').innerHTML = ''; $('#app').hidden = false; }); }
    });
  }
  return { hasPin: () => !!get(), set, clear, show, watch, minutes, setMinutes: m => localStorage.setItem(TKEY, m), get unlocked() { return unlocked; } };
})();

/* =====================================================================
   ĐIỀU HƯỚNG
   ===================================================================== */
const TITLES = { home: 'Tổng quan', tx: 'Giao dịch', habits: 'Thói quen', settings: 'Cài đặt' };
function go(v) {
  S.view = v; $('#title').textContent = TITLES[v];
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  $('#fab').hidden = !(v === 'home' || v === 'tx');
  window.scrollTo(0, 0); rerender(true);
}
function rerender(first) {
  if (S.view === 'habits' && !first) return keepScroll(() => renderHabits());
  ({ home: renderHome, tx: renderTx, habits: renderHabits, settings: renderSettings })[S.view](first);
}
function keepScroll(fn) {
  const y = window.scrollY, dd = $('#days'), dx = dd ? dd.scrollLeft : 0;
  fn(); const d2 = $('#days'); if (d2) d2.scrollLeft = dx; window.scrollTo(0, y);
}
const monthNav = id => '<div class="month"><button data-m="-1" aria-label="Tháng trước">‹</button><b>' + ymLabel(id) + '</b><button data-m="1" aria-label="Tháng sau">›</button></div>';

/* ---------------- Tính toán ---------------- */
const loaiOf = t => { const c = D.cat.get(t.category_id); return c ? c.loai : ''; };
function budgetOf(catId, ym) {
  let best = null; const m0 = ym + '-01';
  for (const b of D.budgets) if (b.category_id === catId && b.valid_from <= m0 && (!best || b.valid_from > best.valid_from)) best = b;
  return best ? +best.amount : 0;
}
function monthTx(ym) { return D.transactions.filter(t => t.tx_date && t.tx_date.slice(0, 7) === ym); }

/* =====================================================================
   TỔNG QUAN
   ===================================================================== */
function renderHome() {
  const ym = S.month, txs = monthTx(ym);
  let thu = 0, chi = 0, tl = 0; const byCat = new Map();
  txs.forEach(t => { const l = loaiOf(t), a = +t.amount;
    if (l === 'Thu') thu += a; else if (l === 'Chi') { chi += a; byCat.set(t.category_id, (byCat.get(t.category_id) || 0) + a); } else if (l === 'Tích lũy') tl += a; });
  const chiCats = D.categories.filter(c => c.loai === 'Chi');
  const bud = chiCats.reduce((s, c) => s + budgetOf(c.id, ym), 0);
  const isNow = ym === ymNow(), days = dim(ym), el = isNow ? new Date().getDate() : (ym < ymNow() ? days : 0);
  const pct = bud ? chi / bud : 0, tp = el / days;
  const rows = chiCats.map(c => ({ c, a: byCat.get(c.id) || 0, b: budgetOf(c.id, ym) })).filter(x => x.a || x.b)
    .sort((x, y) => (y.a - x.a) || (y.b - x.b));
  const hbAvg = habitMonthStats(ym);
  $('#view').innerHTML = monthNav(ym) +
    '<div class="card"><div class="row"><b>Chi tiêu tháng</b><span class="sp"></span><span class="mute small">' + txs.length + ' giao dịch</span></div>' +
    '<div style="font-size:26px;font-weight:700;margin-top:4px">' + fmt(chi) + ' <span class="mute small" style="font-weight:400">/ ' + fmt(bud) + ' đ</span></div>' +
    '<div class="bar"><i class="' + (pct > 1 ? 'over' : pct > tp + .05 && isNow ? 'near' : '') + '" style="width:' + Math.min(100, pct * 100).toFixed(1) + '%"></i>' + (isNow ? '<em style="left:' + (tp * 100).toFixed(1) + '%" title="Hôm nay"></em>' : '') + '</div>' +
    '<div class="row small"><span class="mute">' + (bud ? Math.round(pct * 100) + '% ngân sách' : 'Chưa có ngân sách cho tháng này') + '</span><span class="sp"></span>' +
    (bud ? (chi <= bud ? '<span>Còn ' + fmt(bud - chi) + ' đ' + (isNow && days - el + 1 > 0 ? ' · ' + fmtS((bud - chi) / (days - el + 1)) + '/ngày' : '') + '</span>' : '<span class="bad">Vượt ' + fmt(chi - bud) + ' đ</span>') : '') + '</div></div>' +
    '<div class="kpis"><div class="kpi"><small>Thu</small><b class="good">' + fmtS(thu) + '</b></div><div class="kpi"><small>Tích lũy</small><b class="tl">' + fmtS(tl) + '</b></div>' +
    '<div class="kpi"><small>Thặng dư (thu − chi − tích lũy)</small><b class="' + (thu - chi - tl < 0 ? 'bad' : '') + '">' + fmtS(thu - chi - tl) + '</b></div>' +
    '<div class="kpi"><small>Tỷ lệ tích lũy (mục tiêu ≥ 30%)</small><b class="' + (thu && tl / thu >= .3 ? 'good' : 'warn') + '">' + (thu ? Math.round(tl / thu * 100) + '%' : '–') + '</b></div>' +
    (hbAvg.n ? '<div class="kpi" style="grid-column:1/-1;cursor:pointer" id="hbK"><small>Thói quen tháng này – trung bình đạt</small><b>' + Math.round(hbAvg.avg * 100) + '% <span class="mute small" style="font-weight:400">· ' + hbAvg.n + ' thói quen</span></b></div>' : '') + '</div>' +
    '<div class="card"><h2>Chi theo hạng mục</h2>' + (rows.length ? rows.map(x => { const p = x.b ? x.a / x.b : 0;
      return '<div class="cat"><div class="row"><span style="flex:1;min-width:0">' + esc(x.c.name) + (x.c.habit_cost ? ' <span class="warn small">· cần giảm</span>' : '') + '</span><b>' + fmtS(x.a) + '</b><span class="mute small">/ ' + (x.b ? fmtS(x.b) : '–') + '</span></div>' +
        (x.b ? '<div class="bar"><i class="' + (p > 1 ? 'over' : p > .9 ? 'near' : '') + '" style="width:' + Math.min(100, p * 100).toFixed(1) + '%"></i></div>' : '') + '</div>'; }).join('') : '<div class="empty">Chưa có khoản chi.</div>') + '</div>';
  bindMonth(k => { S.month = addMonth(S.month, k); renderHome(); });
  if ($('#hbK')) $('#hbK').onclick = () => { S.hbMonth = ym; go('habits'); };
}
function bindMonth(f) { $$('.month [data-m]').forEach(b => b.onclick = () => f(+b.dataset.m)); }

/* =====================================================================
   GIAO DỊCH
   ===================================================================== */
function renderTx(first) {
  const ym = S.month;
  if (first || !$('#txList')) {
    $('#view').innerHTML = monthNav(ym) + '<input class="f search" id="txQ" type="search" placeholder="Tìm (gõ không dấu được): cà phê, 65k, VCB…" value="' + esc(S.q) + '"><div id="txSum" class="small mute" style="margin:0 4px 4px"></div><div id="txList"></div>';
    bindMonth(k => { S.month = addMonth(S.month, k); renderTx(true); });
    let t; $('#txQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { S.q = e.target.value; drawTxList(); }, 200); };
  }
  drawTxList();
}
function drawTxList() {
  const toks = fold(S.q).split(/\s+/).filter(Boolean);
  let list = monthTx(S.month).filter(t => !toks.length || toks.every(k => fold([t.description, t.note, t.link_code, (D.cat.get(t.category_id) || {}).name, (D.acc.get(t.account_id) || {}).name, t.amount, fmt(t.amount)].join(' ')).includes(k)));
  list.sort((a, b) => b.tx_date.localeCompare(a.tx_date) || String(b.updated_at || b._dirty).localeCompare(String(a.updated_at || a._dirty)));
  let thu = 0, chi = 0; list.forEach(t => { const l = loaiOf(t); if (l === 'Thu') thu += +t.amount; else if (l === 'Chi') chi += +t.amount; });
  $('#txSum').textContent = list.length + ' giao dịch · thu ' + fmt(thu) + ' · chi ' + fmt(chi);
  if (!list.length) { $('#txList').innerHTML = '<div class="empty">' + (toks.length ? 'Không tìm thấy giao dịch phù hợp.' : 'Chưa có giao dịch trong tháng. Bấm + để thêm.') + '</div>'; return; }
  let h = '', day = '';
  list.forEach(t => {
    if (t.tx_date !== day) { day = t.tx_date; const ds = list.filter(x => x.tx_date === day && loaiOf(x) === 'Chi').reduce((s, x) => s + +x.amount, 0); h += '<div class="day-h"><span>' + dLabel(day) + '</span><span>' + (ds ? 'Chi ' + fmt(ds) : '') + '</span></div>'; }
    const c = D.cat.get(t.category_id) || {}, l = c.loai || '', a = D.acc.get(t.account_id);
    const cls = l === 'Thu' ? 'good' : l === 'Chi' ? 'bad' : l === 'Tích lũy' ? 'tl' : 'mute';
    h += '<div class="tx" data-id="' + t.id + '">' + (t._dirty ? '<span class="dot" title="Chưa gửi lên máy chủ"></span>' : '') + '<div class="m"><b>' + esc(t.description || c.name || '(không mô tả)') + '</b><small>' + esc([c.name, a && a.name, t.link_code].filter(Boolean).join(' · ')) + '</small></div><div class="a ' + cls + '">' + (l === 'Thu' ? '+' : l === 'Chi' ? '−' : '') + fmt(t.amount) + '</div></div>';
  });
  $('#txList').innerHTML = h;
  $$('#txList .tx').forEach(el => el.onclick = () => txForm(D.transactions.find(x => x.id === el.dataset.id)));
}
function catOptions(sel) {
  const order = ['Chi', 'Thu', 'Tích lũy', 'Chuyển nội bộ', 'Cho vay', 'Thu hồi', 'Công tác', 'Vàng – ngoại tệ'];
  return '<option value="">– Chọn hạng mục –</option>' + order.map(l => { const cs = D.categories.filter(c => c.loai === l); return cs.length ? '<optgroup label="' + esc(l) + '">' + cs.map(c => '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</optgroup>' : ''; }).join('');
}
function txForm(t) {
  const isNew = !t; const last = JSON.parse(localStorage.getItem('sotay-last-tx') || '{}');
  t = t || { id: uuid(), tx_date: S.month === ymNow() ? todayStr() : S.month + '-01', amount: '', category_id: last.cat || '', account_id: last.acc || '', description: '', link_code: '', note: '' };
  openModal('<h3>' + (isNew ? 'Thêm giao dịch' : 'Sửa giao dịch') + '</h3>' +
    '<label class="l" for="fA">Số tiền <span class="mute">(65k · 1,5tr · =650k+400k)</span></label><input class="f" id="fA" inputmode="decimal" autocomplete="off" value="' + esc(t.amount === '' ? '' : fmt(t.amount)) + '"><div class="small mute" id="fAH"></div>' +
    '<label class="l" for="fC">Hạng mục</label><select class="f" id="fC">' + catOptions(t.category_id) + '</select><div class="small mute" id="fCH"></div>' +
    '<label class="l" for="fDs">Mô tả</label><input class="f" id="fDs" value="' + esc(t.description) + '" autocomplete="off">' +
    '<div class="two"><div><label class="l" for="fD">Ngày</label><input class="f" id="fD" type="date" value="' + esc(t.tx_date) + '"></div>' +
    '<div><label class="l" for="fAc">Tài khoản / ví</label><select class="f" id="fAc"><option value="">–</option>' + D.accounts.map(a => '<option value="' + a.id + '"' + (a.id === t.account_id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></div></div>' +
    '<div class="two"><div><label class="l" for="fL">Mã liên kết</label><input class="f" id="fL" value="' + esc(t.link_code) + '" placeholder="CV/CT/VG…" autocomplete="off"></div><div><label class="l" for="fN">Ghi chú</label><input class="f" id="fN" value="' + esc(t.note) + '" autocomplete="off"></div></div>' +
    '<div class="err-t" id="fE"></div>' +
    '<div class="acts">' + (isNew ? '' : '<button class="btn danger" id="fDel">Xóa</button>') + '<span class="sp"></span><button class="btn" id="fX">Hủy</button>' + (isNew ? '<button class="btn" id="fMore">Lưu & thêm tiếp</button>' : '') + '<button class="btn primary" id="fOk">Lưu</button></div>', () => {
    const hint = () => { const v = parseMoney($('#fA').value); $('#fAH').textContent = isNaN(v) ? ($('#fA').value ? 'Chưa hiểu số tiền' : '') : '= ' + fmt(v) + ' đ'; };
    const chint = () => { const c = D.cat.get($('#fC').value); $('#fCH').textContent = c ? [c.loai, c.nhom, c.note].filter(Boolean).join(' · ') : ''; };
    $('#fA').addEventListener('input', hint); $('#fC').addEventListener('change', chint); hint(); chint();
    if (isNew) setTimeout(() => $('#fA').focus(), 50);
    $('#fX').onclick = closeModal;
    const save = async more => {
      const amt = parseMoney($('#fA').value), cat = $('#fC').value, d = $('#fD').value;
      if (isNaN(amt) || amt <= 0) return $('#fE').textContent = 'Nhập số tiền lớn hơn 0.';
      if (!cat) return $('#fE').textContent = 'Chọn hạng mục.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return $('#fE').textContent = 'Chọn ngày.';
      const c = D.cat.get(cat);
      if (c && ['Cho vay', 'Thu hồi', 'Công tác', 'Vàng – ngoại tệ'].includes(c.loai) && !$('#fL').value.trim()) return $('#fE').textContent = 'Loại "' + c.loai + '" cần Mã liên kết.';
      const row = Object.assign({}, t, { tx_date: d, amount: amt, category_id: cat, account_id: $('#fAc').value || null, description: $('#fDs').value.trim(), link_code: $('#fL').value.trim() || null, note: $('#fN').value.trim() || null, deleted: false });
      delete row._dirty;
      await DB.save('transactions', row);
      localStorage.setItem('sotay-last-tx', JSON.stringify({ cat, acc: row.account_id }));
      await loadData();
      toast('✔ Đã lưu ' + fmt(amt) + ' đ' + (navigator.onLine ? '' : ' (trên máy, sẽ gửi khi có mạng)'));
      if (more) { t = { id: uuid(), tx_date: d, amount: '', category_id: cat, account_id: row.account_id, description: '', link_code: '', note: '' }; $('#fA').value = ''; $('#fDs').value = ''; $('#fL').value = ''; $('#fN').value = ''; $('#fE').textContent = ''; hint(); S.modalDirty = false; $('#fA').focus(); if (S.view !== 'settings') rerender(); }
      else { closeModal(); if (d.slice(0, 7) !== S.month && S.view === 'tx') S.month = d.slice(0, 7); rerender(); }
    };
    $('#fOk').onclick = () => save(false);
    if ($('#fMore')) $('#fMore').onclick = () => save(true);
    if ($('#fDel')) $('#fDel').onclick = async () => {
      if (!await ask('Xóa giao dịch ' + fmt(t.amount) + ' đ?', 'Xóa')) return;
      const row = Object.assign({}, t, { deleted: true }); delete row._dirty;
      await DB.save('transactions', row); await loadData(); closeModal(); rerender(); toast('Đã xóa');
    };
  });
}

/* =====================================================================
   THÓI QUEN
   ===================================================================== */
function habitsOfMonth(ym) {
  const a = ym + '-01', b = ym + '-' + pad(dim(ym));
  return D.habits.filter(h => (h.valid_from || '0000') <= b && (!h.valid_to || h.valid_to >= a));
}
const logKey = (hid, day) => hid + ':' + day;
function habitCount(h, ym) { let n = 0; for (let d = 1; d <= dim(ym); d++) { const l = D.log.get(logKey(h.id, ym + '-' + pad(d))); if (l && l.done && !l.deleted) n++; } return n; }
function habitTarget(h, ym) { return h.target || dim(ym); }
function habitMonthStats(ym) { const hs = habitsOfMonth(ym); if (!hs.length) return { n: 0, avg: 0 }; return { n: hs.length, avg: hs.reduce((s, h) => s + Math.min(1, habitCount(h, ym) / habitTarget(h, ym)), 0) / hs.length }; }
function renderHabits(first) {
  const ym = S.hbMonth, n = dim(ym);
  if (S.hbDay > n) S.hbDay = n;
  const day = ym + '-' + pad(S.hbDay), today = todayStr();
  const hs = habitsOfMonth(ym), st = habitMonthStats(ym);
  let strip = '';
  for (let d = 1; d <= n; d++) { const ds = ym + '-' + pad(d); strip += '<button data-d="' + d + '" class="' + (d === S.hbDay ? 'on ' : '') + (ds === today ? 'today' : '') + '"><small>' + WD[new Date(ds + 'T00:00:00').getDay()] + '</small><b>' + d + '</b></button>'; }
  $('#view').innerHTML = monthNav(ym) + '<div class="days" id="days">' + strip + '</div>' +
    '<div class="row small" style="margin:0 2px 8px"><b>' + dLabel(day) + '</b><span class="sp"></span><span class="mute">Trung bình tháng: ' + Math.round(st.avg * 100) + '%</span></div>' +
    (hs.length ? hs.map(h => habitRow(h, ym, day)).join('') : '<div class="empty">Chưa có thói quen cho tháng này. Thêm ở Cài đặt → Thói quen.</div>');
  bindMonth(k => { S.hbMonth = addMonth(S.hbMonth, k); S.hbDay = S.hbMonth === ymNow() ? new Date().getDate() : 1; renderHabits(true); centerDay(); });
  $$('#days button').forEach(b => b.onclick = () => { S.hbDay = +b.dataset.d; keepScroll(() => renderHabits()); centerDay(); });
  $$('.hb').forEach(el => el.onclick = () => toggleHabit(el));
  if (first) centerDay();
}
function habitRow(h, ym, day) {
  const l = D.log.get(logKey(h.id, day)), on = !!(l && l.done && !l.deleted);
  const c = habitCount(h, ym), t = habitTarget(h, ym), p = Math.round(Math.min(1, c / t) * 100);
  return '<div class="hb' + (on ? ' on' : '') + '" data-h="' + h.id + '"><div class="ck">' + (on ? '✓' : '') + '</div><div class="m">' + esc(h.name) + '<small>' + esc(h.area || '') + ' · ' + c + '/' + (h.target ? t + ' lần' : 'mỗi ngày') + '</small></div><div class="p ' + (p >= 80 ? 'good' : p >= 60 ? 'warn' : 'mute') + '">' + p + '%</div></div>';
}
/** Chỉ cuộn NGANG dải ngày – không kéo cả trang */
function centerDay() { const dd = $('#days'), b = dd && dd.querySelector('button.on'); if (!b) return; dd.scrollLeft += (b.getBoundingClientRect().left - dd.getBoundingClientRect().left) - (dd.clientWidth - b.offsetWidth) / 2; }
/** Tick: cập nhật đúng dòng đó tại chỗ – màn hình đứng yên */
async function toggleHabit(el) {
  const h = D.habits.find(x => x.id === el.dataset.h); if (!h) return;
  const ym = S.hbMonth, day = ym + '-' + pad(S.hbDay), id = logKey(h.id, day);
  const cur = D.log.get(id), on = !(cur && cur.done && !cur.deleted);
  const row = { id, habit_id: h.id, day, done: on, deleted: false };
  D.log.set(id, Object.assign({}, row, { _dirty: 1 }));          // cập nhật ngay trên màn hình
  el.outerHTML = habitRow(h, ym, day);
  const nel = $('.hb[data-h="' + h.id + '"]'); nel.onclick = () => toggleHabit(nel);
  try { navigator.vibrate && navigator.vibrate(12); } catch (e) { }
  await DB.save('habit_logs', row);
}

/* =====================================================================
   CÀI ĐẶT
   ===================================================================== */
async function renderSettings() {
  const email = await DB.meta('email');
  const ob = await DB.outbox();
  const counts = TABLES.map(t => [t, D[t].length]);
  $('#view').innerHTML =
    '<div class="card" id="syncBox"></div>' +
    '<div class="card"><h2>Thói quen</h2><div id="hbList"></div><button class="btn block" id="hbAdd" style="margin-top:8px">+ Thêm thói quen</button></div>' +
    '<div class="card"><h2>Mật khẩu đăng nhập</h2><div class="list-i"><div class="m">Dùng để đăng nhập trên thiết bị mới (iPhone, máy khác) mà không cần email<div class="small mute">Dùng chung cho mọi thiết bị · ít nhất 8 ký tự</div></div><button class="btn" id="pwSet">Đặt / đổi</button></div></div>' +
    '<div class="card"><h2>Bảo mật trên thiết bị này</h2><div class="list-i"><div class="m">Mã PIN mở app<div class="small mute">' + (Lock.hasPin() ? 'Đang bật · tự khóa sau ' + Lock.minutes() + ' phút không dùng' : 'Chưa đặt – ai cầm máy đã đăng nhập đều mở được') + '</div></div><button class="btn" id="pinSet">' + (Lock.hasPin() ? 'Đổi' : 'Đặt PIN') + '</button>' + (Lock.hasPin() ? '<button class="btn" id="pinOff">Tắt</button>' : '') + '</div>' +
    (Lock.hasPin() ? '<div class="list-i"><div class="m">Tự khóa sau</div><select class="f" id="lockMin" style="width:auto">' + [1, 3, 5, 10, 30].map(m => '<option' + (m === Lock.minutes() ? ' selected' : '') + ' value="' + m + '">' + m + ' phút</option>').join('') + '</select></div>' : '') + '</div>' +
    '<div class="card"><h2>Dữ liệu</h2><div class="small mute">' + counts.map(([t, n]) => ({ accounts: 'Tài khoản', categories: 'Hạng mục', budgets: 'Mức ngân sách', habits: 'Thói quen', transactions: 'Giao dịch', habit_logs: 'Lượt tick' })[t] + ': ' + n).join(' · ') + '</div>' +
    '<div class="acts"><button class="btn" id="csv">Xuất CSV giao dịch</button></div></div>' +
    '<div class="card"><h2>Tài khoản</h2><div class="list-i"><div class="m">' + esc(email || '') + '<div class="small mute">Bản thử ' + APP_VERSION + '</div></div><button class="btn danger" id="out">Đăng xuất</button></div></div>';
  renderSyncBox(Sync.status(), ob);
  renderHabitList();
  $('#hbAdd').onclick = () => habitForm(null);
  $('#pinSet').onclick = pinForm;
  $('#pwSet').onclick = passwordForm;
  if ($('#pinOff')) $('#pinOff').onclick = async () => { if (await ask('Tắt mã PIN trên thiết bị này?', 'Tắt')) { Lock.clear(); renderSettings(); } };
  if ($('#lockMin')) $('#lockMin').onchange = e => { Lock.setMinutes(e.target.value); toast('Đã lưu'); };
  $('#csv').onclick = exportCsv;
  $('#out').onclick = async () => {
    const n = (await DB.outbox()).length;
    if (!await ask(n ? 'Còn ' + n + ' thay đổi CHƯA gửi lên máy chủ – đăng xuất sẽ mất các thay đổi này. Vẫn đăng xuất?' : 'Đăng xuất và xóa dữ liệu trên máy này? (Dữ liệu trên máy chủ vẫn còn.)', 'Đăng xuất')) return;
    await Sync.signOut(); await DB.clearAll(); Lock.clear(); location.reload();
  };
}
async function renderSyncBox(s, ob) {
  const box = $('#syncBox'); if (!box) return;
  ob = ob || await DB.outbox();
  const errs = ob.filter(e => e.err);
  box.innerHTML = '<h2>Đồng bộ</h2>' +
    '<div class="list-i"><div class="m">' + (s.needLogin ? '<b class="bad">Phiên đăng nhập hết hạn</b>' : !s.online ? 'Đang ngoại tuyến – mọi thay đổi vẫn lưu trên máy' : s.syncing ? 'Đang đồng bộ…' : 'Đang kết nối') +
    '<div class="small mute">Chờ gửi: ' + s.pending + ' · Lần đồng bộ gần nhất: ' + (s.lastSync ? new Date(s.lastSync).toLocaleString('vi-VN') : 'chưa có') + (s.message ? '<br><span class="bad">' + esc(s.message) + '</span>' : '') + '</div></div>' +
    (s.needLogin ? '<button class="btn primary" id="relog">Đăng nhập lại</button>' : '<button class="btn primary" id="syncNow"' + (s.syncing || !s.online ? ' disabled' : '') + '>Đồng bộ ngay</button>') + '</div>' +
    (errs.length ? '<div class="list-i"><div class="m"><b class="bad">' + errs.length + ' thay đổi bị máy chủ từ chối</b><div class="small mute">' + errs.slice(0, 3).map(e => esc(({ transactions: 'Giao dịch', habits: 'Thói quen', habit_logs: 'Tick thói quen', categories: 'Hạng mục', accounts: 'Tài khoản', budgets: 'Ngân sách' })[e.table] + ': ' + viErr(e.err))).join('<br>') + '</div></div><button class="btn" id="eRetry">Thử lại</button><button class="btn danger" id="eDrop">Bỏ</button></div>' : '');
  if ($('#syncNow')) $('#syncNow').onclick = () => Sync.now();
  if ($('#relog')) $('#relog').onclick = () => { $('#app').hidden = true; gateLogin('Phiên đăng nhập đã hết hạn. Dữ liệu trên máy vẫn giữ nguyên – đăng nhập lại để tiếp tục đồng bộ.'); };
  if ($('#eRetry')) $('#eRetry').onclick = () => Sync.retryErrors();
  if ($('#eDrop')) $('#eDrop').onclick = async () => { if (await ask('Bỏ ' + errs.length + ' thay đổi lỗi và lấy lại bản trên máy chủ?', 'Bỏ')) Sync.dropErrors(); };
}
/** Dịch lỗi máy chủ sang tiếng Việt dễ hiểu */
function viErr(m) {
  m = String(m || '');
  const ck = m.match(/check constraint "([^"]+)"/);
  if (ck) return ({ transactions_amount_check: 'số tiền phải từ 0 trở lên', habits_target_check: 'mục tiêu phải từ 1 đến 31', habit_logs_id_ok: 'mã đánh dấu không khớp ngày', budgets_valid_from_check: 'tháng hiệu lực phải là ngày 1' })[ck[1]] || 'dữ liệu không hợp lệ (' + ck[1] + ')';
  if (/row-level security/i.test(m)) return 'không có quyền ghi dòng này (khác tài khoản?)';
  if (/foreign key/i.test(m)) return 'hạng mục / tài khoản / thói quen liên quan không còn trên máy chủ';
  if (/null value/i.test(m)) return 'thiếu thông tin bắt buộc';
  return m;
}
function renderHabitList() {
  const today = todayStr();
  const all = D.habits.slice().sort((a, b) => ((a.valid_to && a.valid_to < today) - (b.valid_to && b.valid_to < today)) || a.sort - b.sort);
  $('#hbList').innerHTML = all.length ? all.map(h => { const off = h.valid_to && h.valid_to < today;
    return '<div class="list-i" data-h="' + h.id + '" style="cursor:pointer"><div class="m">' + esc(h.name) + '<div class="small mute">' + esc(h.area || '') + ' · ' + (h.target ? h.target + ' lần/tháng' : 'mỗi ngày') + (off ? ' · <span class="warn">đã ngừng từ ' + h.valid_to.split('-').reverse().join('/') + '</span>' : '') + '</div></div><span class="mute">›</span></div>'; }).join('') : '<div class="empty">Chưa có thói quen.</div>';
  $$('#hbList [data-h]').forEach(el => el.onclick = () => habitForm(D.habits.find(h => h.id === el.dataset.h)));
}
function habitForm(h) {
  const isNew = !h, today = todayStr();
  h = h || { id: uuid(), name: '', area: '', target: null, valid_from: ymNow() + '-01', valid_to: null, sort: D.habits.length };
  const off = h.valid_to && h.valid_to < today;
  openModal('<h3>' + (isNew ? 'Thêm thói quen' : 'Sửa thói quen') + '</h3>' +
    '<label class="l" for="hN">Tên</label><input class="f" id="hN" value="' + esc(h.name) + '">' +
    '<div class="two"><div><label class="l" for="hA">Lĩnh vực</label><input class="f" id="hA" value="' + esc(h.area) + '" list="hAL"><datalist id="hAL">' + [...new Set(D.habits.map(x => x.area).filter(Boolean))].map(a => '<option value="' + esc(a) + '">').join('') + '</datalist></div>' +
    '<div><label class="l" for="hT">Mục tiêu / tháng</label><input class="f" id="hT" inputmode="numeric" placeholder="để trống = mỗi ngày" value="' + (h.target || '') + '"></div></div>' +
    '<p class="small mute">Sửa tên/mục tiêu áp dụng cho mọi tháng. Muốn đổi hẳn sang thói quen khác mà giữ nguyên tháng cũ: bấm "Ngừng theo dõi" rồi thêm thói quen mới.</p>' +
    '<div class="err-t" id="hE"></div><div class="acts">' + (isNew ? '' : off ? '<button class="btn" id="hOn">Theo dõi lại</button>' : '<button class="btn danger" id="hOff">Ngừng theo dõi</button>') + '<span class="sp"></span><button class="btn" id="hX">Hủy</button><button class="btn primary" id="hOk">Lưu</button></div>', () => {
    $('#hX').onclick = closeModal;
    const put = async patch => { const row = Object.assign({}, h, patch, { deleted: false }); delete row._dirty; await DB.save('habits', row); await loadData(); closeModal(); renderSettings(); };
    $('#hOk').onclick = () => {
      const name = $('#hN').value.trim(), tv = $('#hT').value.trim(), t = tv ? parseInt(tv, 10) : null;
      if (!name) return $('#hE').textContent = 'Nhập tên thói quen.';
      if (tv && !(t >= 1 && t <= 31)) return $('#hE').textContent = 'Mục tiêu từ 1 đến 31 lần/tháng (để trống = mỗi ngày).';
      put({ name, area: $('#hA').value.trim() || null, target: t });
    };
    if ($('#hOff')) $('#hOff').onclick = async () => { if (await ask('Ngừng theo dõi "' + h.name + '" từ hôm nay? Dữ liệu các ngày trước vẫn giữ.', 'Ngừng')) { const y = new Date(); y.setDate(y.getDate() - 1); put({ valid_to: ymd(y) }); } };
    if ($('#hOn')) $('#hOn').onclick = () => put({ valid_to: null });
  });
}
function passwordForm() {
  openModal('<h3>Mật khẩu đăng nhập</h3><p class="small mute">Dùng cho tài khoản <b>' + esc(Sync.user() ? Sync.user().email : '') + '</b> trên mọi thiết bị. Nên dài ít nhất 12 ký tự, không dùng lại mật khẩu của dịch vụ khác. Trình duyệt / iCloud Keychain có thể lưu giúp anh.</p>' +
    '<input type="email" autocomplete="username" value="' + esc(Sync.user() ? Sync.user().email : '') + '" hidden>' +
    '<label class="l" for="w1">Mật khẩu mới</label><input class="f" id="w1" type="password" autocomplete="new-password">' +
    '<label class="l" for="w2">Nhập lại</label><input class="f" id="w2" type="password" autocomplete="new-password">' +
    '<div class="err-t" id="wE"></div><div class="acts"><span class="sp"></span><button class="btn" id="wX">Hủy</button><button class="btn primary" id="wOk">Lưu</button></div>', () => {
    $('#wX').onclick = closeModal;
    $('#wOk').onclick = async () => {
      const a = $('#w1').value, b = $('#w2').value;
      if (a.length < 8) return $('#wE').textContent = 'Mật khẩu ít nhất 8 ký tự.';
      if (a !== b) return $('#wE').textContent = 'Hai lần nhập không khớp.';
      if (!navigator.onLine) return $('#wE').textContent = 'Cần có mạng để đặt mật khẩu.';
      $('#wOk').disabled = true;
      try { await Sync.setPassword(a); closeModal(); toast('✔ Đã đặt mật khẩu – dùng để đăng nhập trên iPhone và thiết bị khác'); }
      catch (x) { $('#wE').textContent = /reauthenticat|recent/i.test(x.message || '') ? 'Supabase yêu cầu đăng nhập lại gần đây: đăng xuất, đăng nhập bằng link rồi đặt lại.' : /same/i.test(x.message || '') ? 'Mật khẩu mới trùng mật khẩu cũ.' : /weak|short|characters/i.test(x.message || '') ? 'Mật khẩu chưa đủ mạnh theo cài đặt của Supabase.' : (x.message || String(x)); $('#wOk').disabled = false; }
    };
  });
}
function pinForm() {
  openModal('<h3>Đặt mã PIN</h3><p class="small mute">4–8 chữ số, chỉ lưu (đã mã hóa) trên thiết bị này. Mỗi thiết bị đặt PIN riêng.</p>' +
    '<label class="l" for="p1">Mã PIN mới</label><input class="f pin" id="p1" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password">' +
    '<label class="l" for="p2">Nhập lại</label><input class="f pin" id="p2" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password">' +
    '<div class="err-t" id="pE"></div><div class="acts"><span class="sp"></span><button class="btn" id="pX">Hủy</button><button class="btn primary" id="pOk">Lưu</button></div>', () => {
    $('#pX').onclick = closeModal;
    $('#pOk').onclick = async () => {
      const a = $('#p1').value, b = $('#p2').value;
      if (!/^\d{4,8}$/.test(a)) return $('#pE').textContent = 'PIN gồm 4–8 chữ số.';
      if (a !== b) return $('#pE').textContent = 'Hai lần nhập không khớp.';
      await Lock.set(a); closeModal(); renderSettings(); toast('✔ Đã đặt mã PIN');
    };
  });
}
function exportCsv() {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['Ngày', 'Hạng mục', 'Loại', 'Mô tả', 'Số tiền', 'Tài khoản', 'Mã liên kết', 'Ghi chú']]
    .concat(D.transactions.slice().sort((a, b) => a.tx_date.localeCompare(b.tx_date)).map(t => { const c = D.cat.get(t.category_id) || {}; return [t.tx_date, c.name, c.loai, t.description, t.amount, (D.acc.get(t.account_id) || {}).name, t.link_code, t.note]; }));
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'giao_dich_' + todayStr() + '.csv'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------- Cập nhật phiên bản (service worker) ---------------- */
function registerSW() {
  navigator.serviceWorker.register('sw.js').then(reg => {
    const ask2 = w => { toast('Có bản mới của app – chạm vào đây để cập nhật', '', 15000); $('#toast').onclick = () => { w.postMessage('skip'); }; };
    if (reg.waiting && navigator.serviceWorker.controller) ask2(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask2(w); }); });
  }).catch(() => { });
  // Chỉ tải lại khi THAY bản cũ bằng bản mới (lần cài đầu tiên không tải lại – tránh mất chữ đang gõ)
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded) return; reloaded = true; if (!S.modalDirty) location.reload(); });
}

boot();
