/* =====================================================================
   SERVICE WORKER – lưu sẵn giao diện để app mở được khi mất mạng.
   MỖI LẦN SỬA CODE: tăng VERSION bên dưới (ví dụ v2 → v3) rồi tải lên
   lại – điện thoại sẽ báo "Có bản mới của app".
   Dữ liệu (Supabase) KHÔNG đi qua đây: app tự lưu trong IndexedDB.
   ===================================================================== */
const VERSION = 'sotay-v2';
const SHELL = [
  './', 'index.html', 'styles.css', 'config.js', 'manifest.webmanifest',
  'vendor/supabase.js', 'js/db.js', 'js/sync.js', 'js/app.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // Supabase và trang khác: đi thẳng mạng
  if (/\/(rest|auth|storage|functions|realtime)\/v1\//.test(url.pathname)) return;   // dữ liệu: không bao giờ lấy từ bộ nhớ đệm
  if (url.pathname.endsWith('/config.js')) {
    // Cấu hình: luôn lấy bản mới nhất khi có mạng (để sửa config.js có hiệu lực ngay)
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return res; }).catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  if (req.mode === 'navigate') {
    // Mở app: ưu tiên bản đã lưu (mở tức thì, kể cả khi mất mạng)
    e.respondWith(caches.match('index.html').then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  })));
});
