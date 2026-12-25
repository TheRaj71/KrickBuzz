import { api } from './api';

const PREF_KEY = 'krikbuzz:wicket_alerts_enabled';
const GRANULAR_PREFS_KEY = 'krikbuzz:notification_prefs_v2';
const PROMPT_DISMISSED_KEY = 'krikbuzz:notification_prompt_dismissed';
const SUBSCRIBED_MATCHES_KEY = 'krikbuzz:subscribed_matches_v2';
const PUSH_STATE_CACHE = 'krikbuzz-push-state-v1';
const PUSH_STATE_KEY = '/__krikbuzz_push_state__';

const seenNotificationTags = new Set<string>();

export interface NotificationPreferences {
  newMatches: boolean;
  wickets: boolean;
  boundaries: boolean;
  milestones: boolean;
  otherAlerts: boolean;
  eventPopups: boolean;
  allMatches?: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  newMatches: true,
  wickets: true,
  boundaries: false,
  milestones: true,
  otherAlerts: false,
  eventPopups: true,
  allMatches: false,
};

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise
      .then((value) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(value);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

export function isBrowserPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserPushSupported()) return 'unsupported';
  return Notification.permission;
}

export function loadWicketAlertsPreference(): boolean {
  try {
    return (
      isBrowserPushSupported() &&
      Notification.permission === 'granted' &&
      localStorage.getItem(PREF_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

export function saveWicketAlertsPreference(enabled: boolean): void {
  try {
    localStorage.setItem(PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export async function syncPushPauseStateToSW(
  enabled: boolean,
  prefsOverride?: NotificationPreferences,
  subscribedOverride?: string[],
): Promise<void> {
  const payload = {
    enabled,
    prefs: prefsOverride ?? loadNotificationPrefs(),
    subscribedMatches: subscribedOverride ?? loadSubscribedMatches('demo'),
    updatedAt: Date.now(),
  };

  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cache = await caches.open(PUSH_STATE_CACHE);
      await cache.put(
        PUSH_STATE_KEY,
        new Response(JSON.stringify(payload), {
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }
  } catch {
    // ignore Cache API errors
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const msg = { type: 'PUSH_PAUSE_STATE', ...payload };
      navigator.serviceWorker.controller?.postMessage(msg);
      void navigator.serviceWorker.ready
        .then((reg) => {
          reg.active?.postMessage(msg);
          reg.waiting?.postMessage(msg);
        })
        .catch(() => {});
    }
  } catch {
    // ignore postMessage errors
  }
}

export function loadNotificationPrefs(): NotificationPreferences {
  try {
    const raw = localStorage.getItem(GRANULAR_PREFS_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      newMatches: typeof parsed.newMatches === 'boolean' ? parsed.newMatches : DEFAULT_NOTIFICATION_PREFS.newMatches,
      wickets: typeof parsed.wickets === 'boolean' ? parsed.wickets : DEFAULT_NOTIFICATION_PREFS.wickets,
      boundaries: typeof parsed.boundaries === 'boolean' ? parsed.boundaries : DEFAULT_NOTIFICATION_PREFS.boundaries,
      milestones: typeof parsed.milestones === 'boolean' ? parsed.milestones : DEFAULT_NOTIFICATION_PREFS.milestones,
      otherAlerts: typeof parsed.otherAlerts === 'boolean' ? parsed.otherAlerts : DEFAULT_NOTIFICATION_PREFS.otherAlerts,
      eventPopups: typeof parsed.eventPopups === 'boolean' ? parsed.eventPopups : DEFAULT_NOTIFICATION_PREFS.eventPopups,
      allMatches: typeof parsed.allMatches === 'boolean' ? parsed.allMatches : DEFAULT_NOTIFICATION_PREFS.allMatches,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPreferences): void {
  try {
    localStorage.setItem(GRANULAR_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function loadPromptDismissed(): boolean {
  try {
    return localStorage.getItem(PROMPT_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function savePromptDismissed(dismissed: boolean): void {
  try {
    localStorage.setItem(PROMPT_DISMISSED_KEY, dismissed ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function loadSubscribedMatches(defaultMatchId = 'demo'): string[] {
  try {
    const raw = localStorage.getItem(SUBSCRIBED_MATCHES_KEY);
    if (raw === null) {
      const initial = defaultMatchId ? [defaultMatchId] : [];
      saveSubscribedMatches(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return defaultMatchId ? [defaultMatchId] : [];
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim().length > 0) {
        unique.add(item.trim());
      }
    }
    return Array.from(unique);
  } catch {
    return defaultMatchId ? [defaultMatchId] : [];
  }
}

export function saveSubscribedMatches(ids: string[]): void {
  try {
    const unique = Array.from(
      new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0).map((id) => id.trim())),
    );
    localStorage.setItem(SUBSCRIBED_MATCHES_KEY, JSON.stringify(unique));
  } catch {
    // ignore storage errors
  }
}

export function isMatchSubscribed(matchId: string): boolean {
  if (!matchId) return false;
  return loadSubscribedMatches().includes(matchId);
}

export function toggleMatchSubscription(matchId: string): string[] {
  const current = loadSubscribedMatches();
  const next = current.includes(matchId)
    ? current.filter((id) => id !== matchId)
    : [...current, matchId];
  saveSubscribedMatches(next);
  return next;
}

/**
 * Determines whether alerts should fire for a given matchId.
 * - If `prefs.allMatches === true`, alerts fire for every match.
 * - Otherwise, alerts fire only for matches explicitly in `subscribedMatches` (defaults to `['demo']`).
 */
export function shouldNotifyForMatch(matchId?: string): boolean {
  if (!matchId) return true;
  const prefs = loadNotificationPrefs();
  if (prefs.allMatches === true) {
    return true;
  }
  const subscribed = loadSubscribedMatches();
  return subscribed.includes(matchId);
}

/**
 * Shows a live OS notification (works in Chrome even when the tab is open in the background
 * while working in another tab/window, and in installed PWAs). Deduplicated by tag so
 * Web Push (Service Worker) + WebSocket foreground alerts never double-notify.
 * Respects master pause gate unless `force: true` (for explicit Test button).
 */
export async function showLiveNotification(opts: {
  title: string;
  body: string;
  tag: string;
  matchId?: string;
  force?: boolean;
}): Promise<boolean> {
  if (!isBrowserPushSupported() || Notification.permission !== 'granted') {
    return false;
  }

  if (!opts.force) {
    try {
      if (localStorage.getItem(PREF_KEY) !== 'true') {
        return false;
      }
    } catch {
      return false;
    }

    if (seenNotificationTags.has(opts.tag)) return false;
    seenNotificationTags.add(opts.tag);
    if (seenNotificationTags.size > 120) {
      const first = seenNotificationTags.values().next().value;
      if (first) seenNotificationTags.delete(first);
    }
  }

  const icon = '/icon-192.png';
  const badge = '/favicon-32.png';
  const url = opts.matchId ? `/?matchId=${encodeURIComponent(opts.matchId)}` : '/';

  if ('serviceWorker' in navigator) {
    const reg = await withTimeout(navigator.serviceWorker.ready, 1500);
    if (reg && 'showNotification' in reg) {
      try {
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon,
          badge,
          tag: opts.tag,
          data: { url },
        });
        return true;
      } catch {
        // fall through to window Notification API
      }
    }
  }

  try {
    const n = new Notification(opts.title, {
      body: opts.body,
      icon,
      tag: opts.tag,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function subscribeToWicketPush(token?: string | null): Promise<{
  ok: boolean;
  mode: 'push' | 'tab' | 'none';
  message: string;
}> {
  if (!isBrowserPushSupported()) {
    return {
      ok: false,
      mode: 'none',
      message: 'Notifications are not supported in this browser.',
    };
  }

  const permission =
    Notification.permission === 'granted'
      ? 'granted'
      : await Notification.requestPermission();

  if (permission !== 'granted') {
    saveWicketAlertsPreference(false);
    void syncPushPauseStateToSW(false);
    return {
      ok: false,
      mode: 'none',
      message:
        permission === 'denied'
          ? 'Notifications are blocked in browser site settings.'
          : 'Notification permission dismissed.',
    };
  }

  saveWicketAlertsPreference(true);
  savePromptDismissed(true);
  await syncPushPauseStateToSW(true);

  let mode: 'push' | 'tab' = 'tab';

  if ('serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const { enabled, publicKey } = await api.getVapidKey();
      if (enabled && publicKey) {
        const reg = await withTimeout(navigator.serviceWorker.ready, 3500);
        if (reg) {
          let sub = await reg.pushManager.getSubscription();
          if (!sub) {
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(publicKey),
            });
          }
          await api.subscribePush(sub.toJSON(), token);
          mode = 'push';
        }
      }
    } catch {
      mode = 'tab';
    }
  }

  void showLiveNotification({
    title: 'Krikbuzz Live alerts active',
    body:
      mode === 'push'
        ? 'Manage New Matches, Wickets, Boundaries, and more in Notification Settings.'
        : 'Open-tab alerts are active while you work in Chrome.',
    tag: `alerts-enabled-${Date.now()}`,
  });

  return {
    ok: true,
    mode,
    message:
      mode === 'push'
        ? 'Wicket push & tab alerts enabled!'
        : 'Live open-tab alerts enabled!',
  };
}

export async function unsubscribeFromWicketPush(token?: string | null): Promise<{
  ok: boolean;
  removed: number;
  message: string;
}> {
  saveWicketAlertsPreference(false);
  await syncPushPauseStateToSW(false);

  let removed = 0;

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window) {
    try {
      const reg = await withTimeout(navigator.serviceWorker.ready, 2500);
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const endpoint = sub.endpoint;
          try {
            await sub.unsubscribe();
          } catch {
            // continue to notify backend even if browser unsubscribe already cleared
          }
          try {
            const res = await api.unsubscribePush(endpoint, token);
            removed = typeof res?.removed === 'number' ? res.removed : 0;
          } catch {
            // ignore network failure while local + SW pause remain enforced
          }
        }
      }
    } catch {
      // ignore SW errors
    }
  }

  return {
    ok: true,
    removed,
    message: 'Notifications paused.',
  };
}
