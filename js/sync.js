/* =====================================================================
   ĐỒNG BỘ VỚI SUPABASE
   push(): gửi hàng đợi outbox lên (upsert theo id) – bảng cha trước.
   pull(): kéo các dòng có updated_at mới hơn mốc lần trước (lùi 2 phút
           cho chắc), bỏ qua dòng đang có thay đổi chờ gửi trên máy này.
   Chạy khi: mở app, có mạng trở lại, quay lại app, sau mỗi lần lưu
   (trễ 1,5 giây) và mỗi 60 giây.
   ===================================================================== */
/** Tên thiết bị (hiện trong nhật ký thay đổi) – đổi được ở Cài đặt */
function deviceName() {
  let n = localStorage.getItem('sotay-device');
  if (!n) { const u = navigator.userAgent; n = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Máy tính Windows' : 'Trình duyệt'; localStorage.setItem('sotay-device', n); }
  return encodeURIComponent(n).slice(0, 60);
}
const Sync = (() => {
  const C = window.SOTAY_CONFIG || {};
  const configured = !!(C.SUPABASE_URL && C.SUPABASE_KEY && !/YOUR-/.test(C.SUPABASE_URL + C.SUPABASE_KEY));
  const sb = configured && window.supabase ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit', storageKey: 'sotay-auth' },
    global: { fetch: (u, o) => fetch(u, Object.assign({}, o, { cache: 'no-store' })),   // luôn lấy dữ liệu mới nhất
              headers: { 'x-device': deviceName() } }                                       // tên thiết bị → nhật ký thay đổi
  }) : null;

  const st = { online: navigator.onLine, syncing: false, pending: 0, errors: 0, lastSync: null, needLogin: false, message: '' };
  const subs = new Set();
  const emit = () => subs.forEach(f => { try { f(Object.assign({}, st)); } catch (e) { } });
  let timer = null, running = null, user = null;

  const isNetErr = e => !e || !e.code || /fetch|network|Load failed|timeout/i.test(e.message || '');
  const isAuthErr = e => e && (/JWT|jwt|PGRST30[0-9]/.test((e.code || '') + ' ' + (e.message || '')) || e.status === 401);
  const clean = (row, uid) => { const o = {}; Object.keys(row).forEach(k => { if (k[0] !== '_') o[k] = row[k]; }); delete o.updated_at; if (uid) o.user_id = uid; return o; };

  async function refreshCounts() {
    const ob = await DB.outbox(); st.pending = ob.length; st.errors = ob.filter(e => e.err).length;
  }
  async function session() {
    if (!sb) return null;
    const { data } = await sb.auth.getSession();
    user = data && data.session ? data.session.user : null;
    return data && data.session;
  }

  async function pushTable(t, entries) {
    for (let i = 0; i < entries.length; i += 200) {
      const part = entries.slice(i, i + 200);
      const locals = await Promise.all(part.map(e => DB.get(t, e.id)));
      const rows = locals.map((r, k) => r ? clean(r, user.id) : null);
      const ok = rows.map(r => !!r);
      const send = rows.filter(Boolean);
      if (!send.length) { await DB.delMany('outbox', part.map(e => e.key)); continue; }
      let { data, error } = await sb.from(t).upsert(send, { onConflict: 'id' }).select();
      if (error && isAuthErr(error)) { await sb.auth.refreshSession(); ({ data, error } = await sb.from(t).upsert(send, { onConflict: 'id' }).select()); }
      if (error) {
        if (isNetErr(error)) throw error;
        if (isAuthErr(error)) { st.needLogin = true; throw error; }
        // Lỗi dữ liệu: gửi từng dòng để tách dòng lỗi, các dòng khác vẫn đi tiếp
        data = [];
        for (let k = 0; k < part.length; k++) {
          if (!ok[k]) continue;
          const one = await sb.from(t).upsert([rows[k]], { onConflict: 'id' }).select();
          if (one.error) {
            if (isNetErr(one.error)) throw one.error;
            await DB.putMany('outbox', [Object.assign({}, part[k], { err: one.error.message || 'Lỗi không rõ' })]);
          } else data.push(...one.data);
        }
      }
      // Ghi lại bản của máy chủ (có updated_at) – trừ khi người dùng vừa sửa tiếp trong lúc gửi
      const byId = new Map(part.map((e, k) => [e.id, { e, local: locals[k] }]));
      const putRows = [], delKeys = [];
      for (const srv of data || []) {
        const x = byId.get(srv.id); if (!x) continue;
        const cur = await DB.get(t, srv.id);
        if (cur && cur._dirty && cur._dirty !== x.e.v) continue;
        putRows.push(srv); delKeys.push(x.e.key);
      }
      await DB.putMany(t, putRows); await DB.delMany('outbox', delKeys);
    }
  }
  async function push() {
    const ob = (await DB.outbox()).filter(e => !e.err);
    for (const t of TABLES) {
      const es = ob.filter(e => e.table === t);
      if (es.length) await pushTable(t, es);
    }
    return ob.length;
  }
  async function pull() {
    const pend = new Set((await DB.outbox()).map(e => e.key));
    let changed = false;
    for (const t of TABLES) {
      const cur = await DB.meta('pull:' + t);
      let from = cur ? new Date(Date.parse(cur) - 120000).toISOString() : '1970-01-01T00:00:00Z';
      let newest = cur || null;
      for (let page = 0; page < 200; page++) {
        const { data, error } = await sb.from(t).select('*').gt('updated_at', from).order('updated_at', { ascending: true }).limit(1000);
        if (error) {
          if (isAuthErr(error)) st.needLogin = true;
          // máy chủ chưa có bảng này (chưa chạy file SQL nâng cấp) → bỏ qua bảng, không chặn các bảng khác
          if (/PGRST205|42P01|does not exist|Could not find the table/i.test((error.code || '') + ' ' + (error.message || ''))) { st.missingTables = Object.assign(st.missingTables || {}, { [t]: true }); break; }
          throw error;
        }
        if (st.missingTables) delete st.missingTables[t];
        const rows = data.filter(r => !pend.has(t + ':' + r.id));
        if (rows.length) { await DB.putMany(t, rows); changed = true; }
        if (data.length) { const last = data[data.length - 1].updated_at; if (!newest || Date.parse(last) >= Date.parse(newest)) newest = last; }
        if (data.length < 1000) break;
        from = data[data.length - 1].updated_at;
      }
      if (newest) await DB.meta('pull:' + t, newest);
    }
    return changed;
  }

  async function run() {
    st.online = navigator.onLine; await refreshCounts();
    if (!sb || !st.online) { emit(); return { ok: false }; }
    if (!(await session())) { st.needLogin = true; emit(); return { ok: false }; }
    st.syncing = true; st.message = ''; emit();
    let changed = false;
    try {
      const sent = await push(); changed = (await pull()) || sent > 0;
      st.lastSync = new Date().toISOString(); st.needLogin = false;
      await DB.meta('lastSync', st.lastSync);
    } catch (e) {
      st.message = isNetErr(e) ? 'Mất kết nối – sẽ thử lại' : (e.message || String(e));
    } finally {
      st.syncing = false; await refreshCounts(); emit();
    }
    if (changed && Sync.onPulled) Sync.onPulled();
    return { ok: !st.message, changed };
  }
  function now() { if (running) return running.then(() => run()); running = run().finally(() => { running = null; }); return running; }
  function kick(ms) { clearTimeout(timer); timer = setTimeout(now, ms == null ? 1500 : ms); refreshCounts().then(emit); }

  async function start() {
    st.lastSync = await DB.meta('lastSync') || null; await refreshCounts(); emit();
    window.addEventListener('online', () => { st.online = true; kick(300); });
    window.addEventListener('offline', () => { st.online = false; emit(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(300); });
    setInterval(() => { if (document.visibilityState === 'visible') now(); }, 60000);
    if (sb) sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'TOKEN_REFRESHED') { st.needLogin = false; kick(200); } });
    kick(200);
  }
  async function retryErrors() {
    const ob = await DB.outbox(); await DB.putMany('outbox', ob.filter(e => e.err).map(e => Object.assign({}, e, { err: null }))); kick(0);
  }
  async function dropErrors() {
    const bad = (await DB.outbox()).filter(e => e.err); await DB.delMany('outbox', bad.map(e => e.key));
    // Lấy lại bản trên máy chủ cho các dòng đã bỏ
    for (const t of TABLES) { const ids = bad.filter(e => e.table === t).map(e => e.id); if (ids.length) await DB.meta('pull:' + t, null); }
    kick(0);
  }

  // ---------- Đăng nhập bằng mã 6 số gửi qua email (hợp với app trên Màn hình chính iPhone) ----------
  async function sendCode(email) {
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw error;
  }
  async function verifyCode(email, token) {
    const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    user = data.user; st.needLogin = false; return data.user;
  }
  /** Đăng nhập bằng đường link trong email (dán vào app) – không cần mở link.
      Link mặc định của Supabase: …/auth/v1/verify?token=<mã băm>&type=magiclink|signup&redirect_to=… */
  async function verifyLink(text) {
    const m = String(text).match(/https?:\/\/\S+/); if (!m) throw new Error('Không thấy đường link.');
    let u; try { u = new URL(m[0].replace(/[)>\]'".,]+$/, '').replace(/&amp;/g, '&')); } catch (e) { throw new Error('Đường link không đúng.'); }
    const hp = new URLSearchParams(u.hash.slice(1));
    if (hp.get('access_token') && hp.get('refresh_token')) {          // link sau khi đã mở (có sẵn phiên)
      const { data, error } = await sb.auth.setSession({ access_token: hp.get('access_token'), refresh_token: hp.get('refresh_token') });
      if (error) throw error; user = data.user; st.needLogin = false; return data.user;
    }
    const token = u.searchParams.get('token') || u.searchParams.get('token_hash');
    if (!token) throw new Error('Đường link không có mã đăng nhập – hãy sao chép đúng nút/đường link "Sign in" trong email.');
    const type = u.searchParams.get('type') || 'magiclink';
    const { data, error } = await sb.auth.verifyOtp({ token_hash: token, type: type === 'signup' ? 'signup' : type === 'email' ? 'email' : 'magiclink' });
    if (error) throw error;
    user = data.user; st.needLogin = false; return data.user;
  }
  async function signInPassword(email, password) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error; user = data.user; st.needLogin = false; return data.user;
  }
  async function setPassword(password) {
    const { error } = await sb.auth.updateUser({ password }); if (error) throw error;
  }
  async function signOut() { if (sb) await sb.auth.signOut({ scope: 'local' }); user = null; }

  return {
    configured, client: () => sb, status: () => Object.assign({}, st), subscribe: f => { subs.add(f); f(Object.assign({}, st)); return () => subs.delete(f); },
    start, now, kick, retryErrors, dropErrors, session, sendCode, verifyCode, verifyLink, signInPassword, setPassword, signOut, user: () => user, onPulled: null
  };
})();
