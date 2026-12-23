// Offline support for the web version: answer from cache at once, like a new
// tab should, then refresh the cache for next time.
const CACHE = 'newtab-quote-v2';
const FILES = [
  './', 'css/style.css', 'js/boot.js', 'js/app.js', 'js/store.js', 'js/quotes.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon192.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // The origin is shared with other GitHub Pages sites: only touch our caches.
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('newtab-quote-') && key !== CACHE).map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const fresh = fetch(request, { cache: 'no-cache' }).then(async (response) => {
    if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
    return response;
  });
  event.waitUntil(fresh.catch(() => {}));
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(request, { ignoreSearch: true }))
    .then((cached) => cached ?? fresh));
});
