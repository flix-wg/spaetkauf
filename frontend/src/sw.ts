/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL, getCacheKeyForURL } from 'workbox-precaching'
import { ExpirationPlugin } from 'workbox-expiration'
import { registerRoute } from 'workbox-routing'
import { StaleWhileRevalidate } from 'workbox-strategies'
import { jsonCachePlugin } from './jsonCache.ts'
import { ADDON_ZIP } from './addon'

declare const self: ServiceWorkerGlobalScope

cleanupOutdatedCaches()
// The start page reads its query itself, so `/?fn=…` is the same file and opens offline too.
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/./] })
const appShell = createHandlerBoundToURL('/app.html')
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.mode === 'navigate' && url.origin === self.location.origin
      && url.pathname !== '/' && url.pathname !== '/en/' && !getCacheKeyForURL(url.origin + url.pathname)
      && !/^\/(?:data|duckdb)\//.test(url.pathname) && url.pathname !== '/licenses.txt' && url.pathname !== ADDON_ZIP) {
    event.respondWith(appShell({ event, request: event.request, url }))
  }
})

// Revalidate odds after rebuilds. History Parquet stays in the browser's HTTP cache (ETag revalidation);
// jsonCachePlugin keeps it out of this cache, so only meta.json goes through it.
const sameOrigin = (url: URL) => url.origin === self.location.origin
registerRoute(({ url }) => sameOrigin(url) && url.pathname.startsWith('/data/odds/'),
  new StaleWhileRevalidate({ cacheName: 'kurt-odds', plugins: [jsonCachePlugin, new ExpirationPlugin({ maxAgeSeconds: 7 * 24 * 3600, maxEntries: 500 })] }))
registerRoute(({ url, request }) => sameOrigin(url) && url.pathname.startsWith('/data/history/') && !request.headers.has('range'),
  new StaleWhileRevalidate({ cacheName: 'kurt-history', plugins: [jsonCachePlugin] }))

self.skipWaiting()
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

// Trip alerts are local notifications shown by watchTrip; a click opens the trip.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url: string = event.notification.data?.url ?? '/trips'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) {
          c.navigate(url).catch(() => undefined)
          return c.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
