/* Layerfall offline copy. tools/release.py stamps the version here and on every file in index.html,
   so one release is always played as a whole: never half old files, half new. */
const V = '1.0.0';
const CACHE = 'layerfall-' + V;
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  ...['css/game.css', 'js/data.js', 'js/art.js', 'js/engine.js', 'js/save.js', 'js/render.js',
    'js/audio.js', 'js/ui.js', 'js/research.js', 'js/main.js'].map((f) => f + '?v=' + V),
  'fonts/DINish-Regular.woff2', 'fonts/DINish-SemiBold.woff2', 'fonts/DINish-Bold.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // One missing file shouldn't stop the rest from being saved for offline play.
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Other games share this web address, so only ever clear Layerfall's own old copies.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('layerfall-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const stamped = url.searchParams.has('v');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(req, { ignoreSearch: !stamped });
    // Stamped files, fonts and icons never change within a release: no network needed.
    if (saved && (stamped || /\/(fonts|icons)\//.test(url.pathname))) return saved;
    const fresh = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' });
    e.waitUntil(fresh.then((res) => { if (res.ok && !res.redirected) return cache.put(req, res.clone()); }).catch(() => {}));
    if (!saved) return fresh.catch(async () => (req.mode === 'navigate' && (await cache.match('index.html'))) || Response.error());
    // The page itself: the newest when online, the saved one when offline or on a slow connection.
    const slow = new Promise((r) => setTimeout(() => r(saved), 2500));
    return Promise.race([fresh.then((res) => (res.ok ? res : saved), () => saved), slow]);
  })());
});
