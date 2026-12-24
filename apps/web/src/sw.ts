/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

precacheAndRoute(self.__WB_MANIFEST ?? []);
cleanupOutdatedCaches();

// Offline scorecard API fallback: NetworkFirst for GET /api/matches*
registerRoute(
  ({ url, request }) =>
    request.method === 'GET' && url.pathname.startsWith('/api/matches'),
  new NetworkFirst({
    cacheName: 'krikbuzz-matches-cache',
    networkTimeoutSeconds: 4,
  }),
);

// Bonus: Web Push Notification handler for wickets
self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const data = event.data.json() as {
      title?: string;
      body?: string;
      matchId?: string;
      tag?: string;
    };
    event.waitUntil(
      self.registration.showNotification(data.title ?? 'WICKET! Krikbuzz Live', {
        body: data.body ?? 'A wicket just fell — tap to follow live!',
        icon: '/icon-192.png',
        badge: '/favicon-32.png',
        tag: data.tag ?? 'krikbuzz-wicket',
        data: { url: data.matchId ? `/?matchId=${encodeURIComponent(data.matchId)}` : '/' },
      }),
    );
  } catch {
    // Ignore malformed push payload
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url ?? '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
