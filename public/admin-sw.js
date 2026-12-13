/* 1% Albania — service worker i panelit (vetëm /admin).
   Të dhënat e panelit (porositë, klientët, email-et) NUK ruhen kurrë në cache: merren gjithmonë nga serveri.
   Ruhen vetëm skedarët statikë (kodi i ndërtuar, ikonat) dhe faqja "pa internet". */
const VERSION = 'gg-admin-v1';
const STATIC = ['/admin-offline.html', '/admin-icon-192.png', '/admin-icon-512.png', '/favicon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(STATIC)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('gg-admin-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // kodi i ndërtuar ka emra unikë → mund të ruhet përgjithmonë (hapje më e shpejtë)
  if (url.pathname.startsWith('/_next/static/') || STATIC.includes(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  // faqet e panelit: gjithmonë nga rrjeti; pa internet → faqja e njoftimit
  if (req.mode === 'navigate' && url.pathname.startsWith('/admin')) {
    e.respondWith(fetch(req).catch(() => caches.match('/admin-offline.html')));
  }
});
