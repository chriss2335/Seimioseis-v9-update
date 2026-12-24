const CACHE = 'notes-hyperos-dark-v9';
const CORE = ['./','./index.html','./style.css','./app.js','./manifest.json','./upgrade.css'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => (key.startsWith('mindmaster-') || key.startsWith('notes-hyperos-')) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  // Offline-first: serve from cache when present, update cache in background when online.
  event.respondWith(caches.match(event.request, {ignoreSearch: true}).then(hit => {
    const network = fetch(event.request).then(response => {
      if (response && response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); }
      return response;
    }).catch(() => hit || caches.match('./index.html'));
    return hit || network;
  }));
});
