import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  Ban,
  Eye,
  Flag,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Radio,
  ShieldAlert,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminUserDTO,
  ChatAppealDTO,
  ChatMessageDTO,
  MatchSummaryDTO,
  ScorecardDTO,
  UserDTO,
} from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { formatViewerCount, getMatchTeamDisplay } from '@/lib/formatters';
import { usePrefersReducedMotion } from '@/lib/useMediaQuery';
import { KrikbuzzLogo, MatchMindIcon } from '@/components/BrandIcons';
import { UserAvatar } from '@/components/UserAvatar';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { MatchControlsTab } from './admin/MatchControlsTab';
import { ModerationTab } from './admin/ModerationTab';
import { AdminsUsersTab } from './admin/AdminsUsersTab';
import { AdminCopilotTab } from './admin/AdminCopilotTab';
import { ObservabilityTab } from './admin/ObservabilityTab';

type AdminSection = 'overview' | 'match' | 'moderation' | 'users' | 'copilot' | 'system';

const SIDEBAR_STORAGE_KEY = 'krikbuzz_admin_sidebar_collapsed';

interface AdminPanelProps {
  matches: MatchSummaryDTO[];
  matchId: string;
  viewerCountsByMatch: Record<string, number>;
  user: UserDTO;
  token: string;
  scorecard: ScorecardDTO | null;
  chatMessages: ChatMessageDTO[];
  chatCooldownSec: number;
  onSelectMatch: (matchId: string) => void;
  onMessageDeleted: (messageId: string) => void;
  onMatchCreated: (newMatchId: string) => void;
  onMatchesChanged: () => void;
  onBackToLive: () => void;
}

const NAV_ITEMS: Array<{
  key: AdminSection;
  label: string;
  description: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    key: 'overview',
    label: 'Overview',
    description: 'Live fixtures, status controls, and quick switching',
    icon: LayoutDashboard,
  },
  {
    key: 'match',
    label: 'Match Deck',
    description: 'Simulate deliveries, slow mode, and create rooms',
    icon: Sliders,
  },
  {
    key: 'moderation',
    label: 'Moderation & Appeals',
    description: 'Appeals queue, AI confidence logs, and live chat review',
    icon: ShieldAlert,
  },
  {
    key: 'users',
    label: 'Users & Admins',
    description: 'Banned users, role access, and account search',
    icon: Users,
  },
  {
    key: 'copilot',
    label: 'AI Copilot',
    description: 'Live ops reports and grounded match Q&A',
    icon: MatchMindIcon as unknown as typeof LayoutDashboard,
  },
  {
    key: 'system',
    label: 'System',
    description: 'Runtime telemetry, audience load, and node status',
    icon: Activity,
  },
];

function loadSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getAdminMatchStatus(
  match: MatchSummaryDTO,
  sc?: ScorecardDTO | null,
): {
  label: 'Completed' | 'Upcoming' | 'Break' | 'Paused' | 'Live';
  isCompleted: boolean;
  isUpcoming: boolean;
  isBreak: boolean;
  isPaused: boolean;
  badgeClass: string;
  pillTextClass: string;
} {
  const effectiveSc = sc ?? match.scorecard ?? null;
  const display = getMatchTeamDisplay(match, effectiveSc);
  const isCompleted = display.fixtureState === 'completed';
  const isUpcoming = display.fixtureState === 'upcoming';
  const isBreak = display.fixtureState === 'innings_break';
  const isPaused = effectiveSc ? effectiveSc.isPaused : match.isPaused;

  if (isCompleted) {
    return {
      label: 'Completed',
      isCompleted,
      isUpcoming,
      isBreak,
      isPaused,
      badgeClass: 'border-white/[0.14] bg-[#1c222b] text-zinc-300',
      pillTextClass: 'text-zinc-300',
    };
  }
  if (isUpcoming) {
    return {
      label: 'Upcoming',
      isCompleted,
      isUpcoming,
      isBreak,
      isPaused,
      badgeClass: 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]',
      pillTextClass: 'text-[#fcd34d]',
    };
  }
  if (isBreak) {
    return {
      label: 'Break',
      isCompleted,
      isUpcoming,
      isBreak,
      isPaused,
      badgeClass: 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]',
      pillTextClass: 'text-[#fcd34d]',
    };
  }
  if (isPaused) {
    return {
      label: 'Paused',
      isCompleted,
      isUpcoming,
      isBreak,
      isPaused,
      badgeClass: 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]',
      pillTextClass: 'text-[#fcd34d]',
    };
  }
  return {
    label: 'Live',
    isCompleted,
    isUpcoming,
    isBreak,
    isPaused,
    badgeClass: 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]',
    pillTextClass: 'text-[#8ab4f8]',
  };
}

