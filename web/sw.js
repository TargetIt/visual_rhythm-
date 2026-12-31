// scripts/build-web.mjs fills these values when it assembles dist/.
const revision = '__REVISION__';
const files = /*__FILES__*/[];
const scope = self.registration.scope;
const prefix = 'visual-rhythm:' + scope + ':';
const cacheName = prefix + revision;
const assets = new Set(files.map(file => new URL(file, scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Install the whole set before replacing a working offline version.
    await cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(stale.map(key => caches.delete(key)));
    await self.clients.claim(); // No forced reload during a round.
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  url.search = '';
  const key = url.href === scope ? new URL('index.html', scope).href : url.href;
  if (!assets.has(key)) return;

  // Revalidate on every online visit. A dropped connection or a transient
  // Pages error can fall back to the last fully installed release.
  event.respondWith((async () => {
    let response;
    try {
      response = await fetch(request, { cache: 'no-cache' });
      if (response.ok) return response;
    } catch {
      // Offline.
    }
    const cached = await caches.match(key, { cacheName });
    return cached || response || Response.error();
  })());
});
