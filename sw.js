/* Procurement Reference Suite: offline cache.
   Paths are relative to this file so the same worker works at the
   site root and on GitHub Pages under /procurement/.
   Bump VERSION when the shell should drop older caches. */
const VERSION = '2026-12-13-1';
const CACHE = 'procurement-' + VERSION;
const NETWORK_WAIT_MS = 3000;

const PRECACHE = [
  './',
  './index.html',
  './gate.js',
  './manifest.json',
  './favicon.svg',
  './favicon.ico',
  './icons/favicon-32.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

function abs(path) {
  return new URL(path, self.location);
}

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(PRECACHE.map(async (path) => {
    try {
      const res = await fetch(abs(path), { cache: 'reload' });
      if (res && res.ok && !res.redirected && res.type !== 'opaque') {
        await cache.put(abs(path), res);
      }
    } catch (e) {
      /* a missing optional icon should not block the shell */
    }
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('procurement-') && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isFontHost(hostname) {
  return hostname === 'fonts.googleapis.com' || hostname === 'fonts.gstatic.com';
}

async function fromCache(req) {
  const cached = await caches.match(req, { ignoreSearch: true });
  if (cached) return cached;
  if (req.mode === 'navigate') {
    const shell = await caches.match(abs('./index.html'));
    if (shell) return shell;
  }
  return undefined;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  const sameOrigin = url.origin === self.location.origin;
  // Firebase sign-in pages must always come from the network.
  if (sameOrigin && url.pathname.startsWith('/__/')) return;
  if (!sameOrigin && !isFontHost(url.hostname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Ask the network, and keep the cache up to date when it answers.
    const network = fetch(req).then(async (fresh) => {
      if (fresh && fresh.ok && !fresh.redirected && fresh.type !== 'opaque') {
        await cache.put(req, fresh.clone());
      }
      return fresh;
    });
    event.waitUntil(network.catch(() => {}));
    const cached = await fromCache(req);
    if (!cached) {
      try { return await network; }
      catch (err) { return new Response('', { status: 504, statusText: 'Offline' }); }
    }
    // With a cached copy, wait at most NETWORK_WAIT_MS for the network,
    // so a weak signal does not leave the page blank.
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NETWORK_WAIT_MS));
    try {
      const winner = await Promise.race([network, timeout]);
      return winner || cached;
    } catch (err) {
      return cached;
    }
  })());
});
