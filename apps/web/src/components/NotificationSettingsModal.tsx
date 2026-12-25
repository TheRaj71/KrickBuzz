import {
  Bell,
  BellOff,
  CheckCircle2,
  Flag,
  Flame,
  Info,
  MonitorSmartphone,
  Radio,
  ShieldAlert,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import {
  getNotificationPermission,
  type NotificationPreferences,
} from '@/lib/push';
import { cn } from '@/lib/utils';

export interface NotificationMatchOption {
  id: string;
  title: string;
  codeLabel?: string;
}

export interface NotificationSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enabled: boolean;
  prefs: NotificationPreferences;
  onToggleMaster: () => void;
  onChangePref: (key: keyof NotificationPreferences, value: boolean) => void;
  onSendTest: () => void;
  matches?: NotificationMatchOption[];
  activeMatchId?: string;
  subscribedMatches?: string[];
  onToggleMatch?: (matchId: string) => void;
}

type CategoryKey = Exclude<keyof NotificationPreferences, 'eventPopups' | 'allMatches'>;

const PREF_ROWS: Array<{
  key: CategoryKey;
  label: string;
  description: string;
  icon: typeof Bell;
  accent: string;
}> = [
  {
    key: 'newMatches',
    label: 'New Matches',
    description: 'Alert when an upcoming match starts live',
    icon: Radio,
    accent: 'text-[#4285f4]',
  },
  {
    key: 'wickets',
    label: 'Wickets',
    description: 'Instant fall-of-wicket alerts with dismissal details',
    icon: Flame,
    accent: 'text-[#ef4444]',
  },
  {
    key: 'boundaries',
    label: 'Boundaries (4s & 6s)',
    description: 'Alert on every four and six hit in the active match',
    icon: Zap,
    accent: 'text-[#f59e0b]',
  },
  {
    key: 'milestones',
    label: 'Innings & Results',
    description: 'Innings breaks, summaries, and final match results',
    icon: Trophy,
    accent: 'text-[#3b82f6]',
  },
  {
    key: 'otherAlerts',
    label: 'Other Match Events',
    description: 'Free hits, no-balls, and live stream notices',
    icon: Flag,
    accent: 'text-zinc-300',
  },
];

const IN_APP_POPUP_ROW = {
  key: 'eventPopups' as const,
  label: 'On-screen Event Popups',
  description: 'Live banners for fours, sixes & wickets (swipe to dismiss on mobile)',
  icon: MonitorSmartphone,
  accent: 'text-[#8ab4f8]',
};

function ToggleSwitch({
  checked,
  disabled,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4285f4]/60',
        checked
          ? 'bg-[#4285f4] border-[#4285f4]'
          : 'bg-[#0f131a] border-white/[0.16]',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full bg-white transition-transform',
          checked ? 'translate-x-5' : 'translate-x-1',
        )}
      />
    </button>
  );
}

function SectionLabel({
  children,
  meta,
}: {
  children: React.ReactNode;
  meta?: string;
}) {
  return (
    <div className="flex items-center justify-between px-1 pb-1.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
        {children}
      </h3>
      {meta && (
        <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
          {meta}
        </span>
      )}
    </div>
  );
}

