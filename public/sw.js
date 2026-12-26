/* CHROMA service worker — offline shell with network-first navigations. */
const VERSION = 'chroma-shell-v2';
const PRECACHE_PATHS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './samples/dune.svg',
  './samples/botanical.svg',
  './samples/neon.svg',
];

function scopeUrl(path) {
  return new URL(path, self.registration.scope).href;
}

async function fetchAndCache(cache, url) {
  try {
    const response = await fetch(url, { cache: 'reload' });
    if (response && response.ok) await cache.put(url, response.clone());
    return response;
  } catch {
    return null;
  }
}

async function precache() {
  const cache = await caches.open(VERSION);
  const indexUrl = scopeUrl('./index.html');
  const urls = new Set(PRECACHE_PATHS.map(scopeUrl));

  const indexResponse = await fetchAndCache(cache, indexUrl);
  if (indexResponse && indexResponse.ok) {
    try {
      const html = await indexResponse.clone().text();
      const attributePattern = /(?:src|href)="([^"]+)"/g;
      let match;
      while ((match = attributePattern.exec(html))) {
        try {
          const resolved = new URL(match[1], indexUrl);
          if (resolved.origin === self.location.origin) urls.add(resolved.href);
        } catch {
          // Ignore malformed URLs in the HTML shell.
        }
      }
    } catch {
      // Parsing failures only reduce the offline precache; installation continues.
    }
  }

  await Promise.all(
    [...urls].map(async (url) => {
      if (await cache.match(url, { ignoreVary: true })) return;
      await fetchAndCache(cache, url);
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        await precache();
      } catch {
        // Never block installation because of a single failed asset.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

async function handleNavigation(request) {
  const cache = await caches.open(VERSION);
  const indexUrl = scopeUrl('./index.html');
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      await cache.put(indexUrl, response.clone());
      return response;
    }
    // Some offline emulations resolve with a synthetic non-OK response rather
    // than rejecting; treat it like a network failure and use the cached shell.
  } catch {
    // Network unavailable — handled by the cache fallback below.
  }

  const cached =
    (await cache.match(indexUrl, { ignoreVary: true })) ||
    (await cache.match(scopeUrl('./'), { ignoreVary: true }));
  if (cached) return cached;
  return new Response('<h1>CHROMA</h1><p>오프라인 상태예요. 연결 후 다시 시도해 주세요.</p>', {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

async function handleAsset(request) {
  const cache = await caches.open(VERSION);
  // Vary: Origin would otherwise miss module-script requests whose Origin
  // header differs from the install-time fetch.
  const cached = await cache.match(request, { ignoreVary: true });
  const network = fetch(request)
    .then(async (response) => {
      if (response && response.ok && response.type === 'basic') {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    // Refresh in the background for the next visit.
    return cached;
  }
  const fresh = await network;
  if (fresh) return fresh;
  return new Response('', { status: 503, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  // Never intercept the worker script or extension-like requests.
  if (url.pathname.endsWith('/sw.js')) return;

  event.respondWith(handleAsset(request));
});
