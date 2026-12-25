import {
  Bell,
  BellOff,
  CheckCircle2,
  Flag,
  Flame,
  Info,
  Radio,
  ShieldAlert,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import GlassSurface from '@/components/GlassSurface';
import { useIsDesktop } from '@/lib/useMediaQuery';
import {
  getNotificationPermission,
  type NotificationPreferences,
} from '@/lib/push';
import { cn } from '@/lib/utils';

interface NotificationSettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  enabled: boolean;
  prefs: NotificationPreferences;
  onToggleMaster: () => void;
  onChangePref: (key: keyof NotificationPreferences, value: boolean) => void;
  onSendTest: () => void;
}

const PREF_ROWS: Array<{
  key: keyof NotificationPreferences;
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
  icon: Zap,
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
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
        checked
          ? 'bg-[#4285f4] border-[#4285f4]'
          : 'bg-[#1c222b] border-white/[0.14]',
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

function SettingsBody({
  enabled,
  prefs,
  onToggleMaster,
  onChangePref,
  onSendTest,
}: Omit<NotificationSettingsModalProps, 'open' | 'onOpenChange'>) {
  const perm = getNotificationPermission();

  return (
    <div className="space-y-4">
      {/* Permission Status Card — Nested Liquid Glass */}
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={18}
        cutout
        tint="#18202c"
        tintOpacity={0.18}
        frost={6}
        refraction={0.85}
        depth={16}
        shine={1.25}
        shadow={0.25}
        interactive={false}
        followPointer
        intro={false}
        adaptive={false}
        className="w-full"
      >
        <div className="flex w-full items-center justify-between gap-3 p-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {perm === 'granted' && enabled ? (
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#4285f4]" />
            ) : perm === 'denied' ? (
              <ShieldAlert className="h-4.5 w-4.5 shrink-0 text-[#ef4444]" />
            ) : (
              <Info className="h-4.5 w-4.5 shrink-0 text-[#f59e0b]" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">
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
              <p className="text-[11px] text-zinc-300/80 leading-snug">
                {perm === 'denied'
                  ? 'Enable notifications in Chrome site permissions for this page.'
                  : 'Receive alerts even while working in another tab or window.'}
              </p>
            </div>
          </div>

          <GlassSurface
            width="auto"
            height={34}
            borderRadius={17}
            cutout
            tint={enabled ? '#ef4444' : '#4285f4'}
            tintOpacity={0.34}
            frost={4}
            refraction={0.95}
            depth={12}
            shine={1.3}
            shadow={0.2}
            elasticity={1}
            interactive
            followPointer
            intro={false}
            adaptive={false}
            className="shrink-0"
          >
            <button
              type="button"
              onClick={onToggleMaster}
              disabled={perm === 'unsupported' || perm === 'denied'}
              className="inline-flex h-full items-center gap-1.5 px-3.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-40 whitespace-nowrap"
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
          </GlassSurface>
          <div className="flex items-center justify-between gap-3 px-3.5 py-3 bg-white/[0.02]">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.14] bg-white/[0.08]">
                <IN_APP_POPUP_ROW.icon className={cn('h-4 w-4', IN_APP_POPUP_ROW.accent)} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-100">
                  {IN_APP_POPUP_ROW.label}
                </p>
                <p className="text-[11px] text-zinc-400 leading-snug">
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
      </GlassSurface>

      {/* Category Toggles — Nested Liquid Glass */}
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={18}
        cutout
        tint="#18202c"
        tintOpacity={0.18}
        frost={6}
        refraction={0.85}
        depth={16}
        shine={1.25}
        shadow={0.25}
        interactive={false}
        followPointer
        intro={false}
        adaptive={false}
        className="w-full"
      >
        <div className="w-full divide-y divide-white/[0.08] overflow-hidden rounded-[18px]">
          {PREF_ROWS.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3 px-3.5 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.14] bg-white/[0.08]">
                    <Icon className={cn('h-4 w-4', row.accent)} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-100">{row.label}</p>
                    <p className="text-[11px] text-zinc-400 leading-snug">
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
          <div className="flex items-center justify-between gap-3 px-3.5 py-3 bg-white/[0.02]">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.14] bg-white/[0.08]">
                <IN_APP_POPUP_ROW.icon className={cn('h-4 w-4', IN_APP_POPUP_ROW.accent)} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-100">
                  {IN_APP_POPUP_ROW.label}
                </p>
                <p className="text-[11px] text-zinc-400 leading-snug">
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
      </GlassSurface>

      {enabled && (
        <div className="flex justify-end">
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
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Notification Settings</DialogTitle>
            <DialogDescription>
              Choose which live cricket moments trigger Chrome &amp; PWA alerts.
            </DialogDescription>
          </DialogHeader>
          <SettingsBody {...rest} />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader className="text-left pb-3">
          <SheetTitle>Notification Settings</SheetTitle>
          <SheetDescription>
            Choose which live cricket moments trigger Chrome &amp; PWA alerts.
          </SheetDescription>
        </SheetHeader>
        <SettingsBody {...rest} />
      </SheetContent>
    </Sheet>
  );
}