function SettingsBody({
  enabled,
  prefs,
  onToggleMaster,
  onChangePref,
  onSendTest,
  matches = [],
  activeMatchId,
  subscribedMatches = [],
  onToggleMatch,
}: Omit<NotificationSettingsModalProps, 'open' | 'onOpenChange'>) {
  const perm = getNotificationPermission();
  const allMatchesEnabled = prefs.allMatches === true;
  const activeCount = allMatchesEnabled
    ? matches.length
    : matches.filter((m) => subscribedMatches.includes(m.id)).length;
  const allToggleChecked =
    allMatchesEnabled || (matches.length > 0 && activeCount === matches.length);

  const metaLabel =
    matches.length === 0
      ? allMatchesEnabled
        ? 'All matches'
        : 'None'
      : allToggleChecked
        ? `All ${matches.length} on`
        : activeCount === 0
          ? 'Muted'
          : `${activeCount} of ${matches.length} on`;

  return (
    <div className="min-w-0 w-full space-y-4">
      {/* Master Browser Push Status Card */}
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#161b22] p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 min-w-0">
          {perm === 'granted' && enabled ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4285f4]" />
          ) : perm === 'denied' ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#ef4444]" />
          ) : (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]" />
          )}
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-white leading-snug">
              {perm === 'unsupported'
                ? 'Unsupported Browser'
                : perm === 'denied'
                  ? 'Blocked in Browser Settings'
                  : perm === 'granted' && enabled
                    ? 'Notifications Active'
                    : perm === 'granted'
                      ? 'Notifications Paused'
                      : 'Allow Match Alerts'}
            </p>
            <p className="mt-0.5 text-xs text-zinc-400 leading-snug">
              {perm === 'denied'
                ? 'Enable notifications in your browser site permissions for this page.'
                : 'Receive push alerts even while working in another tab or window.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMaster}
          disabled={perm === 'unsupported' || perm === 'denied'}
          className={cn(
            'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap',
            enabled
              ? 'bg-[#ef4444] hover:bg-[#dc2626]'
              : 'bg-[#4285f4] hover:bg-[#3367d6]',
          )}
        >
          {enabled ? (
            <>
              <BellOff className="h-3.5 w-3.5" />
              Pause
            </>
          ) : (
            <>
              <Bell className="h-3.5 w-3.5" />
              Allow
            </>
          )}
        </button>
      </div>

      {/* Category Toggles */}
      <div>
        <SectionLabel>Alert Categories</SectionLabel>
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#161b22] divide-y divide-white/[0.06]">
          {PREF_ROWS.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3 px-3.5 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0f131a]">
                    <Icon className={cn('h-4 w-4', row.accent)} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-zinc-100 leading-snug">
                      {row.label}
                    </p>
                    <p className="text-xs text-zinc-400 leading-snug">
                      {row.description}
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={prefs[row.key]}
                  disabled={!enabled}
                  label={row.label}
                  onToggle={() => onChangePref(row.key, !prefs[row.key])}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* In-App Event Popups (independent from browser push) */}
      <div>
        <SectionLabel meta="Always available">In-App Display</SectionLabel>
        <div className="rounded-2xl border border-white/[0.08] bg-[#161b22]">
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0f131a]">
                <IN_APP_POPUP_ROW.icon className={cn('h-4 w-4', IN_APP_POPUP_ROW.accent)} />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-zinc-100 leading-snug">
                  {IN_APP_POPUP_ROW.label}
                </p>
                <p className="text-xs text-zinc-400 leading-snug">
                  {IN_APP_POPUP_ROW.description}
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={prefs.eventPopups}
              label={IN_APP_POPUP_ROW.label}
              onToggle={() => onChangePref('eventPopups', !prefs.eventPopups)}
            />
          </div>
        </div>
      </div>

      {/* Subscribed Matches */}
      {(matches.length > 0 || onToggleMatch) && (
        <div>
          <SectionLabel meta={metaLabel}>Subscribed Matches</SectionLabel>
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#161b22] divide-y divide-white/[0.06]">
            <div className="flex items-center justify-between gap-3 px-3.5 py-3">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-zinc-100 leading-snug">
                  All live matches
                </p>
                <p className="text-xs text-zinc-400 leading-snug">
                  {allToggleChecked
                    ? 'Every match is subscribed. Toggle any match off to customize.'
                    : activeCount === 0
                      ? 'All matches are muted. Toggle any match or enable all.'
                      : 'Custom match selection active. Toggle all on to subscribe to every match.'}
                </p>
              </div>
              <ToggleSwitch
                checked={allToggleChecked}
                disabled={!enabled}
                label="All live matches"
                onToggle={() => onChangePref('allMatches', !allToggleChecked)}
              />
            </div>

            {matches.length > 0 && (
              <div
                data-lenis-prevent
                className="max-h-56 overflow-y-auto overscroll-contain scrollbar-thin divide-y divide-white/[0.06]"
              >
                {matches.map((match) => {
                  const isSubscribed =
                    allToggleChecked || subscribedMatches.includes(match.id);
                  const isCurrent = match.id === activeMatchId;
                  return (
                    <div
                      key={match.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate text-[13px] font-medium text-zinc-100 leading-snug">
                          {match.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {match.codeLabel && (
                            <span className="rounded border border-white/[0.08] bg-[#0f131a] px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 whitespace-nowrap leading-none">
                              {match.codeLabel}
                            </span>
                          )}
                          {isCurrent && (
                            <span className="text-[11px] font-medium text-[#4285f4] whitespace-nowrap">
                              Current match
                            </span>
                          )}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={isSubscribed}
                        disabled={!enabled || !onToggleMatch}
                        label={`Alerts for ${match.title}`}
                        onToggle={() => onToggleMatch?.(match.id)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {enabled && (
        <div className="flex justify-end pt-1">
          <Button size="sm" variant="outline" onClick={onSendTest}>
            <Bell className="h-3.5 w-3.5" />
            Send Test Notification
          </Button>
        </div>
      )}
    </div>
  );
}

export function NotificationSettingsModal({
  open,
  onOpenChange,
  ...rest
}: NotificationSettingsModalProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="sm:max-w-lg">
        <SheetHeader className="pb-1">
          <SheetTitle>Notification Settings</SheetTitle>
          <SheetDescription>
            Choose which live cricket moments trigger browser &amp; PWA alerts.
          </SheetDescription>
        </SheetHeader>
        <SettingsBody {...rest} />
      </SheetContent>
    </Sheet>
  );
}
