// Network first, so a new version shows up on the next open. The saved copy is only for being offline.
const CACHE = 'toolbox-v5';
const FILES = ['./', 'style.css', 'app.js', 'auth.js', 'push.js', 'fresh.js', 'tools.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'tools/monitor/', 'tools/monitor/monitor.js', 'tools/monitor/alerts.js',
  'tools/expenses/', 'tools/expenses/expenses.js', 'tools/expenses/data.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('toolbox-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok && !new URL(e.request.url).search) { // sign-in returns carry a one-time code: never keep those
      const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});

// ---------- alerts ----------
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data.json(); } catch { /* show the default text */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Toolbox', { body: m.body || 'Open Toolbox to see what changed.',
    tag: m.tag || 'toolbox', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('tools/monitor/', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async list => {
    const open = list.find(c => c.url === url);
    return open ? open.focus() : self.clients.openWindow(url);
  }));
});
