/* Layerfall offline copy. tools/release.py stamps the version here and on every file in index.html,
   so one release is always played as a whole: never half old files, half new. */
const V = '1.4.0';
const CACHE = 'layerfall-' + V;
const GAME = [
  './', 'index.html', 'manifest.webmanifest',
  ...['css/game.css', 'css/panels.css', 'js/data.js', 'js/art.js', 'js/pics.js', 'js/engine.js', 'js/save.js',
    'js/gl.js', 'js/models.js', 'js/works.js', 'js/rig.js', 'js/render.js', 'js/render2d.js', 'js/hero.js', 'js/audio.js', 'js/ui.js',
    'js/roots.js', 'js/research.js', 'js/main.js'].map((f) => f + '?v=' + V),
];
const EXTRAS = [
  'fonts/DINish-Regular.woff2', 'fonts/DINish-SemiBold.woff2', 'fonts/DINish-Bold.woff2',
  ...['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'].map((f) => f + '?v=' + V),
];

self.addEventListener('install', (e) => {
  // The game's own files are all or nothing. If one can't be downloaded, this version isn't installed and the
  // last complete one keeps working offline. Fonts and icons are only nice to have.
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    const get = (f) => new Request(f, { cache: 'reload' });
    await c.addAll(GAME.map(get));
    await Promise.all(EXTRAS.map((f) => c.add(get(f)).catch(() => {})));
    await self.skipWaiting();
  }));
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
  const stamped = url.searchParams.has('v'), extra = /\/(fonts|icons)\//.test(url.pathname);
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(req, { ignoreSearch: !stamped });
    // Stamped files, fonts and icons never change within a release: no network needed.
    if (saved && (stamped || extra)) return saved;
    const fresh = fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' });
    if (!saved) {
      try {
        const res = await fresh;
        if (extra && res.ok) e.waitUntil(cache.put(req, res.clone())); // one that didn't make it during install
        return res;
      } catch (err) {
        return (req.mode === 'navigate' && (await cache.match('index.html'))) || Response.error();
      }
    }
    // The page itself: the newest when online, the saved one when offline or on a slow connection. It isn't saved
    // here: a new page next to old scripts would be a broken game. The new version brings its own copy.
    const slow = new Promise((r) => setTimeout(() => r(saved), 2500));
    return Promise.race([fresh.then((res) => (res.ok ? res : saved), () => saved), slow]);
  })());
});
