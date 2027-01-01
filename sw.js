const CACHE = 'emaus-r7';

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

  // Las inscripciones deben consultar siempre su estado vigente.
  if (new URL(event.request.url).pathname.endsWith('/inscripciones.html')) {
    event.respondWith(fetch(event.request, {cache: 'no-store'}).catch(() => new Response('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Inscripciones EMAÚS</title><p>Conéctate a internet para consultar las inscripciones.</p></html>', {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}})));
    return;
  }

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
