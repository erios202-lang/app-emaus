const CACHE = 'emaus-r6';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(['./', './index.html']);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (
    event.request.method !== 'GET' ||
    new URL(event.request.url).origin !== self.location.origin
  ) return;

  event.respondWith((async () => {
    const c = await caches.open(CACHE);

    try {
      const r = await fetch(event.request, {
        cache: 'no-cache'
      });

      if (r.ok) await c.put(event.request, r.clone());

      return r;
    } catch (e) {
      return await c.match(event.request) ||
        (event.request.mode === 'navigate'
          ? await c.match('./index.html')
          : undefined) ||
        Response.error();
    }
  })());
});
