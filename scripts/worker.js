/* global self, caches, fetch, URL, Response, assets, version */
// The build emits a complete manifest, including lazy routes and both workers.
// Install atomically. An older client can finish using its own version first.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.addAll(assets)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('compound-') && key !== version) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const req = event.request
  const path = new URL(req.url)
  if (req.method !== 'GET' || path.origin !== self.location.origin) return
  const page = req.mode === 'navigate'
  if (!page && !assets.includes(path.pathname)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      if (page) {
        try {
          return await fetch(req)
        } catch {
          return (await cache.match('/')) ?? Response.error()
        }
      }
      return (await cache.match(path.pathname)) ?? fetch(req)
    })(),
  )
})
