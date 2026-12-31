const CACHE_NAME = 'part-timers-app-v3';
const SCOPE = new URL(self.registration.scope).pathname.replace(/\/$/, '');
const APP_SHELL = [
  `${SCOPE}/`,
  `${SCOPE}/index.html`,
  `${SCOPE}/manifest.webmanifest`,
  `${SCOPE}/favicon.svg`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && url.origin === self.location.origin) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() =>
        caches
          .match(request)
          .then(
            (cached) =>
              cached ||
              caches.match(`${SCOPE}/index.html`) ||
              caches.match(`${SCOPE}/`)
          )
      )
  );
});

self.addEventListener('push', (event) => {
  let payload = { title: 'Part-Timers', body: 'You have a new update.' };
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload.body = event.data.text();
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || 'Part-Timers', {
      body: payload.body || '',
      icon: `${SCOPE}/icons/icon-192.png`,
      badge: `${SCOPE}/icons/icon-192.png`,
      data: payload.url || `${SCOPE}/customer`,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data || `${SCOPE}/customer`;
  event.waitUntil(self.clients.openWindow(target));
});
