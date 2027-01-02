/* =====================================================================
   CÀI ĐẶT: đồng bộ, thông báo đẩy, nhắc việc mặc định, bảo mật,
   sao lưu, nhật ký thay đổi hệ thống, xuất dữ liệu, tài khoản
   ===================================================================== */
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const devId = () => { let d = localStorage.getItem('sotay-dev-id'); if (!d) { d = uuid(); localStorage.setItem('sotay-dev-id', d); } return d; };

Views.settings = {
  title: 'Cài đặt', parent: 'more',
  async render() {
    const email = await DB.meta('email'), rc = remCfg();
    const pushOk = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const myPush = D.push_subs.find(p => p.id === devId());
    $('#view').innerHTML =
      '<div class="card" id="syncBox"></div>' +
      '<div class="card"><h2>' + ic('bell') + ' Thông báo đẩy (chuông nhắc việc)</h2>' +
      (!pushOk ? '<div class="warn small">Trình duyệt này không hỗ trợ thông báo đẩy.' + (/iPhone|iPad/.test(navigator.userAgent) ? ' Trên iPhone: thêm app ra Màn hình chính (iOS 16.4 trở lên) rồi mở từ biểu tượng đó.' : '') + '</div>' :
        /iPhone|iPad/.test(navigator.userAgent) && !isStandalone() ? '<div class="warn small">Trên iPhone, thông báo chỉ bật được khi mở app từ biểu tượng trên Màn hình chính.</div>' : '') +
      '<div class="list-i"><div class="m">Khóa thông báo<div class="small mute">' + (setting('push_public_key') ? 'Đã tạo · ' + esc(setting('push_public_key').slice(0, 16)) + '…' : 'Chưa tạo – cần làm một lần (Hướng dẫn Bước 12)') + '</div></div><button class="btn sm" id="pKey">' + (setting('push_public_key') ? 'Tạo lại' : 'Tạo khóa') + '</button></div>' +
      '<div class="list-i"><div class="m">Thiết bị này<div class="small mute">' + (myPush ? '✔ Đã đăng ký nhận thông báo' : Notification && Notification.permission === 'denied' ? 'Đã chặn thông báo – bật lại trong Cài đặt của máy' : 'Chưa đăng ký') + '</div></div>' + (pushOk && setting('push_public_key') ? (myPush ? '<button class="btn sm" id="pTest">Gửi thử</button><button class="btn sm" id="pOff">Tắt</button>' : '<button class="btn sm primary" id="pOn">Bật thông báo</button>') : '') + '</div>' +
      (D.push_subs.length ? '<div class="small mute">Thiết bị nhận thông báo: ' + D.push_subs.map(p => esc(decodeURIComponent(p.device || '?')) + (p.fails ? ' (lỗi ' + p.fails + ')' : '')).join(', ') + '</div>' : '') +
      '<div class="two" style="margin-top:8px"><div><label class="l">Giờ nhắc cho việc không ghi giờ / mốc</label><input class="f" type="time" id="rcH" value="' + esc(rc.hour || '08:00') + '"></div><div><label class="l">Mốc: nhắc trước mặc định (ngày)</label><input class="f" id="rcM" inputmode="numeric" value="' + (rc.milestoneDays == null ? 3 : rc.milestoneDays) + '"></div></div>' +
      '<label class="l">Mức nhắc mặc định cho việc mới</label><div class="chips" id="rcD">' + REMIND_OPTS.map(([m, l]) => '<span class="chip sm' + ((rc.defaults || []).includes(m) ? ' on' : '') + '" data-rm="' + m + '">' + l + '</span>').join('') + '</div>' +
      '<button class="btn sm" id="rcSave" style="margin-top:8px">Lưu cài đặt nhắc</button></div>' +
      '<div class="card"><h2>' + ic('lock') + ' Bảo mật</h2>' +
      '<div class="list-i"><div class="m">Mật khẩu đăng nhập<div class="small mute">Dùng để đăng nhập trên thiết bị mới</div></div><button class="btn sm" id="pwSet">Đặt / đổi</button></div>' +
      '<div class="list-i"><div class="m">Mã PIN mở app (thiết bị này)<div class="small mute">' + (Lock.hasPin() ? 'Đang bật · tự khóa sau ' + Lock.minutes() + ' phút' : 'Chưa đặt') + '</div></div><button class="btn sm" id="pinSet">' + (Lock.hasPin() ? 'Đổi' : 'Đặt PIN') + '</button>' + (Lock.hasPin() ? '<button class="btn sm" id="pinOff">Tắt</button>' : '') + '</div>' +
      (Lock.hasPin() ? '<div class="list-i"><div class="m">Tự khóa sau</div><select class="f" id="lockMin" style="width:auto">' + [1, 3, 5, 10, 30].map(m => '<option' + (m === Lock.minutes() ? ' selected' : '') + ' value="' + m + '">' + m + ' phút</option>').join('') + '</select></div>' : '') +
      '<div class="list-i"><div class="m">Tên thiết bị<div class="small mute">Hiện trong nhật ký thay đổi</div></div><input class="f" id="devN" style="width:150px" value="' + esc(decodeURIComponent(deviceName())) + '"></div></div>' +
      '<div class="card"><h2>Sao lưu & dữ liệu</h2><div class="small mute">Máy chủ tự sao lưu mỗi đêm (nếu đã chạy 05_lich_tu_dong.sql), giữ 30 bản.</div><div id="bkList" class="small"></div>' +
      '<div class="acts"><button class="btn" id="bkNow">Sao lưu ngay</button><button class="btn" id="xlsAll">Xuất Excel toàn bộ</button><button class="btn" id="csvTx">CSV giao dịch</button><button class="btn" id="bkRestore">Khôi phục từ file JSON</button><input type="file" id="bkFile" accept=".json,application/json" hidden></div>' +
      '<div class="small mute" style="margin-top:8px">' + TABLES.filter(t => D[t] && D[t].length).map(t => (TBL_NAME[t] || t) + ': ' + D[t].length).join(' · ') + '</div></div>' +
      '<div class="card"><h2>' + ic('repeat') + ' Cầu nối Google (sao lưu Drive · Google Maps)</h2><div class="small mute">Một Google Apps Script của chính anh: sao lưu về My Drive/SO_TAY_CUOC_DOI/SAO_LUU mỗi đêm và ước tính thời gian di chuyển. Cài theo Hướng dẫn – Phần I.</div>' +
        '<label class="l">Địa chỉ web app (…/exec)</label><input class="f" id="gbUrl" value="' + esc((setting('google_bridge') || {}).url || '') + '" placeholder="https://script.google.com/macros/s/…/exec">' +
        '<div class="two"><div><label class="l">Khóa cầu nối (BRIDGE_KEY)</label><input class="f" id="gbKey" type="password" autocomplete="off" value="' + esc((setting('google_bridge') || {}).key || '') + '"></div><div><label class="l">Phương tiện</label><select class="f" id="gbMode">' + [['driving', 'Ô tô / xe máy'], ['walking', 'Đi bộ'], ['bicycling', 'Xe đạp'], ['transit', 'Phương tiện công cộng']].map(([k, l]) => '<option value="' + k + '"' + (((setting('google_bridge') || {}).mode || 'driving') === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div></div>' +
        '<label class="l">Địa chỉ xuất phát mặc định (nhà / cơ quan)</label><input class="f" id="gbFrom" value="' + esc((setting('google_bridge') || {}).origin || '') + '" placeholder="Số nhà, đường, quận, thành phố">' +
        '<div class="small mute">Google Maps không có chế độ xe máy riêng – dùng "Ô tô / xe máy" (thời gian theo ô tô, giờ cao điểm có tính kẹt xe).</div>' +
        '<div class="acts"><button class="btn" id="gbSave">Lưu</button><button class="btn" id="gbTest">Kiểm tra kết nối</button><button class="btn" id="gbBk">Sao lưu lên Drive ngay</button></div><div id="gbSt" class="small"></div></div>' +
      '<div class="card"><div class="row"><h2 class="grow">Nhật ký thay đổi hệ thống</h2><select class="f" id="lgDays" style="width:auto"><option value="7">7 ngày</option><option value="30" selected>30 ngày</option><option value="365">1 năm</option><option value="0">Tất cả</option></select></div><div class="small mute">Ghi tự động mọi thay đổi ngân sách, hạng mục, quỹ, tài khoản, thói quen, KPI… dù sửa ở thiết bị nào hay trong Supabase.</div><div id="lgList" class="small">Đang tải…</div></div>' +
      '<div class="card"><h2>Tài khoản</h2><div class="list-i"><div class="m">' + esc(email || '') + '<div class="small mute">Phiên bản ' + APP_VERSION + '</div></div><button class="btn danger sm" id="out">Đăng xuất</button></div></div>';
    this.onSync(Sync.status());
    this.bind(); this.loadBackups(); this.loadLog(30);
  },
  bind() {
    $('#pKey').onclick = () => this.makeKeys();
    if ($('#pOn')) $('#pOn').onclick = () => this.subscribe();
    if ($('#pOff')) $('#pOff').onclick = () => this.unsubscribe();
    if ($('#pTest')) $('#pTest').onclick = () => this.test();
    $$('#rcD [data-rm]').forEach(c => c.onclick = () => c.classList.toggle('on'));
    $('#rcSave').onclick = async () => { await saveSetting('reminder', { hour: $('#rcH').value || '08:00', milestoneDays: Math.max(0, parseInt($('#rcM').value, 10) || 0), defaults: $$('#rcD .on').map(x => +x.dataset.rm) }); toast('✔ Đã lưu cài đặt nhắc'); };
    $('#pwSet').onclick = passwordForm; $('#pinSet').onclick = pinForm;
    if ($('#pinOff')) $('#pinOff').onclick = async () => { if (await ask('Tắt mã PIN trên thiết bị này?', 'Tắt')) { Lock.clear(); this.render(); } };
    if ($('#lockMin')) $('#lockMin').onchange = e => { Lock.setMinutes(e.target.value); toast('Đã lưu'); };
    $('#devN').onchange = e => { localStorage.setItem('sotay-device', e.target.value.trim().slice(0, 40) || 'Thiết bị'); toast('Đã đổi tên – có hiệu lực sau khi mở lại app'); };
    $('#bkNow').onclick = async () => { if (!navigator.onLine) return toast('Cần có mạng', 'bad'); await Sync.now(); const { error } = await Sync.client().rpc('backup_now'); if (error) return toast('Lỗi: ' + error.message, 'bad'); toast('✔ Đã tạo bản sao lưu'); this.loadBackups(); };
    $('#xlsAll').onclick = () => this.exportAll();
    $('#bkRestore').onclick = () => $('#bkFile').click();
    $('#bkFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) this.restore(f); };
    $('#gbSave').onclick = async () => { await saveSetting('google_bridge', { url: $('#gbUrl').value.trim(), key: $('#gbKey').value.trim(), mode: $('#gbMode').value, origin: $('#gbFrom').value.trim() }); toast('✔ Đã lưu cầu nối Google'); this.bridgeStatus(); };
    $('#gbTest').onclick = async () => { await $('#gbSave').onclick(); };
    $('#gbBk').onclick = async () => { $('#gbSt').textContent = 'Đang sao lưu lên Google Drive… (có thể mất 1 phút)'; try { const r = await gBridge('backup', {}, 330000); this.gbMsg = '<div class="good">✔ Vừa sao lưu ' + fmt(r.rows) + ' dòng vào Google Drive (' + Math.round(r.ms / 1000) + ' giây)</div>'; } catch (err) { this.gbMsg = '<div class="bad">Sao lưu lên Drive lỗi: ' + esc(err.message) + '</div>'; } this.bridgeStatus(); };
    this.bridgeStatus();
    $('#csvTx').onclick = () => Views.tx.csv(D.transactions);
    $('#lgDays').onchange = e => this.loadLog(+e.target.value);
    $('#out').onclick = async () => { const n = (await DB.outbox()).length; if (!await ask(n ? 'Còn ' + n + ' thay đổi CHƯA gửi lên máy chủ – đăng xuất sẽ mất. Vẫn đăng xuất?' : 'Đăng xuất và xóa dữ liệu trên máy này? (Dữ liệu trên máy chủ vẫn còn.)', 'Đăng xuất', true)) return; await Sync.signOut(); await DB.clearAll(); Lock.clear(); location.reload(); };
  },
  onSync(s) {
    const box = $('#syncBox'); if (!box) return;
    DB.outbox().then(ob => {
      const errs = ob.filter(e => e.err);
      box.innerHTML = '<h2>Đồng bộ</h2><div class="list-i"><div class="m">' + (s.needLogin ? '<b class="bad">Phiên đăng nhập hết hạn</b>' : !s.online ? 'Đang ngoại tuyến – mọi thay đổi vẫn lưu trên máy' : s.syncing ? 'Đang đồng bộ…' : 'Đang kết nối') +
        '<div class="small mute">Chờ gửi: ' + s.pending + ' · Lần gần nhất: ' + (s.lastSync ? new Date(s.lastSync).toLocaleString('vi-VN') : 'chưa có') + (s.message ? '<br><span class="bad">' + esc(s.message) + '</span>' : '') + '</div></div>' +
        (s.needLogin ? '<button class="btn primary sm" id="relog">Đăng nhập lại</button>' : '<button class="btn primary sm" id="syncNow"' + (s.syncing || !s.online ? ' disabled' : '') + '>Đồng bộ ngay</button>') + '</div>' +
        (errs.length ? '<div class="list-i"><div class="m"><b class="bad">' + errs.length + ' thay đổi bị máy chủ từ chối</b><div class="small mute">' + errs.slice(0, 3).map(e => esc((TBL_NAME[e.table] || e.table) + ': ' + viErr(e.err))).join('<br>') + '</div></div><button class="btn sm" id="eRetry">Thử lại</button><button class="btn sm danger" id="eDrop">Bỏ</button></div>' : '');
      if ($('#syncNow')) $('#syncNow').onclick = () => Sync.now();
      if ($('#relog')) $('#relog').onclick = () => { $('#app').hidden = true; gateLogin('Phiên đăng nhập đã hết hạn. Dữ liệu trên máy vẫn giữ nguyên – đăng nhập lại để tiếp tục đồng bộ.'); };
      if ($('#eRetry')) $('#eRetry').onclick = () => Sync.retryErrors();
      if ($('#eDrop')) $('#eDrop').onclick = async () => { if (await ask('Bỏ ' + errs.length + ' thay đổi lỗi và lấy lại bản trên máy chủ?', 'Bỏ', true)) Sync.dropErrors(); };
    });
  },
  /* ---------- Thông báo đẩy ---------- */
  async makeKeys() {
    if (setting('push_public_key') && !await ask('Tạo khóa mới? Các thiết bị đã bật thông báo phải bật lại, và phải dán khóa mới vào Supabase.', 'Tạo khóa mới', true)) return;
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const secret = b64u(crypto.getRandomValues(new Uint8Array(24)));
    const email = await DB.meta('email');
    await saveSetting('push_public_key', pub);
    const box = (k, v) => '<label class="l">' + k + '</label><div class="row" style="gap:6px"><input class="f mono" readonly value="' + esc(v) + '"><button class="btn sm" data-cp="' + esc(v) + '">Chép</button></div>';
    openModal('<h3>Khóa thông báo đẩy</h3><p class="small">Vào Supabase → <b>Edge Functions</b> → <b>Secrets</b> (hoặc Project Settings → Edge Functions), thêm <b>4 secret</b> dưới đây. <b class="bad">Khóa riêng (PRIVATE) chỉ hiện một lần</b> – chép ngay, không gửi cho ai.</p>' +
      box('VAPID_PUBLIC_KEY', pub) + box('VAPID_PRIVATE_KEY', jwk.d) + box('VAPID_SUBJECT', 'mailto:' + (email || 'ban@example.com')) + box('CRON_SECRET', secret) +
      '<p class="small mute">CRON_SECRET cũng dán vào file <code>05_lich_tu_dong.sql</code> (Bước 13). Khóa công khai đã lưu vào app.</p><div class="acts"><span class="sp"></span><button class="btn primary" id="kOk">Đã chép xong</button></div>', () => {
      $$('[data-cp]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.cp); b.textContent = '✔'; } catch (e) { b.previousSibling.select(); } });
      $('#kOk').onclick = () => { closeModal(); this.render(); };
    });
  },
  async subscribe() {
    try {
      const perm = await Notification.requestPermission(); if (perm !== 'granted') return toast('Chưa cho phép thông báo', 'bad');
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub) { try { await sub.unsubscribe(); } catch (e) { } }
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(setting('push_public_key')) });
      const j = sub.toJSON();
      await save('push_subs', { id: devId(), endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device: deviceName(), fails: 0 });
      await Sync.now(); toast('✔ Đã bật thông báo trên thiết bị này'); this.render();
    } catch (e) { toast('Không bật được: ' + (e.message || e), 'bad', 8000); }
  },
  async unsubscribe() { try { const reg = await navigator.serviceWorker.ready; const s = await reg.pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (e) { } const p = byId('push_subs', devId()); if (p) await remove('push_subs', p); this.render(); },
  async test() {
    if (!navigator.onLine) return toast('Cần có mạng', 'bad');
    await Sync.now();
    try { const { data, error } = await Sync.client().functions.invoke('send-reminders', { body: { test: true } }); if (error) throw error; toast(data && data.sent ? '✔ Đã gửi ' + data.sent + ' thông báo thử – chờ vài giây' : 'Máy chủ không gửi được: ' + esc(JSON.stringify(data)), data && data.sent ? '' : 'bad', 8000); }
    catch (e) { toast(await fnErr(e, 'send-reminders') + ' Xem hướng dẫn Bước 10 và 12.', 'bad', 12000); }
  },
  /** Gọi sau khi mở app: làm mới đăng ký nếu trình duyệt đổi endpoint */
  async afterStart() {
    try { if (!('PushManager' in window) || !setting('push_public_key')) return; const reg = await navigator.serviceWorker.ready; const s = await reg.pushManager.getSubscription(); const mine = byId('push_subs', devId()); if (s && mine && mine.endpoint !== s.endpoint) { const j = s.toJSON(); await save('push_subs', Object.assign({}, mine, { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, fails: 0 })); } } catch (e) { }
  },
  async bridgeStatus() {
    const box = $('#gbSt'); if (!box) return; const c = setting('google_bridge') || {};
    if (!c.url) { box.innerHTML = '<span class="mute">Chưa cài.</span>'; return; }
    if (!navigator.onLine) { box.textContent = 'Cần có mạng để kiểm tra.'; return; }
    box.textContent = 'Đang kiểm tra…';
    try {
      const r = await gBridge('status');
      const last = r.last ? new Date(r.last.at) : null, old = !last || Date.now() - last > 36 * 3600e3;
      box.innerHTML = '<span class="good">✔ Kết nối được.</span> ' + (r.trigger ? 'Lịch sao lưu mỗi đêm: <b>đang bật</b>. ' : '<span class="warn">Chưa đặt lịch sao lưu – chạy hàm caiDat trong Apps Script.</span> ') +
        (last ? '<span class="' + (old ? 'warn' : '') + '">Bản gần nhất: ' + last.toLocaleString('vi-VN') + ' · ' + fmt(r.last.rows) + ' dòng.</span> ' : '<span class="warn">Chưa có bản sao lưu nào.</span> ') +
        (r.error && (!last || new Date(r.error.at) > last) ? '<div class="bad">Lỗi lần gần nhất: ' + esc(r.error.error) + '</div>' : '') + (this.gbMsg || '');
    } catch (err) { box.innerHTML = '<span class="bad">' + esc(err.message) + '</span>'; }
  },
  /** Khôi phục từ file JSON (file tải ở danh sách sao lưu hoặc file trong Drive/SAO_LUU): ghi đè các dòng cùng mã, không xóa dòng mới hơn */
  async restore(file) {
    let doc; try { doc = JSON.parse(await file.text()); } catch (e) { return toast('File không phải JSON hợp lệ', 'bad'); }
    if (doc && doc.users) { const k = Object.keys(doc.users); doc = doc.users[k[0]]; }
    const ts = TABLES.filter(t => t !== 'push_subs' && Array.isArray(doc && doc[t]));
    const n = sum(ts, t => doc[t].length);
    if (!n) return toast('File không có dữ liệu sổ tay', 'bad');
    if (!await ask('Khôi phục ' + fmt(n) + ' dòng từ bản sao lưu ' + (doc.created_at ? new Date(doc.created_at).toLocaleString('vi-VN') : '') + '?\n\nDòng cùng mã sẽ bị ghi đè bằng bản trong file; dòng tạo sau ngày sao lưu vẫn giữ. Nên bấm "Sao lưu ngay" trước.', 'Khôi phục', true)) return;
    toast('Đang khôi phục…', '', 60000); let k = 0;
    for (const t of ts) for (const r of doc[t]) { const row = Object.assign({}, r); delete row.user_id; delete row.updated_at; row.deleted = false; await save(t, row); if (++k % 200 === 0) $('#toast').textContent = 'Đang khôi phục… ' + k + '/' + n; }
    toast('✔ Đã khôi phục ' + fmt(k) + ' dòng – đang gửi lên máy chủ'); Sync.now(); App.rerender();
  },
  /* ---------- Sao lưu ---------- */
  async loadBackups() {
    const box = $('#bkList'); if (!box || !navigator.onLine) { if (box) box.textContent = 'Cần có mạng để xem danh sách sao lưu.'; return; }
    const { data, error } = await Sync.client().from('backups').select('id,created_at,rows').order('created_at', { ascending: false }).limit(10);
    if (error) { box.innerHTML = '<span class="mute">Chưa đọc được (' + esc(error.message) + ')</span>'; return; }
    box.innerHTML = data.length ? data.map(b => '<div class="row"><span class="grow">' + new Date(b.created_at).toLocaleString('vi-VN') + ' · ' + fmt(b.rows) + ' dòng</span><button class="btn sm" data-bk="' + b.id + '">Tải JSON</button></div>').join('') : '<span class="mute">Chưa có bản sao lưu.</span>';
    $$('[data-bk]', box).forEach(x => x.onclick = async () => { const { data: d, error: e } = await Sync.client().from('backups').select('data,created_at').eq('id', +x.dataset.bk).single(); if (e) return toast(e.message, 'bad'); dl('sao_luu_so_tay_' + d.created_at.slice(0, 10) + '.json', new Blob([JSON.stringify(d.data)], { type: 'application/json' })); });
  },
  async exportAll() {
    try { await loadScript('vendor/xlsx.full.min.js'); } catch (e) { return toast(e.message, 'bad'); }
    const wb = XLSX.utils.book_new();
    TABLES.filter(t => t !== 'push_subs' && D[t] && D[t].length).forEach(t => {
      const rows = D[t].map(r => { const o = {}; Object.keys(r).forEach(k => { if (k[0] !== '_' && k !== 'user_id' && k !== 'deleted') o[k] = typeof r[k] === 'object' && r[k] !== null ? JSON.stringify(r[k]) : r[k]; }); return o; });
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), (TBL_NAME[t] || t).slice(0, 31));
    });
    XLSX.writeFile(wb, 'So_tay_toan_bo_' + todayStr() + '.xlsx');
  },
  /* ---------- Nhật ký ---------- */
  async loadLog(days) {
    const box = $('#lgList'); if (!box) return;
    if (!navigator.onLine) { box.textContent = 'Cần có mạng để xem nhật ký.'; return; }
    let q = Sync.client().from('change_log').select('*').order('at', { ascending: false }).limit(300);
    if (days) q = q.gte('at', new Date(Date.now() - days * 864e5).toISOString());
    const { data, error } = await q;
    if (error) { box.innerHTML = '<span class="mute">Chưa đọc được (' + esc(error.message) + ')</span>'; return; }
    box.innerHTML = data.length ? data.map(r => '<div class="log"><span class="mute">' + new Date(r.at).toLocaleString('vi-VN') + ' · ' + esc(decodeURIComponent(r.source || '')) + '</span><br><b>' + esc(TBL_L[r.tbl] || r.tbl) + '</b> · ' + esc(r.label || '') + ' – ' + esc(describeChanges(r)) + '</div>').join('') : '<span class="mute">Không có thay đổi.</span>';
  }
};
const TBL_NAME = { accounts: 'Tài khoản', categories: 'Hạng mục', budgets: 'Ngân sách', funds: 'Quỹ', fund_events: 'Lịch chi quỹ', savings: 'Quỹ tích lũy', saving_moves: 'Biến động quỹ tích lũy', assets: 'Khoản mục TS-nợ', balances: 'Số dư tháng', loans: 'Cho vay-tạm ứng', price_codes: 'Mã giá', prices: 'Giá', holdings: 'Nắm giữ', insurance: 'Bảo hiểm', phases: 'Giai đoạn', goals: 'KPI', monthly_plans: 'Kế hoạch tháng', settings: 'Cài đặt', habits: 'Thói quen', habit_logs: 'Tick thói quen', daily_metrics: 'Chỉ số ngày', books: 'Sách', reading_logs: 'Nhật ký đọc', items: 'Việc-mốc-hành động', item_occurrences: 'Lần thực hiện', transactions: 'Giao dịch', push_subs: 'Thiết bị thông báo' };
/** Dịch lỗi máy chủ sang tiếng Việt */
function viErr(m) {
  m = String(m || ''); const ck = m.match(/check constraint "([^"]+)"/);
  if (ck) return ({ transactions_amount_check: 'số tiền phải từ 0 trở lên', habits_target_check: 'mục tiêu 1–31', items_range_ok: 'ngày kết thúc trước ngày bắt đầu', item_occurrences_status_check: 'máy chủ chưa hỗ trợ dời lịch – chạy file 10_doi_lich_moc.sql', budgets_valid_from_check: 'tháng hiệu lực phải là ngày 1' })[ck[1]] || 'dữ liệu không hợp lệ (' + ck[1] + ')';
  if (/row-level security/i.test(m)) return 'không có quyền ghi dòng này';
  if (/foreign key/i.test(m)) return 'mục liên quan không còn trên máy chủ';
  if (/does not exist|relation|PGRST205|Could not find the table|column/i.test(m)) return 'máy chủ chưa có bảng/cột này – chạy các file SQL nâng cấp mới (07_quy_tich_luy.sql, 09_nguon_gia_du_phong.sql, 10_doi_lich_moc.sql)';
  return m;
}
