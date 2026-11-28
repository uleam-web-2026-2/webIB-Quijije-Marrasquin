const CACHE_NAME = 'corte-ideal-v1';
const DATA_CACHE_NAME = 'corte-ideal-data-v1';
const STATIC_PREFIX = '/assets/';
const PUBLIC_STYLES_PATH = '/rest/v1/estilos_base';
const CACHED_STYLES_KEY = '/__corte-ideal__/estilos-base-cache.json';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([
      '/',
      '/index.html',
      '/manifest.webmanifest',
      '/icono-192.png',
      '/icono-512.png',
    ]);

    const htmlResponse = await cache.match('/index.html');
    if (htmlResponse) {
      const html = await htmlResponse.clone().text();
      const resources = new Set();
      for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
        const resource = match[1];
        if (resource.startsWith(STATIC_PREFIX)) resources.add(resource);
      }
      if (resources.size) await cache.addAll([...resources]);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith('corte-ideal-') && name !== CACHE_NAME && name !== DATA_CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin && url.pathname !== PUBLIC_STYLES_PATH) return;

  if (url.origin === self.location.origin && url.pathname.startsWith(STATIC_PREFIX)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request, { ignoreVary: true });
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok && response.type !== 'opaque') {
        await cache.put(request, response.clone());
      }
      return response;
    })());
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put('/index.html', response.clone());
        return response;
      } catch (error) {
        const cached = await cache.match('/index.html');
        if (cached) return cached;
        return new Response('Corte Ideal no está disponible sin conexión todavía.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })());
    return;
  }

  if (url.pathname === PUBLIC_STYLES_PATH) {
    event.respondWith((async () => {
      const dataCache = await caches.open(DATA_CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
          const clone = response.clone();
          await dataCache.put(CACHED_STYLES_KEY, new Response(JSON.stringify({
            fetchedAt: new Date().toISOString(),
            data: await clone.json(),
          }), { headers: { 'Content-Type': 'application/json' } }));
        }
        return response;
      } catch (error) {
        const cached = await dataCache.match(CACHED_STYLES_KEY);
        if (cached) return cached;
        return new Response(JSON.stringify({ error: 'Sin conexión y sin copia almacenada.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    })());
  }
});
