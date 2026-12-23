// Service Worker – تشغيل النظام دون اتصال وتسريع التحميل
// عند نشر تحديث غيّر رقم الإصدار أدناه
const VERSION = 'zawraa-lab-v2.0.0';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/fonts.css',
  'assets/fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', 'assets/fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2',
  'assets/fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2', 'assets/fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2',
  'assets/fonts/ibm-plex-sans-arabic-latin-400-normal.woff2', 'assets/fonts/ibm-plex-sans-arabic-latin-500-normal.woff2',
  'assets/fonts/ibm-plex-sans-arabic-latin-600-normal.woff2', 'assets/fonts/ibm-plex-sans-arabic-latin-700-normal.woff2',
  'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  'js/app.js', 'js/config.js', 'js/core.js', 'js/ui.js', 'js/catalog.js', 'js/stats.js', 'js/print.js', 'js/charts.js', 'js/text.js',
  'js/store/local.js', 'js/store/firebase.js', 'js/store/server.js', 'js/store/desktop.js', 'js/pages/connect.js', 'js/vendor/qrcode.js',
  'js/pages/common.js', 'js/pages/register-base.js', 'js/pages/login.js', 'js/pages/dashboard.js', 'js/pages/visits.js',
  'js/pages/visit.js', 'js/pages/malaria.js', 'js/pages/prenatal.js', 'js/pages/newborn.js', 'js/pages/registers.js',
  'js/pages/report-daily.js', 'js/pages/report-monthly.js', 'js/pages/users.js', 'js/pages/audit.js',
  'js/pages/settings.js', 'js/pages/profile.js', 'js/pages/history.js', 'js/pages/search.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // لا نتدخل في طلبات Firebase/Firestore الحية
  if (/firestore\.googleapis|identitytoolkit|securetoken|googleapis\.com\/(identity|v1)/.test(url.href)) return;
  const sameOrigin = url.origin === location.origin;
  // طلبات خادم المختبر لا تُخزَّن أبداً
  if (url.pathname.includes('/api/')) return;
  const cacheable = sameOrigin || /gstatic\.com\/firebasejs|fonts\.(googleapis|gstatic)\.com/.test(url.href);
  if (!cacheable) return;
  if (sameOrigin) {
    // الشبكة أولاً (لضمان وصول التحديثات) ثم النسخة المخزنة عند انقطاع الاتصال
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  } else {
    // مكتبات ثابتة الإصدار والخطوط: من الذاكرة أولاً
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
