import { useRef, type RefObject } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Eye,
  Info,
  ListOrdered,
  LogIn,
  MessageSquare,
  Newspaper,
  Search,
  ShieldCheck,
  Target,
  Users,
  Radio,
  LineChart,
} from 'lucide-react';
import type { MatchSummaryDTO, UserDTO } from '@krikbuzz/shared';
import { KrikbuzzLogo, MatchMindIcon } from '@/components/BrandIcons';
import { TeamFlag } from '@/components/TeamFlag';
import { UserAvatar } from '@/components/UserAvatar';
import { LivePulseDot } from '@/components/cricket/AnimatedCricketIcons';
import { cn } from '@/lib/utils';
import {
  formatViewerCount,
  getMatchTeamDisplay,
  type TabKey,
} from '@/lib/formatters';

interface DesktopSidebarProps {
  matches: MatchSummaryDTO[];
  activeMatchId: string;
  activeTab: TabKey;
  viewerCountsByMatch: Record<string, number>;
  searchQuery: string;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  user: UserDTO | null;
  notificationsEnabled: boolean;
  onSearchChange: (q: string) => void;
  onSelectMatch: (matchId: string) => void;
  onSelectTab: (tab: TabKey) => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

const PRIMARY_NAV: Array<{ key: TabKey; label: string; icon: typeof Radio }> = [
  { key: 'live', label: 'Live Commentary', icon: Radio },
  { key: 'scorecard', label: 'Scorecard', icon: ListOrdered },
  { key: 'info', label: 'Match Info', icon: Info },
  { key: 'squads', label: 'Squads', icon: Users },
  { key: 'overs', label: 'Overs', icon: Activity },
  { key: 'graphs', label: 'Analytics', icon: LineChart },
  { key: 'highlights', label: 'AI Highlights', icon: BarChart3 },
  { key: 'predict', label: 'Predictions', icon: Target },
  { key: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { key: 'news', label: 'Cricket News', icon: Newspaper },
  { key: 'ask', label: 'Ask Match AI', icon: MatchMindIcon as unknown as typeof Radio },
];

export function DesktopSidebar({
  matches,
  activeMatchId,
  activeTab,
  viewerCountsByMatch,
  searchQuery,
  searchInputRef,
  user,
  notificationsEnabled,
  onSearchChange,
  onSelectMatch,
  onSelectTab,
  onOpenNotifications,
  onOpenProfile,
  onOpenAuth,
}: DesktopSidebarProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const inputRef = searchInputRef ?? internalRef;

  const q = searchQuery.trim().toLowerCase();
  const filteredMatches = q
    ? matches.filter((m) =>
        `${m.title} ${m.teamA} ${m.teamB} ${m.meta?.series ?? ''} ${m.meta?.venue ?? ''}`
          .toLowerCase()
          .includes(q),
      )
    : matches;

  const liveMatches = filteredMatches.filter((m) => {
    const s = getMatchTeamDisplay(m).fixtureState;
    return s === 'live' || s === 'innings_break';
  });
  const upcomingMatches = filteredMatches.filter(
    (m) => getMatchTeamDisplay(m).fixtureState === 'upcoming',
  );
  const completedMatches = filteredMatches.filter(
    (m) => getMatchTeamDisplay(m).fixtureState === 'completed',
  );

  const renderMatchGroup = (title: string, items: MatchSummaryDTO[], isLiveGroup = false) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between px-2.5 pt-2 pb-1">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            {title}
          </span>
          <span className="text-[10px] font-medium text-zinc-600 tabular-nums">
            {items.length}
          </span>
        </div>
        {items.map((m) => {
          const active = m.id === activeMatchId;
          const view = getMatchTeamDisplay(m);
          const viewers = viewerCountsByMatch[m.id] ?? m.viewerCount ?? 0;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMatch(m.id)}
              className={cn(
                'flex w-full flex-col gap-1 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                active
                  ? 'bg-[#1c222b] text-white'
                  : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <TeamFlag team={m.teamA} code={m.meta?.teamACode} size="xs" />
                  <span className="truncate text-xs font-medium tracking-tight">
                    {m.meta?.teamACode ?? m.teamA.slice(0, 3).toUpperCase()}
                    <span className="mx-1 text-zinc-600">v</span>
                    {m.meta?.teamBCode ?? m.teamB.slice(0, 3).toUpperCase()}
                  </span>
                  <TeamFlag team={m.teamB} code={m.meta?.teamBCode} size="xs" />
                </div>
                {isLiveGroup && <LivePulseDot active tone="live" />}
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500">
                <span className="truncate tabular-nums">
                  {view.teamAScore ?? view.teamBScore ?? (m.meta?.startTimeIst ?? 'Preview')}
                </span>
                <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
                  <Eye className="h-2.5 w-2.5" />
                  {formatViewerCount(viewers)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <aside className="hidden lg:flex w-[264px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0b0e13]/95 backdrop-blur-xl h-dvh sticky top-0">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-2.5 min-w-0">
          <KrikbuzzLogo size={26} />
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-white truncate">
              Krikbuzz Live
            </p>
            <p className="text-[10px] text-zinc-500 truncate">Match Centre</p>
          </div>
        </div>
        <span className="rounded-md border border-white/[0.08] bg-[#161b22] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
          Live
        </span>
      </div>

      {/* Match filter search */}
      <div className="px-3 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
          <input
            ref={inputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter matches..."
            aria-label="Filter matches"
            className="w-full rounded-xl border border-white/[0.08] bg-[#11141a] py-1.5 pl-8 pr-11 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/[0.22] focus:outline-none"
          />
          <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/[0.10] bg-[#1c222b] px-1.5 py-0.5 text-[9px] font-medium text-zinc-400">
            ⌘K
          </kbd>
        </div>
      </div>

      {/* Scrollable Navigation & Match Groups */}
      <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-4">
        <nav aria-label="Workspace sections" className="space-y-0.5">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectTab(item.key)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-[#1c222b] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200',
                )}
              >
                <Icon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    active ? 'text-[#4285f4]' : 'text-zinc-500',
                  )}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenNotifications}
            className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Bell className={cn('h-3.5 w-3.5 shrink-0', notificationsEnabled ? 'text-[#4285f4]' : 'text-zinc-500')} />
              <span className="truncate">Notifications</span>
            </span>
            <span
              className={cn(
                'rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider',
                notificationsEnabled
                  ? 'border-[#4285f4]/35 bg-[#4285f4]/15 text-[#8ab4f8]'
                  : 'border-white/[0.10] bg-white/[0.04] text-zinc-500',
              )}
            >
              {notificationsEnabled ? 'On' : 'Off'}
            </span>
          </button>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                activeTab === 'admin'
                  ? 'bg-[#f59e0b]/15 text-[#fcd34d]'
                  : 'text-[#f59e0b]/90 hover:bg-[#f59e0b]/10',
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Admin Centre</span>
            </button>
          )}
        </nav>

        <div className="border-t border-white/[0.06] pt-2 space-y-2">
          {renderMatchGroup('Live', liveMatches, true)}
          {renderMatchGroup('Upcoming', upcomingMatches)}
          {renderMatchGroup('Results', completedMatches)}
          {filteredMatches.length === 0 && (
            <p className="px-2.5 py-3 text-[11px] text-zinc-500">
              No matches match "{searchQuery}".
            </p>
          )}
        </div>
      </div>

      {/* User Footer */}
      <div className="border-t border-white/[0.08] p-3">
        {user ? (
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex w-full items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#11141a] p-2 text-left hover:border-white/[0.18] transition-colors cursor-pointer"
          >
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-zinc-100">{user.name}</p>
              <p className="truncate text-[10px] text-zinc-500">
                {user.role === 'admin' ? 'Admin · Settings' : 'Profile & Settings'}
              </p>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2 text-xs font-semibold text-[#090b0f] hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </button>
        )}
      </div>
    </aside>
  );
}
