/* =====================================================================
   KHO DỮ LIỆU TRÊN MÁY (IndexedDB)
   - Mỗi bảng Supabase có một "store" cùng tên, khóa = id.
   - "outbox": hàng đợi thay đổi chưa gửi lên máy chủ (khóa = bảng:id).
   - "meta": vài giá trị lẻ (mốc kéo dữ liệu, người dùng…).
   Mọi thao tác ghi của app đi qua DB.save() → ghi vào máy NGAY,
   đồng thời xếp vào outbox để Sync gửi lên khi có mạng.
   ===================================================================== */
// Thứ tự gửi lên máy chủ: bảng cha trước bảng con
const TABLES = ['accounts', 'categories', 'budgets', 'funds', 'fund_events', 'savings', 'saving_moves', 'assets', 'balances', 'loans',
  'price_codes', 'prices', 'holdings', 'insurance', 'phases', 'goals', 'monthly_plans', 'settings',
  'habits', 'habit_logs', 'daily_metrics', 'books', 'reading_logs', 'items', 'item_occurrences', 'transactions', 'push_subs'];

const DB = (() => {
  const NAME = 'sotay', VER = 3;
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const rq = indexedDB.open(NAME, VER);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        TABLES.forEach(t => { if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: 'id' }); });
        if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
    return dbp;
  }
  const done = tx => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  async function all(store) { const db = await open(); return req(db.transaction(store).objectStore(store).getAll()); }
  async function get(store, id) { const db = await open(); return req(db.transaction(store).objectStore(store).get(id)); }
  async function putMany(store, rows) {
    if (!rows.length) return; const db = await open(); const tx = db.transaction(store, 'readwrite'); const os = tx.objectStore(store);
    rows.forEach(r => os.put(r)); return done(tx);
  }
  async function delMany(store, keys) {
    if (!keys.length) return; const db = await open(); const tx = db.transaction(store, 'readwrite'); const os = tx.objectStore(store);
    keys.forEach(k => os.delete(k)); return done(tx);
  }
  async function meta(k, v) {
    const db = await open();
    if (v === undefined) { const r = await req(db.transaction('meta').objectStore('meta').get(k)); return r ? r.v : undefined; }
    const tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put({ k, v }); return done(tx);
  }
  /** Ghi một bản ghi: vào bảng trên máy + hàng đợi outbox, trong CÙNG một giao dịch IndexedDB (không thể lệch nhau). */
  async function save(table, row) {
    const db = await open(); const tx = db.transaction([table, 'outbox'], 'readwrite');
    const r = Object.assign({}, row, { _dirty: Date.now() });
    tx.objectStore(table).put(r);
    tx.objectStore('outbox').put({ key: table + ':' + row.id, table, id: row.id, v: r._dirty, err: null });
    await done(tx);
    DB.onChange && DB.onChange(table);
    return r;
  }
  async function outbox() { return all('outbox'); }
  async function clearAll() {
    const db = await open(); const st = [...TABLES, 'outbox', 'meta']; const tx = db.transaction(st, 'readwrite');
    st.forEach(s => tx.objectStore(s).clear()); return done(tx);
  }
  return { open, all, get, putMany, delMany, meta, save, outbox, clearAll, onChange: null };
})();

/** UUID v4 (thiết bị tự tạo mã – thêm offline không trùng) */
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
