const CACHE_NAME = 'corte-ideal-v4';
const DATA_CACHE_NAME = 'corte-ideal-data-v1';
const STATIC_PREFIX = '/assets/';
const PUBLIC_API_ORIGIN = '__CORTE_IDEAL_SUPABASE_ORIGIN__';
const PUBLIC_STYLES_PATH = '/rest/v1/estilos_base';
const CACHED_STYLES_KEY = '/__corte-ideal__/estilos-base-cache.json';
const CACHED_STYLES_VERSION = 1;

function isStylesList(value) {
  return Array.isArray(value) && value.length > 0 && value.every((style) =>
    style && typeof style.id_estilo === 'string' &&
    typeof style.nombre === 'string' &&
    typeof style.descripcion === 'string');
}

function responseWithCachedStyles(styles, fetchedAt) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Corte-Ideal-Cache': 'true',
  });
  if (fetchedAt) headers.set('X-Corte-Ideal-Cache-Updated-At', fetchedAt);
  return new Response(JSON.stringify(styles), { headers });
}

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
      .filter((name) =>
        name.startsWith('corte-ideal-') &&
        name !== CACHE_NAME &&
        name !== DATA_CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (
    url.pathname === '/modulo-pago.js' ||
    url.pathname.startsWith('/modulo-pago/')
  ) {
    return;
  }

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
      } catch {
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

  if (url.origin !== PUBLIC_API_ORIGIN || url.pathname !== PUBLIC_STYLES_PATH) return;

  const apiKey = request.headers.get('apikey');
  const authorization = request.headers.get('authorization');
  if (
    !apiKey ||
    (authorization && authorization !== `Bearer ${apiKey}`) ||
    url.searchParams.get('select') !== '*' ||
    url.searchParams.get('order') !== 'nombre.asc'
  ) {
    return;
  }

  event.respondWith((async () => {
    const dataCache = await caches.open(DATA_CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
        const data = await response.clone().json();
        if (isStylesList(data)) {
          const fetchedAt = new Date().toISOString();
          await dataCache.put(
            new URL(CACHED_STYLES_KEY, self.location.origin),
            new Response(JSON.stringify({
              version: CACHED_STYLES_VERSION,
              fetchedAt,
              data,
            }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } }),
          );
        }
      }
      return response;
    } catch {
      const cached = await dataCache.match(
        new URL(CACHED_STYLES_KEY, self.location.origin),
      );
      if (!cached) {
        return new Response(JSON.stringify({ error: 'Sin conexión y sin copia almacenada.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      const stored = await cached.clone().json();
      const data = Array.isArray(stored) ? stored : stored?.data;
      if (!isStylesList(data)) {
        return new Response(JSON.stringify({ error: 'La copia de estilos almacenada no es válida.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      const fetchedAt = typeof stored.fetchedAt === 'string'
        ? stored.fetchedAt
        : cached.headers.get('X-Corte-Ideal-Cache-Updated-At');
      if (Array.isArray(stored)) {
        await dataCache.put(
          new URL(CACHED_STYLES_KEY, self.location.origin),
          new Response(JSON.stringify({
            version: CACHED_STYLES_VERSION,
            fetchedAt,
            data,
          }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } }),
        );
      }
      return responseWithCachedStyles(data, fetchedAt);
    }
  })());
});
