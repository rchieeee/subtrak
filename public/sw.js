const CACHE_NAME = 'subtrak-v3';
const APP_SHELL = [
  '/',
  '/app',
  '/privacy',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/favicon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return (
            (await caches.match('/app')) ||
            (await caches.match('/')) ||
            new Response('Offline', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || Response.error());

      return cached || networkFetch;
    })
  );
});

function isSafeHttpUrl(raw) {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Web Push alerts for installed Home Screen iOS PWAs and Desktop PWAs.
 * Includes a direct "Open billing page" button when the subscription has a
 * verified cancellation/billing URL so users can cancel right away.
 */
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'Subtrak reminder', body: event.data ? event.data.text() : '' };
  }

  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Subtrak reminder';
  const body =
    typeof payload.body === 'string' && payload.body
      ? payload.body
      : 'A subscription is about to bill. Tap to review or cancel.';
  const subId = typeof payload.subId === 'string' ? payload.subId : '';
  const cancelUrl = isSafeHttpUrl(payload.cancelUrl) ? payload.cancelUrl.trim() : null;

  const actions = cancelUrl
    ? [
        { action: 'open-billing', title: 'Open billing page' },
        { action: 'view-sub', title: 'Review in Subtrak' },
      ]
    : [{ action: 'view-sub', title: 'Review in Subtrak' }];

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: subId ? `subtrak-alert-${subId}` : 'subtrak-alert',
      data: { subId, cancelUrl },
      actions,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const cancelUrl = isSafeHttpUrl(data.cancelUrl) ? data.cancelUrl.trim() : null;
  const subId = typeof data.subId === 'string' && data.subId ? data.subId : '';

  if (event.action === 'open-billing' && cancelUrl) {
    event.waitUntil(self.clients.openWindow(cancelUrl));
    return;
  }

  const targetPath = subId ? `/app/detail?id=${encodeURIComponent(subId)}` : '/app';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate?.(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
