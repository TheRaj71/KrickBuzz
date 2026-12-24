import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  Bell,
  Eye,
  LayoutGrid,
  LogIn,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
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

const SIDEBAR_STORAGE_KEY = 'krikbuzz_viewer_sidebar_collapsed';

const IN_MATCH_TABS: ReadonlySet<TabKey> = new Set([
  'info',
  'live',
  'scorecard',
  'squads',
  'overs',
  'graphs',
  'highlights',
  'predict',
  'chat',
]);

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

function loadSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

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
  const [collapsed, setCollapsed] = useState<boolean>(loadSidebarCollapsed);
  const [focusSearchAfterExpand, setFocusSearchAfterExpand] = useState(false);
  const internalRef = useRef<HTMLInputElement | null>(null);
  const inputRef = searchInputRef ?? internalRef;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (!collapsed && focusSearchAfterExpand) {
      setFocusSearchAfterExpand(false);
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [collapsed, focusSearchAfterExpand, inputRef]);

  const handleSearchButtonClick = () => {
    setCollapsed(false);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, '0');
    } catch {
      // ignore storage errors
    }
    setFocusSearchAfterExpand(true);
  };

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

  const isMatchCentreActive = IN_MATCH_TABS.has(activeTab);

  const renderMatchGroup = (title: string, items: MatchSummaryDTO[], isLiveGroup = false) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between px-2.5 pt-2 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            {title}
          </span>
          <span className="text-[11px] font-medium text-zinc-600 tabular-nums">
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
              onClick={() => {
                onSelectMatch(m.id);
                if (!IN_MATCH_TABS.has(activeTab)) {
                  onSelectTab('live');
                }
              }}
              className={cn(
                'flex w-full flex-col gap-1 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer',
                active
                  ? 'bg-[#1c222b] text-white border border-white/[0.08]'
                  : 'text-zinc-400 border border-transparent hover:bg-white/[0.04] hover:text-zinc-200',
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
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span className="truncate tabular-nums">
                  {view.teamAScore ?? view.teamBScore ?? (m.meta?.startTimeIst ?? 'Preview')}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                  <Eye className="h-3 w-3" />
                  {formatViewerCount(viewers)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const navItemClass = (active: boolean) =>
    cn(
      'relative flex w-full items-center rounded-xl transition-colors cursor-pointer',
      collapsed ? 'h-10 justify-center px-0' : 'gap-2.5 px-3 py-2 text-left',
      active
        ? 'bg-[#4285f4]/16 text-white border border-[#4285f4]/35'
        : 'text-zinc-400 border border-transparent hover:bg-white/[0.05] hover:text-zinc-100',
    );

  return (
    <aside
      className={cn(
        'hidden lg:flex shrink-0 flex-col border-r border-white/[0.08] bg-[#0b0e13]/95 backdrop-blur-xl h-dvh sticky top-0 transition-[width] duration-200',
        collapsed ? 'w-[64px]' : 'w-[240px]',
      )}
    >
      {/* Brand Header + Collapse Toggle */}
      <div
        className={cn(
          'flex shrink-0 border-b border-white/[0.08]',
          collapsed
            ? 'flex-col items-center gap-2 py-3 px-2'
            : 'h-16 items-center justify-between px-3.5',
        )}
      >
        {collapsed ? (
          <KrikbuzzLogo size={24} />
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            <KrikbuzzLogo size={26} />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold tracking-tight text-white">
                Krikbuzz Live
              </p>
              <p className="truncate text-[11px] text-zinc-500">Match Centre</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#161b22] text-zinc-300 hover:border-white/[0.20] hover:text-white transition-colors cursor-pointer"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Match Search */}
      <div className={cn('shrink-0', collapsed ? 'px-2.5 pt-3 pb-1' : 'px-3 pt-3 pb-2')}>
        {collapsed ? (
          <button
            type="button"
            onClick={handleSearchButtonClick}
            aria-label="Search matches"
            title="Search matches (Ctrl+K)"
            className="flex h-10 w-full items-center justify-center rounded-xl border border-white/[0.08] bg-[#11141a] text-zinc-400 hover:border-white/[0.20] hover:text-white transition-colors cursor-pointer"
          >
            <Search className="h-4 w-4" />
          </button>
        ) : (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
            <input
              ref={inputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search matches..."
              aria-label="Search matches"
              className="w-full rounded-xl border border-white/[0.08] bg-[#11141a] py-1.5 pl-8 pr-11 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/[0.22] focus:outline-none"
            />
            <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-white/[0.10] bg-[#1c222b] px-1.5 py-0.5 text-[11px] font-medium leading-none text-zinc-400">
              ⌘K
            </kbd>
          </div>
        )}
      </div>

      {/* Scrollable App-level Navigation & Match Groups */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-4">
        <nav aria-label="App navigation" className="space-y-1">
          <button
            type="button"
            onClick={() => {
              if (!isMatchCentreActive) onSelectTab('live');
            }}
            aria-current={isMatchCentreActive ? 'page' : undefined}
            aria-label="Match Centre"
            title={collapsed ? 'Match Centre' : undefined}
            className={navItemClass(isMatchCentreActive)}
          >
            <LayoutGrid
              className={cn(
                'h-4 w-4 shrink-0',
                isMatchCentreActive ? 'text-[#8ab4f8]' : 'text-zinc-400',
              )}
            />
            {!collapsed && (
              <span className="flex-1 truncate text-[13px] font-medium">Match Centre</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('news')}
            aria-current={activeTab === 'news' ? 'page' : undefined}
            aria-label="Cricket News"
            title={collapsed ? 'Cricket News' : undefined}
            className={navItemClass(activeTab === 'news')}
          >
            <Newspaper
              className={cn(
                'h-4 w-4 shrink-0',
                activeTab === 'news' ? 'text-[#8ab4f8]' : 'text-zinc-400',
              )}
            />
            {!collapsed && (
              <span className="flex-1 truncate text-[13px] font-medium">Cricket News</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('ask')}
            aria-current={activeTab === 'ask' ? 'page' : undefined}
            aria-label="Ask AI"
            title={collapsed ? 'Ask AI' : undefined}
            className={navItemClass(activeTab === 'ask')}
          >
            <MatchMindIcon
              size={16}
              className={activeTab === 'ask' ? 'text-[#8ab4f8]' : 'text-zinc-400'}
            />
            {!collapsed && (
              <span className="flex-1 truncate text-[13px] font-medium">Ask AI</span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Notifications"
            title={
              collapsed
                ? `Notifications (${notificationsEnabled ? 'On' : 'Off'})`
                : undefined
            }
            className={cn(
              'relative flex w-full items-center rounded-xl border border-transparent text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100 transition-colors cursor-pointer',
              collapsed ? 'h-10 justify-center px-0' : 'justify-between gap-2 px-3 py-2',
            )}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Bell
                className={cn(
                  'h-4 w-4 shrink-0',
                  notificationsEnabled ? 'text-[#4285f4]' : 'text-zinc-400',
                )}
              />
              {!collapsed && (
                <span className="truncate text-[13px] font-medium">Notifications</span>
              )}
            </span>
            {!collapsed && (
              <span
                className={cn(
                  'rounded-full border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide leading-none',
                  notificationsEnabled
                    ? 'border-[#4285f4]/35 bg-[#4285f4]/15 text-[#8ab4f8]'
                    : 'border-white/[0.10] bg-white/[0.04] text-zinc-500',
                )}
              >
                {notificationsEnabled ? 'On' : 'Off'}
              </span>
            )}
            {collapsed && notificationsEnabled && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#4285f4]" />
            )}
          </button>

          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              aria-current={activeTab === 'admin' ? 'page' : undefined}
              aria-label="Admin Console"
              title={collapsed ? 'Admin Console' : undefined}
              className={cn(
                'relative flex w-full items-center rounded-xl transition-colors cursor-pointer',
                collapsed ? 'h-10 justify-center px-0' : 'gap-2.5 px-3 py-2 text-left',
                activeTab === 'admin'
                  ? 'bg-[#f59e0b]/18 text-[#fcd34d] border border-[#f59e0b]/40'
                  : 'text-[#f59e0b]/90 border border-transparent hover:bg-[#f59e0b]/10',
              )}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {!collapsed && (
                <span className="flex-1 truncate text-[13px] font-medium">Admin Console</span>
              )}
            </button>
          )}
        </nav>

        {!collapsed && (
          <div className="border-t border-white/[0.06] pt-2 space-y-2">
            {renderMatchGroup('Live', liveMatches, true)}
            {renderMatchGroup('Upcoming', upcomingMatches)}
            {renderMatchGroup('Results', completedMatches)}
            {filteredMatches.length === 0 && (
              <p className="px-2.5 py-3 text-xs text-zinc-500">
                No matches match "{searchQuery}".
              </p>
            )}
          </div>
        )}
      </div>

      {/* User Footer */}
      <div className="border-t border-white/[0.08] p-2.5">
        {user ? (
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={user.name}
            title={collapsed ? `${user.name} · Settings` : undefined}
            className={cn(
              'flex w-full items-center rounded-xl border border-white/[0.06] bg-[#11141a] hover:border-white/[0.18] transition-colors cursor-pointer',
              collapsed ? 'justify-center p-1.5' : 'gap-2.5 p-2 text-left',
            )}
          >
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-zinc-100">{user.name}</p>
                <p className="truncate text-[11px] text-zinc-500">
                  {user.role === 'admin' ? 'Admin · Settings' : 'Profile & Settings'}
                </p>
              </div>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            aria-label="Sign In"
            title={collapsed ? 'Sign In' : undefined}
            className={cn(
              'flex w-full items-center justify-center rounded-xl bg-white text-xs font-semibold text-[#090b0f] hover:bg-zinc-200 transition-colors cursor-pointer',
              collapsed ? 'h-10 px-0' : 'gap-2 py-2',
            )}
          >
            <LogIn className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span>Sign In</span>}
          </button>
        )}
      </div>
    </aside>
  );
}
