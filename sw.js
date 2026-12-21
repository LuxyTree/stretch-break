// Offline support and notification clicks.
// Bump VERSION whenever you change a file so browsers pick up the update.
const VERSION = 'stretchbreak-v2';
const FILES = ['./', 'index.html', 'styles.css?v=2', 'figure.js?v=1', 'stretches.js?v=2', 'walk.js?v=2', 'app.js?v=2', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/mark.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first (so updates show up), falling back to the cache when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('index.html')))
  );
});

// Clicking a reminder (or its Start / Snooze buttons) brings the app forward and tells it what to do.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const kind = (e.notification.data && e.notification.data.kind) || 'stretch';
  const action = e.action || 'open';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = all[0];
    if (client) {
      if (action !== 'snooze') { try { await client.focus(); } catch { /* ignore */ } }
      client.postMessage({ type: 'notification', kind, action });
    } else if (action !== 'snooze') {
      await self.clients.openWindow('./');
    }
  })());
});
