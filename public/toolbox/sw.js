// Network first, so a new version shows up on the next open. The saved copy is only for being offline.
const CACHE = 'toolbox-v1';
const FILES = ['./', 'style.css', 'app.js', 'auth.js', 'tools.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'tools/monitor/', 'tools/monitor/monitor.js'];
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
