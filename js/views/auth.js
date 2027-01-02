/* Đăng nhập, khóa PIN, mật khẩu – tách từ bản thử 0.1.2 (đã kiểm thử) */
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
  /* Cửa sổ nhập liệu đang mở khi khóa: cất nguyên các phần tử (giữ chữ đã gõ, trình nghe sự kiện), mở khóa xong đặt lại */
  function stash() {
    const m = $('#modal'), b = $('#modalBody'); if (!m || m.hidden || !b.firstChild) return null;
    if (document.activeElement && b.contains(document.activeElement)) document.activeElement.blur();   // cho sự kiện change chạy khi ô còn trong cửa sổ
    const frag = document.createDocumentFragment(); while (b.firstChild) frag.appendChild(b.firstChild);
    const st = { frag, gen: b.dataset.gen, cls: b.className }; m.hidden = true; return st;
  }
  function restore(st) {
    if (!st) return; const m = $('#modal'), b = $('#modalBody');
    b.innerHTML = ''; b.appendChild(st.frag); b.dataset.gen = st.gen; b.className = st.cls; m.hidden = false;
    toast('Đã mở lại cửa sổ đang nhập dở – bấm Lưu để ghi');
  }
  function doLock() {
    if (!get() || !unlocked) return;
    unlocked = false; const st = stash(); $('#app').hidden = true;
    show(() => { $('#screen').innerHTML = ''; $('#app').hidden = false; restore(st); });
  }
  function watch() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > minutes() * 60000) doLock();
    });
    // không thao tác quá thời gian tự khóa (kể cả khi app vẫn đang mở) → khóa
    let last = Date.now(); const poke = () => { last = Date.now(); };
    ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(ev => document.addEventListener(ev, poke, { passive: true, capture: true }));
    setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - last > minutes() * 60000) doLock(); }, 20000);
  }
  function lockNow() { if (!get()) return; doLock(); }
  return { hasPin: () => !!get(), set, clear, show, watch, lockNow, minutes, setMinutes: m => localStorage.setItem(TKEY, m), get unlocked() { return unlocked; } };
})();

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
      await Lock.set(a); closeModal(); App.rerender(); toast('✔ Đã đặt mã PIN');
    };
  });
}
