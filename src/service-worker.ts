import { assets, immutable, prerendered } from '$app/manifest';
import { version } from '$app/env';
import { self } from '$app/service-worker';

const ASSET_CACHE = `gita-assets-${version}`;
const PAGE_CACHE = `gita-pages-${version}`;
const PRECACHE = [...assets, ...immutable, ...prerendered].map((entry) => entry.path);

self.addEventListener('install', (event) => {
  // A single stale or unavailable manifest asset must not reject the entire
  // service-worker install. Cache the resources that are currently reachable.
  event.waitUntil((async () => {
    const cache = await caches.open(ASSET_CACHE);
    await Promise.allSettled(PRECACHE.map((path) => cache.add(path)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('gita-') && key !== ASSET_CACHE && key !== PAGE_CACHE)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          try {
            const cache = await caches.open(PAGE_CACHE);
            await cache.put(request, response.clone());
          } catch {
            // A cache quota/private-mode failure must not fail online navigation.
          }
        }
        return response;
      } catch {
        try {
          const cached = await caches.match(request);
          if (cached) return cached;
          const offline = await caches.match('/offline.html');
          if (offline) return offline;
        } catch {
          // Fall through to a controlled offline response if Cache Storage fails.
        }
        return new Response('You are offline. Reconnect and try again.', {
          status: 503,
          statusText: 'Offline',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    try {
      const cached = await caches.match(request);
      if (cached) return cached;
    } catch {
      // Continue to the network if Cache Storage is unavailable.
    }
    try {
      return await fetch(request);
    } catch {
      return new Response(null, { status: 504, statusText: 'Offline' });
    }
  })());
});
