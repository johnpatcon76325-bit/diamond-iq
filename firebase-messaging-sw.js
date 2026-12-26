/* DiamondIQ FCM Lock-Screen Push Service Worker */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: 'DiamondIQ Morning Mindset', body: event.data.text() } };
  }
  const title = payload.notification?.title || 'Morning Mindset — DiamondIQ';
  const body = payload.notification?.body || 'Time to get 1% better today.';
  const url = payload.data?.url || '/';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: 'diamondiq-morning-quote',
      renotify: true,
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    })
  );
});
