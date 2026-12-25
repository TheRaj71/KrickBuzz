/// <reference lib="webworker" />
import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const PUSH_STATE_CACHE = 'krikbuzz-push-state-v1';
const PUSH_STATE_KEY = '/__krikbuzz_push_state__';

self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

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

interface PushFilterState {
  enabled?: boolean;
  prefs?: {
    newMatches?: boolean;
    wickets?: boolean;
    boundaries?: boolean;
    milestones?: boolean;
    otherAlerts?: boolean;
    allMatches?: boolean;
  };
  subscribedMatches?: string[];
}

async function writePushState(nextState: PushFilterState): Promise<void> {
  try {
    const cache = await caches.open(PUSH_STATE_CACHE);
    const existingRes = await cache.match(PUSH_STATE_KEY);
    const existing = existingRes ? ((await existingRes.json()) as PushFilterState) : {};
    const merged: PushFilterState = {
      enabled: typeof nextState.enabled === 'boolean' ? nextState.enabled : existing.enabled,
      prefs: nextState.prefs ?? existing.prefs,
      subscribedMatches: nextState.subscribedMatches ?? existing.subscribedMatches,
    };
    await cache.put(
      PUSH_STATE_KEY,
      new Response(JSON.stringify({ ...merged, updatedAt: Date.now() }), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  } catch {
    // Ignore Cache API errors
  }
}

async function readPushState(): Promise<PushFilterState | null> {
  try {
    const cache = await caches.open(PUSH_STATE_CACHE);
    const res = await cache.match(PUSH_STATE_KEY);
    if (!res) return null;
    return (await res.json()) as PushFilterState;
  } catch {
    return null;
  }
}

self.addEventListener('message', (event) => {
  const payload = event.data as ({ type?: string } & PushFilterState) | undefined;
  if (payload?.type === 'PUSH_PAUSE_STATE') {
    event.waitUntil(
      writePushState({
        enabled: payload.enabled,
        prefs: payload.prefs,
        subscribedMatches: payload.subscribedMatches,
      }),
    );
  }
});

// Web Push Notification handler — enforces pause, per-match subscription, and event category filters
self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const data = event.data.json() as {
      title?: string;
      body?: string;
      matchId?: string;
      kind?: 'wickets' | 'boundaries' | 'newMatches' | 'milestones' | 'otherAlerts';
      tag?: string;
    };
    event.waitUntil(
      (async () => {
        const state = await readPushState();
        // 1. Master pause check
        if (state?.enabled === false) {
          return;
        }
        // 2. Per-match subscription filter (fail-safe default: ['demo'] only)
        if (data.matchId) {
          const allMatchesOn = state?.prefs?.allMatches === true;
          if (!allMatchesOn) {
            const allowedMatches = Array.isArray(state?.subscribedMatches)
              ? state.subscribedMatches
              : ['demo'];
            if (!allowedMatches.includes(data.matchId)) {
              return;
            }
          }
        }
        // 3. Event category check (wickets, boundaries, newMatches, etc.)
        const kind = data.kind ?? 'wickets';
        if (state?.prefs && state.prefs[kind] === false) {
          return;
        }
        await self.registration.showNotification(data.title ?? 'WICKET! Krikbuzz Live', {
          body: data.body ?? 'A wicket just fell — tap to follow live!',
          icon: '/icon-192.png',
          badge: '/favicon-32.png',
          tag: data.tag ?? 'krikbuzz-wicket',
          data: { url: data.matchId ? `/?matchId=${encodeURIComponent(data.matchId)}` : '/' },
        });
      })(),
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
