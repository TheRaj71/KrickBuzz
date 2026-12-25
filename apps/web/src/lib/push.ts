import { api } from './api';

const PREF_KEY = 'krikbuzz:wicket_alerts_enabled';
const GRANULAR_PREFS_KEY = 'krikbuzz:notification_prefs_v1';
const PROMPT_DISMISSED_KEY = 'krikbuzz:notification_prompt_dismissed';
const seenNotificationTags = new Set<string>();

export interface NotificationPreferences {
  newMatches: boolean;
  wickets: boolean;
  boundaries: boolean;
  milestones: boolean;
  otherAlerts: boolean;
  eventPopups: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  newMatches: true,
  wickets: true,
  boundaries: false,
  milestones: true,
  otherAlerts: false,
  eventPopups: true,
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
      localStorage.getItem(PREF_KEY) !== 'false' &&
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

/**
 * Shows a live OS notification (works in Chrome even when the tab is open in the background
 * while working in another tab/window, and in installed PWAs). Deduplicated by tag so
 * Web Push (Service Worker) + WebSocket foreground alerts never double-notify.
 */
export async function showLiveNotification(opts: {
  title: string;
  body: string;
  tag: string;
  matchId?: string;
}): Promise<boolean> {
  if (!isBrowserPushSupported() || Notification.permission !== 'granted') {
    return false;
  }
  if (seenNotificationTags.has(opts.tag)) return false;
  seenNotificationTags.add(opts.tag);
  if (seenNotificationTags.size > 120) {
    const first = seenNotificationTags.values().next().value;
    if (first) seenNotificationTags.delete(first);
  }

  const icon = '/icon.svg';
  const url = opts.matchId ? `/?matchId=${encodeURIComponent(opts.matchId)}` : '/';

  if ('serviceWorker' in navigator) {
    const reg = await withTimeout(navigator.serviceWorker.ready, 1500);
    if (reg && 'showNotification' in reg) {
      try {
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon,
          badge: icon,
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
