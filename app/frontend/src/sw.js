/*
 * Relais service worker (hand-written, registered in production builds only: src/app/core/pwa.ts).
 * Its only jobs: make the app installable and let the app shell open without network.
 *   - /api/* and every cross-origin request (map tiles…) are NEVER cached: the browser handles them.
 *   - Page loads (deep links like /aujourdhui) are network-first, so a redeploy shows at once;
 *     offline, the last index.html is served and Angular routes client-side.
 *   - Static files (hashed JS/CSS/fonts, icons, manifest) are cached as they are used.
 * Bump VERSION to drop old caches.
 */
const VERSION = 'relais-shell-v1';
const SHELL = ['/', '/manifest.webmanifest', '/assets/favicon.svg', '/assets/icons/icon-192.png'];
const HASHED = /-[A-Z0-9]{8}\.[a-z0-9]+$/;
const STATIC = /\.(?:js|css|woff2?|ttf|png|svg|ico|webp|jpg|webmanifest)$/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined) // never block installation on a cache miss
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/api' || url.pathname.startsWith('/swagger')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstShell(request));
    return;
  }
  if (STATIC.test(url.pathname)) {
    event.respondWith(HASHED.test(url.pathname) ? cacheFirst(request) : staleWhileRevalidate(request));
  }
});

/** Page loads: the network (SPA fallback = index.html), else the cached shell. */
async function networkFirstShell(request) {
  const cache = await caches.open(VERSION);
  try {
    const response = await fetch(request);
    if (response.ok && (response.headers.get('content-type') || '').includes('text/html')) {
      cache.put('/', response.clone());
    }
    return response;
  } catch (err) {
    const cached = await cache.match('/');
    if (cached) return cached;
    throw err;
  }
}

/** Content-hashed files never change. */
async function cacheFirst(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || network;
}
