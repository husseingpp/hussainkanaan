// Network first, saved copy when offline. Also keeps the two files shared with Toolbox.
const CACHE = 'kitchen-v1';
const FILES = ['./', 'style.css', 'app.js', 'data.js', 'text.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', '../toolbox/auth.js', '../toolbox/fresh.js'];
const mine = FILES.map(f => new URL(f, self.registration.scope).href);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('kitchen-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !(mine.includes(url) || url.startsWith(self.registration.scope))) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    // Sign-in returns carry a one-time code: never keep those.
    if (r.ok && !new URL(e.request.url).search) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) || Response.error()));
});