export function AdminPanel({
  matches,
  matchId,
  viewerCountsByMatch,
  user,
  token,
  scorecard,
  chatMessages,
  chatCooldownSec,
  onSelectMatch,
  onMessageDeleted,
  onMatchCreated,
  onMatchesChanged,
  onBackToLive,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [collapsed, setCollapsed] = useState<boolean>(loadSidebarCollapsed);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [appeals, setAppeals] = useState<ChatAppealDTO[]>([]);
  const [bannedUsers, setBannedUsers] = useState<AdminUserDTO[]>([]);
  const [loadingModState, setLoadingModState] = useState(true);
  const [cooldownOverride, setCooldownOverride] = useState<number | null>(null);
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [overviewFeedback, setOverviewFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const shortcutHint = useMemo(() => {
    if (typeof navigator === 'undefined') return 'Ctrl+B';
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
      ? '⌘B'
      : 'Ctrl+B';
  }, []);

  useEffect(() => {
    setCooldownOverride(null);
  }, [matchId, chatCooldownSec]);

  const effectiveCooldown = cooldownOverride ?? chatCooldownSec;

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Cmd+B / Ctrl+B toggles desktop sidebar collapse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.isContentEditable ||
            ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
            target.closest?.('input, textarea, select, [contenteditable="true"]'))
        ) {
          return;
        }
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleCollapsed]);

  // Escape closes mobile drawer and locks background scrolling while open
  useEffect(() => {
    if (!mobileNavOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileNavOpen]);

  const refreshModerationState = useCallback(async () => {
    setLoadingModState(true);
    try {
      const [appealsRes, bansRes] = await Promise.all([
        api.listAdminAppeals(token),
        api.listBannedUsers(token),
      ]);
      setAppeals(appealsRes.appeals);
      setBannedUsers(bansRes.users);
    } catch {
      // individual tabs surface errors when interacted with
    } finally {
      setLoadingModState(false);
    }
  }, [token]);

  useEffect(() => {
    void refreshModerationState();
  }, [refreshModerationState]);

  const openAppealsCount = useMemo(
    () => appeals.filter((a) => a.status === 'open').length,
    [appeals],
  );

  const activeMatch = useMemo(
    () => matches.find((m) => m.id === matchId) ?? null,
    [matches, matchId],
  );

  const activeDisplay = useMemo(
    () =>
      activeMatch
        ? getMatchTeamDisplay(activeMatch, scorecard ?? activeMatch.scorecard)
        : null,
    [activeMatch, scorecard],
  );

  const activeStatus = useMemo(
    () =>
      activeMatch
        ? getAdminMatchStatus(activeMatch, scorecard ?? activeMatch.scorecard)
        : null,
    [activeMatch, scorecard],
  );

  const activeViewers =
    viewerCountsByMatch[matchId] ?? scorecard?.viewerCount ?? activeMatch?.viewerCount ?? 0;

  const totalViewers = useMemo(
    () =>
      matches.reduce(
        (sum, m) => sum + Math.max(0, viewerCountsByMatch[m.id] ?? m.viewerCount ?? 0),
        0,
      ),
    [matches, viewerCountsByMatch],
  );

  const liveMatchCount = useMemo(
    () =>
      matches.filter((m) => {
        const sc = m.id === matchId ? scorecard ?? m.scorecard : m.scorecard;
        const state = getMatchTeamDisplay(m, sc).fixtureState;
        return state === 'live' || state === 'innings_break';
      }).length,
    [matches, matchId, scorecard],
  );

  const activeNav = NAV_ITEMS.find((item) => item.key === section) ?? NAV_ITEMS[0]!;

  const handleToggleMatchPause = async (target: MatchSummaryDTO) => {
    const isCurrentlyPaused =
      target.id === matchId && scorecard ? scorecard.isPaused : target.isPaused;
    setBusyMatchId(target.id);
    setOverviewFeedback(null);
    try {
      await api.simulate(target.id, token, {
        action: isCurrentlyPaused ? 'resume' : 'pause',
      });
      setOverviewFeedback({
        ok: true,
        text: `${isCurrentlyPaused ? 'Resumed' : 'Paused'} match "${target.title}".`,
      });
      onMatchesChanged();
    } catch (err) {
      setOverviewFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to update match status.',
      });
    } finally {
      setBusyMatchId(null);
    }
  };

  const statusPillLabel = activeStatus?.label ?? 'Live';
  const statusPillTextClass = activeStatus?.pillTextClass ?? 'text-[#8ab4f8]';

  const statusScoreText = scorecard
    ? `${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})`
    : activeDisplay?.teamAScore ?? '—';

  const branchSpring = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 500, damping: 38, mass: 0.7 };

  const renderNavContent = (
    isCompact: boolean,
    branchLayoutId: string,
    onItemClick?: () => void,
  ) => (
    <div className="flex h-full flex-col">
      {/* Brand + Collapse / Close Toggle */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-white/[0.08]',
          isCompact ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {!isCompact && (
          <div className="flex items-center gap-2.5 min-w-0">
            <KrikbuzzLogo size={26} />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold tracking-tight text-white">
                Krikbuzz
              </p>
              <p className="truncate text-[11px] font-medium text-[#8ab4f8]">Admin Console</p>
            </div>
          </div>
        )}
        {onItemClick ? (
          <button
            type="button"
            onClick={onItemClick}
            aria-label="Close admin menu"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white active:scale-95 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
            title={
              isCompact
                ? `Expand sidebar (${shortcutHint})`
                : `Collapse sidebar (${shortcutHint})`
            }
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#161b22] text-zinc-300 hover:border-white/[0.20] hover:text-white active:scale-95 transition cursor-pointer"
          >
            {isCompact ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Links — Branched-Menu Inspired Vertical Rail */}
      <nav
        data-lenis-prevent
        aria-label="Admin console navigation"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-thin px-2.5 py-4"
      >
        {!isCompact && (
          <p className="mb-2 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Console
          </p>
        )}
        <div className={cn('relative space-y-1', !isCompact && 'pl-3')}>
          {!isCompact && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 left-[11px] top-2 w-px bg-white/[0.09]"
            />
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            const badgeCount =
              item.key === 'moderation'
                ? openAppealsCount
                : item.key === 'users'
                  ? bannedUsers.length
                  : 0;
            const badgeTone =
              item.key === 'moderation'
                ? 'bg-[#f59e0b]/20 text-[#fcd34d] border-[#f59e0b]/40'
                : 'bg-[#ef4444]/18 text-[#fca5a5] border-[#ef4444]/40';

            return (
              <div key={item.key} className="relative flex items-center">
                {/* Branch connector line on expanded menu */}
                {!isCompact && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute -left-px top-1/2 h-px w-2.5 -translate-y-1/2 transition-colors duration-150',
                      active ? 'bg-[#4285f4]/85' : 'bg-white/[0.09]',
                    )}
                  />
                )}

                {/* Animated active branch marker */}
                {active && (
                  <motion.span
                    layoutId={branchLayoutId}
                    transition={branchSpring}
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute z-10 w-[2px] rounded-full bg-[#4285f4]',
                      isCompact
                        ? 'left-0 top-1.5 bottom-1.5'
                        : '-left-[1.5px] top-1.5 bottom-1.5',
                    )}
                  />
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSection(item.key);
                    onItemClick?.();
                  }}
                  aria-current={active ? 'page' : undefined}
                  title={isCompact ? item.label : undefined}
                  className={cn(
                    'group relative flex w-full items-center rounded-xl transition-colors duration-150 active:scale-[0.99] cursor-pointer',
                    isCompact
                      ? 'h-10 justify-center px-0'
                      : 'ml-2 gap-2.5 px-2.5 py-2 text-left',
                    active
                      ? 'bg-[#4285f4]/14 text-white border border-[#4285f4]/30'
                      : 'text-zinc-400 border border-transparent hover:bg-white/[0.05] hover:text-zinc-100',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors duration-150',
                      active
                        ? 'text-[#8ab4f8]'
                        : 'text-zinc-400 group-hover:text-zinc-200',
                    )}
                  />
                  {!isCompact && (
                    <span className="flex-1 truncate text-[13px] font-medium">
                      {item.label}
                    </span>
                  )}
                  {!isCompact && badgeCount > 0 && (
                    <span
                      className={cn(
                        'shrink-0 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none whitespace-nowrap',
                        badgeTone,
                      )}
                    >
                      {badgeCount}
                    </span>
                  )}
                  {isCompact && badgeCount > 0 && (
                    <span
                      className={cn(
                        'absolute right-1.5 top-1.5 h-2 w-2 rounded-full',
                        item.key === 'moderation' ? 'bg-[#f59e0b]' : 'bg-[#ef4444]',
                      )}
                    />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Footer: Back to Live View + Admin Avatar */}
      <div className="shrink-0 border-t border-white/[0.08] p-2.5 space-y-2">
        <button
          type="button"
          onClick={() => {
            onItemClick?.();
            onBackToLive();
          }}
          title={isCompact ? 'Back to Live View' : undefined}
          className={cn(
            'flex w-full items-center rounded-xl border border-white/[0.10] bg-[#161b22] text-zinc-100 hover:border-[#4285f4]/40 hover:bg-[#1c222b] active:scale-[0.98] transition cursor-pointer',
            isCompact ? 'h-10 justify-center px-0' : 'gap-2.5 px-3 py-2 text-[13px] font-medium',
          )}
        >
          <ArrowLeft className="h-4 w-4 shrink-0 text-[#8ab4f8]" />
          {!isCompact && <span className="truncate">Back to Live View</span>}
        </button>

        <div
          className={cn(
            'flex items-center rounded-xl border border-white/[0.06] bg-[#11141a]',
            isCompact ? 'justify-center p-1.5' : 'gap-2.5 p-2',
          )}
          title={isCompact ? `${user.name} (${user.email})` : undefined}
        >
          <UserAvatar name={user.name} avatarUrl={user.avatarUrl} role={user.role} size="sm" />
          {!isCompact && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{user.name}</p>
              <p className="truncate text-[11px] text-zinc-400">{user.email}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh w-full overflow-x-clip bg-[#090b0f] text-zinc-100 flex">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex shrink-0 flex-col border-r border-white/[0.08] bg-[#0b0e13] h-dvh sticky top-0 transition-[width] duration-200',
          collapsed ? 'w-[64px]' : 'w-[240px]',
        )}
      >
        {renderNavContent(collapsed, 'admin-nav-branch')}
      </aside>

      {/* Mobile / Tablet Custom Fast Framer-Motion Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              key="admin-drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            />
            <motion.aside
              key="admin-drawer-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Admin Console Navigation"
              data-lenis-prevent
              initial={{ x: prefersReducedMotion ? 0 : -280 }}
              animate={{ x: 0 }}
              exit={{ x: prefersReducedMotion ? 0 : -280 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 460, damping: 38, mass: 0.85 }
              }
              className="fixed inset-y-0 left-0 z-10 flex w-[280px] max-w-[85vw] flex-col border-r border-white/[0.10] bg-[#0b0e13] shadow-2xl"
            >
              {renderNavContent(false, 'admin-mobile-nav-branch', () =>
                setMobileNavOpen(false),
              )}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Standalone Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Slim 1-Line Top Bar */}
        <header className="sticky top-0 z-30 h-16 shrink-0 border-b border-white/[0.08] bg-[#0b0e13]/92 backdrop-blur-md px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-200 hover:text-white active:scale-95 transition cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[14px] sm:text-[15px] font-semibold tracking-tight text-white">
                {activeNav.label}
              </h1>
              <p className="hidden sm:block truncate text-xs text-zinc-400">
                {activeNav.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Fast Crisp Active Match Status Pill */}
            <div className="hidden xl:flex h-10 shrink-0 items-center gap-3 rounded-full border border-white/[0.10] bg-[#141923] px-3.5 text-xs whitespace-nowrap">
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 font-semibold whitespace-nowrap',
                  statusPillTextClass,
                )}
              >
                <Radio className="h-3.5 w-3.5 shrink-0" />
                {statusPillLabel}
              </span>
              <span className="shrink-0 font-bold text-white tabular-nums whitespace-nowrap">
                {statusScoreText}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-zinc-300 tabular-nums whitespace-nowrap">
                <Eye className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                {formatViewerCount(activeViewers)}
              </span>
            </div>

            {/* Active Match Switcher Dropdown */}
            <div className="w-[126px] sm:w-[216px]">
              <Select value={matchId} onValueChange={onSelectMatch}>
                <SelectTrigger aria-label="Switch active match" className="px-2.5 sm:px-3">
                  <SelectValue placeholder="Match" />
                </SelectTrigger>
                <SelectContent>
                  {matches.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.meta?.teamACode ?? m.teamA.slice(0, 3).toUpperCase()} vs{' '}
                      {m.meta?.teamBCode ?? m.teamB.slice(0, 3).toUpperCase()} · {m.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 w-full min-w-0 px-3.5 py-4 pb-10 sm:px-4 sm:py-5 lg:px-6 lg:py-6">
          <div className="mx-auto max-w-[1380px] space-y-5">
            {section === 'overview' && (
              <div className="space-y-5">
                {/* Summary KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <Radio className="h-3.5 w-3.5 text-[#4285f4]" />
                      Active Matches
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-white tabular-nums">
                      {liveMatchCount}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                      {matches.length} total match rooms
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4">
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <Eye className="h-3.5 w-3.5 text-[#4285f4]" />
                      Total Viewers
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-white tabular-nums">
                      {formatViewerCount(totalViewers)}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">Across all rooms</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSection('moderation')}
                    className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 text-left hover:border-[#f59e0b]/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <Flag className="h-3.5 w-3.5 text-[#f59e0b]" />
                      Open Appeals
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-[#fcd34d] tabular-nums">
                      {openAppealsCount}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">Review in Moderation &amp; Appeals</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('users')}
                    className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 text-left hover:border-[#ef4444]/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      <Ban className="h-3.5 w-3.5 text-[#ef4444]" />
                      Banned Users
                    </div>
                    <p className="mt-2.5 text-2xl font-bold text-[#fca5a5] tabular-nums">
                      {bannedUsers.length}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">Manage in Users &amp; Admins</p>
                  </button>
                </div>

                {overviewFeedback && (
                  <div
                    role="status"
                    className={cn(
                      'rounded-xl border px-4 py-2.5 text-[13px] font-medium',
                      overviewFeedback.ok
                        ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]'
                        : 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5]',
                    )}
                  >
                    {overviewFeedback.text}
                  </div>
                )}

                {/* Live Matches Table */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#161b22] px-5 py-3.5">
                    <div>
                      <h2 className="text-[14px] font-semibold text-white">Matches Directory</h2>
                      <p className="text-xs text-zinc-400">
                        Click any fixture row to open it in Match Deck, or pause/resume directly
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="accent"
                      size="sm"
                      onClick={() => setSection('match')}
                    >
                      Open Match Deck
                    </Button>
                  </div>

                  {matches.length === 0 ? (
                    <p className="py-10 text-center text-[13px] text-zinc-400">
                      No matches loaded yet.
                    </p>
                  ) : (
                    <>
                      {/* Mobile Stacked Match Cards */}
                      <div className="md:hidden divide-y divide-white/[0.06]">
                        {matches.map((m) => {
                          const isCurrent = m.id === matchId;
                          const rowScorecard = isCurrent
                            ? scorecard ?? m.scorecard
                            : m.scorecard;
                          const display = getMatchTeamDisplay(m, rowScorecard);
                          const status = getAdminMatchStatus(m, rowScorecard);
                          const viewers = viewerCountsByMatch[m.id] ?? m.viewerCount ?? 0;
                          const scoreText =
                            isCurrent && scorecard
                              ? `${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})`
                              : display.teamAScore
                                ? `${display.teamAScore} ${display.teamAOvers ?? ''}`.trim()
                                : '—';

                          const openInMatchDeck = () => {
                            onSelectMatch(m.id);
                            setSection('match');
                          };

                          return (
                            <div
                              key={m.id}
                              role="button"
                              tabIndex={0}
                              onClick={openInMatchDeck}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openInMatchDeck();
                                }
                              }}
                              className={cn(
                                'p-4 space-y-3 transition-colors active:bg-white/[0.05] cursor-pointer',
                                isCurrent && 'border-l-2 border-l-[#4285f4] bg-[#4285f4]/[0.07]',
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[13.5px] font-semibold text-white">
                                      {m.title}
                                    </span>
                                    {isCurrent && (
                                      <span className="rounded-md border border-[#4285f4]/40 bg-[#4285f4]/14 px-2 py-0.5 text-[11px] font-semibold text-[#8ab4f8] whitespace-nowrap">
                                        Active
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-xs text-zinc-400">
                                    {m.id} · {m.oversLimit} overs
                                  </p>
                                </div>
                                <span
                                  className={cn(
                                    'inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
                                    status.badgeClass,
                                  )}
                                >
                                  {status.label}
                                </span>
                              </div>

                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 text-xs tabular-nums">
                                  <span className="font-semibold text-zinc-100">{scoreText}</span>
                                  <span className="inline-flex items-center gap-1 text-zinc-400">
                                    <Eye className="h-3.5 w-3.5" />
                                    {formatViewerCount(viewers)}
                                  </span>
                                </div>
                                {!status.isCompleted && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={busyMatchId === m.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleToggleMatchPause(m);
                                    }}
                                  >
                                    {status.isPaused ? (
                                      <>
                                        <Play className="h-3.5 w-3.5 text-[#4285f4]" />
                                        Resume
                                      </>
                                    ) : (
                                      <>
                                        <Pause className="h-3.5 w-3.5 text-[#f59e0b]" />
                                        Pause
                                      </>
                                    )}
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop / Tablet Table */}
                      <div className="hidden md:block">
                        <Table>
                          <TableHeader>
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="min-w-[260px]">Match</TableHead>
                              <TableHead className="w-[130px]">Status</TableHead>
                              <TableHead className="w-[160px]">Score</TableHead>
                              <TableHead className="text-right w-[110px]">Viewers</TableHead>
                              <TableHead className="text-right w-[130px]">Actions</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {matches.map((m) => {
                              const isCurrent = m.id === matchId;
                              const rowScorecard = isCurrent
                                ? scorecard ?? m.scorecard
                                : m.scorecard;
                              const display = getMatchTeamDisplay(m, rowScorecard);
                              const status = getAdminMatchStatus(m, rowScorecard);
                              const viewers = viewerCountsByMatch[m.id] ?? m.viewerCount ?? 0;

                              const openInMatchDeck = () => {
                                onSelectMatch(m.id);
                                setSection('match');
                              };

                              return (
                                <TableRow
                                  key={m.id}
                                  role="button"
                                  tabIndex={0}
                                  onClick={openInMatchDeck}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      openInMatchDeck();
                                    }
                                  }}
                                  aria-label={`Open ${m.title} in Match Deck`}
                                  className={cn(
                                    'cursor-pointer transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[#4285f4]/60',
                                    isCurrent && 'bg-[#4285f4]/[0.08] hover:bg-[#4285f4]/[0.12]',
                                  )}
                                >
                                  <TableCell
                                    className={cn(
                                      isCurrent && 'border-l-2 border-l-[#4285f4]',
                                    )}
                                  >
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-[13px] font-semibold text-white">
                                        {m.title}
                                      </span>
                                      {isCurrent && (
                                        <span className="rounded-md border border-[#4285f4]/40 bg-[#4285f4]/14 px-2 py-0.5 text-[11px] font-semibold text-[#8ab4f8] whitespace-nowrap">
                                          Active
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-xs text-zinc-400">
                                      {m.id} · {m.oversLimit} overs
                                    </p>
                                  </TableCell>
                                  <TableCell>
                                    <span
                                      className={cn(
                                        'inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
                                        status.badgeClass,
                                      )}
                                    >
                                      {status.label}
                                    </span>
                                  </TableCell>
                                  <TableCell className="text-[13px] font-medium text-zinc-100 tabular-nums">
                                    {isCurrent && scorecard
                                      ? `${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})`
                                      : display.teamAScore
                                        ? `${display.teamAScore} ${display.teamAOvers ?? ''}`.trim()
                                        : '—'}
                                  </TableCell>
                                  <TableCell className="text-right text-[13px] text-zinc-200 tabular-nums">
                                    {formatViewerCount(viewers)}
                                  </TableCell>
                                  <TableCell
                                    className="text-right"
                                    onClick={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => e.stopPropagation()}
                                  >
                                    {!status.isCompleted ? (
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={busyMatchId === m.id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleToggleMatchPause(m);
                                        }}
                                      >
                                        {status.isPaused ? (
                                          <>
                                            <Play className="h-3.5 w-3.5 text-[#4285f4]" />
                                            Resume
                                          </>
                                        ) : (
                                          <>
                                            <Pause className="h-3.5 w-3.5 text-[#f59e0b]" />
                                            Pause
                                          </>
                                        )}
                                      </Button>
                                    ) : (
                                      <span className="text-xs text-zinc-500">—</span>
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </>
                  )}
                </section>
              </div>
            )}

            {section === 'match' && (
              <MatchControlsTab
                matches={matches}
                matchId={matchId}
                token={token}
                scorecard={scorecard}
                statusLabel={statusPillLabel}
                cooldownSec={effectiveCooldown}
                onSelectMatch={onSelectMatch}
                onCooldownChanged={(next) => setCooldownOverride(next)}
                onMatchCreated={onMatchCreated}
                onMatchStateChanged={onMatchesChanged}
              />
            )}

            {section === 'moderation' && (
              <ModerationTab
                matchId={matchId}
                token={token}
                currentUserId={user.id}
                chatMessages={chatMessages}
                appeals={appeals}
                bannedUsers={bannedUsers}
                loadingSharedState={loadingModState}
                onRefreshModerationState={refreshModerationState}
                onMessageDeleted={onMessageDeleted}
              />
            )}

            {section === 'users' && (
              <AdminsUsersTab
                matchId={matchId}
                token={token}
                currentUserId={user.id}
                bannedUsers={bannedUsers}
                loadingBanned={loadingModState}
                onRefreshModerationState={refreshModerationState}
              />
            )}

            {section === 'copilot' && (
              <AdminCopilotTab token={token} matchId={matchId} matches={matches} />
            )}

            {section === 'system' && <ObservabilityTab token={token} />}
          </div>
        </main>
      </div>
    </div>
  );
}
