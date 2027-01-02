/* =====================================================================
   SỔ TAY CUỘC ĐỜI – PWA + SUPABASE · bản đầy đủ
   Khởi động, điều hướng, thanh trạng thái đồng bộ
   ===================================================================== */
const APP_VERSION = '1.3.0';
// Views khai báo trong ui.js (các màn hình nạp trước app.js)            // mỗi màn hình: Views.x = { title, render(first, params), fab?, parent? }

const NAV = [
  ['home', 'Tổng quan', 'home'], ['tx', 'Giao dịch', 'tx'], ['habits', 'Thói quen', 'habit'], ['todo', 'Việc', 'todo'], ['more', 'Thêm', 'more']
];
const MORE = [
  ['finance', 'Tài chính', 'money', 'Ngân sách theo kỳ, hạng mục, tài khoản, tài sản – nợ, quỹ dự chi, cho vay, tạm ứng, vàng – ngoại tệ, bảo hiểm'],
  ['report', 'Báo cáo', 'report', 'Đánh giá theo kỳ, xuất PDF / Excel'],
  ['kpis', 'Chỉ số & mục tiêu', 'report', 'Điểm sức khỏe tổng thể, 9 nhóm chỉ số so với mục tiêu, cảnh báo tổng hợp'],
  ['longterm', 'Kế hoạch dài hạn', 'plan', 'Mô hình tài chính 20 năm (3 kịch bản), dự án nhà quê, kế hoạch 20 năm, bánh xe cuộc đời'],
  ['plan', 'Kế hoạch & KPI', 'plan', 'Mục tiêu 4 giai đoạn, KPI theo năm, kế hoạch & rà soát tháng'],
  ['handbook', 'Sổ tay hoạch định', 'book', 'Đọc file Word sổ tay ngay trong app'],
  ['settings', 'Cài đặt', 'gear', 'Đồng bộ, thông báo đẩy, bảo mật, sao lưu, nhật ký thay đổi']
];

const App = {
  view: 'home', params: {}, started: false, history: [],
  go(v, params, noPush) {
    if (!Views[v]) v = 'home';
    if (!noPush && this.view !== v) this.history.push([this.view, this.params]);
    this.view = v; this.params = params || {};
    const V = Views[v];
    $('#title').textContent = V.title || '';
    const top = V.parent || v;
    $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === top || (a.dataset.v === 'more' && MORE.some(m => m[0] === top))));
    $('#fab').hidden = !V.fab; if (V.fab) { $('#fab').onclick = V.fab; $('#fab').setAttribute('aria-label', V.fabLabel || 'Thêm'); }
    $('#backBtn').hidden = !V.parent;
    window.scrollTo(0, 0);
    try { V.render(true, this.params); } catch (e) { console.error(e); $('#view').innerHTML = '<div class="card bad">Lỗi hiển thị: ' + esc(e.message) + '</div>'; }
  },
  back() { const p = Views[this.view].parent; if (p) this.go(p, this.parentParams || {}, true); },
  rerender() { const V = Views[this.view]; if (!V) return; if (V.keepScroll) { const y = window.scrollY; V.render(false, this.params); window.scrollTo(0, y); } else V.render(false, this.params); }
};

/* ---------------- Khởi động ---------------- */
async function boot() {
  initModal();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') registerSW();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { }
  if (!Sync.configured) return gateSetup();
  const ses = await Sync.session();
  if (!ses) return gateLogin();
  await afterLogin(ses.user);
}
async function afterLogin(user) {
  const prev = await DB.meta('uid');
  if (prev && prev !== user.id) await DB.clearAll();
  await DB.meta('uid', user.id); await DB.meta('email', user.email);
  if (Lock.hasPin() && !Lock.unlocked) return Lock.show(() => startApp());
  startApp();
}
async function startApp() {
  $('#screen').innerHTML = ''; $('#app').hidden = false;
  if (App.started) { App.rerender(); return; }
  App.started = true;
  $('#nav').innerHTML = NAV.map(([v, l, i]) => '<a data-v="' + v + '">' + ic(i) + '<span>' + l + '</span></a>').join('') +
    '<div class="nav-more">' + MORE.map(([v, l, i]) => '<a data-v="' + v + '">' + ic(i) + '<span>' + l + '</span></a>').join('') + '</div>';
  $$('#nav a').forEach(a => a.onclick = () => App.go(a.dataset.v));
  $('#backBtn').onclick = () => App.back();
  document.addEventListener('click', e => { const g = e.target.closest && e.target.closest('[data-go]'); if (g) { e.preventDefault(); App.go(g.dataset.go, g.dataset.p ? JSON.parse(g.dataset.p) : {}); } });
  await loadData();
  Sync.subscribe(renderChip);
  Sync.onPulled = async () => { await loadData(); if (/lần đầu/.test($('#toast').textContent)) $('#toast').hidden = true; if (!$('#modal').hidden) UI.stale = true; else App.rerender(); };
  DB.onChange = () => Sync.kick();
  $('#syncChip').onclick = () => { if (!navigator.onLine) return toast('Đang ngoại tuyến – dữ liệu vẫn lưu trên máy, sẽ gửi khi có mạng.'); Sync.now(); };
  Lock.watch();
  const h = location.hash.match(/^#(\w+)(?:=(.+))?/);
  App.go(h && Views[h[1]] ? h[1] : 'home', h && h[2] ? { focus: decodeURIComponent(h[2]) } : {});
  if (h) history.replaceState(null, '', location.pathname);
  if (!D.categories.length) toast('Đang tải dữ liệu lần đầu…', '', 4000);
  Sync.start();
  if (Views.settings && Views.settings.afterStart) Views.settings.afterStart();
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
  if (App.view === 'settings' && Views.settings.onSync) Views.settings.onSync(s);
}

/* ---------------- Màn hình "Thêm" ---------------- */
Views.more = {
  title: 'Thêm',
  render() {
    $('#view').innerHTML = MORE.map(([v, l, i, d]) => '<div class="card link" data-go="' + v + '"><div class="row">' + ic(i, 'lg') + '<div class="sp"><b>' + l + '</b><div class="small mute">' + d + '</div></div><span class="mute">›</span></div></div>').join('') +
      '<div class="card link" id="lockNow"><div class="row">' + ic('lock', 'lg') + '<div class="sp"><b>Khóa app</b><div class="small mute">' + (Lock.hasPin() ? 'Khóa ngay, mở lại bằng mã PIN' : 'Đặt mã PIN ở Cài đặt để dùng') + '</div></div></div></div>';
    $('#lockNow').onclick = () => { if (!Lock.hasPin()) return App.go('settings'); Lock.lockNow(); };
  }
};

/* ---------------- Cập nhật phiên bản (service worker) ---------------- */
function registerSW() {
  navigator.serviceWorker.register('sw.js').then(reg => {
    const ask2 = w => { toast('Có bản mới của app – chạm vào đây để cập nhật', '', 15000); $('#toast').onclick = () => { w.postMessage('skip'); }; };
    if (reg.waiting && navigator.serviceWorker.controller) ask2(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask2(w); }); });
  }).catch(() => { });
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded) return; reloaded = true; if (!UI.modalDirty) location.reload(); });
  // Bấm vào thông báo đẩy khi app đang mở
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'open') App.go(e.data.view || 'todo', { focus: e.data.focus }); if (e.data && e.data.type === 'synced') Sync.kick(0); });
}

window.addEventListener('DOMContentLoaded', boot);
