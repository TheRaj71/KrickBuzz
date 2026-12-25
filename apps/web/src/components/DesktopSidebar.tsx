import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bell,
  Info,
  LineChart,
  ListOrdered,
  LogIn,
  MessageSquare,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import type { UserDTO } from '@krikbuzz/shared';
import { KrikbuzzLogo, MatchMindIcon } from '@/components/BrandIcons';
import { UserAvatar } from '@/components/UserAvatar';
import { snappySpring } from '@/components/cricket/motion';
import { cn } from '@/lib/utils';
import type { TabKey } from '@/lib/formatters';

const SIDEBAR_STORAGE_KEY = 'krikbuzz_viewer_sidebar_collapsed';

const MATCH_NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Radio }> = [
  { key: 'live', label: 'Live Commentary', icon: Radio },
  { key: 'scorecard', label: 'Scorecard', icon: ListOrdered },
  { key: 'info', label: 'Match Info', icon: Info },
  { key: 'squads', label: 'Squads', icon: Users },
  { key: 'overs', label: 'Overs', icon: Activity },
  { key: 'graphs', label: 'Graphs', icon: LineChart },
  { key: 'highlights', label: 'Highlights', icon: BarChart3 },
  { key: 'predict', label: 'Predict', icon: Target },
  { key: 'chat', label: 'Fan Chat', icon: MessageSquare },
];

interface DesktopSidebarProps {
  activeTab: TabKey;
  user: UserDTO | null;
  notificationsEnabled: boolean;
  onSelectTab: (tab: TabKey) => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
}

function loadSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function DesktopSidebar({
  activeTab,
  user,
  notificationsEnabled,
  onSelectTab,
  onOpenNotifications,
  onOpenProfile,
  onOpenAuth,
}: DesktopSidebarProps) {
  const [collapsed, setCollapsed] = useState<boolean>(loadSidebarCollapsed);

  const isMac =
    typeof navigator !== 'undefined' &&
    /mac/i.test(navigator.platform || navigator.userAgent);
  const shortcutLabel = isMac ? '⌘B' : 'Ctrl+B';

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

  // Cmd+B / Ctrl+B collapses/expands viewer sidebar (skip on admin tab and text inputs)
  useEffect(() => {
    if (activeTab === 'admin') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== 'b') return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName.toLowerCase();
        if (
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          target.isContentEditable ||
          target.getAttribute('contenteditable') === 'true'
        ) {
          return;
        }
      }
      e.preventDefault();
      toggleCollapsed();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, toggleCollapsed]);

  const navItemClass = (active: boolean) =>
    cn(
      'group relative flex w-full items-center rounded-xl transition-colors cursor-pointer',
      collapsed ? 'h-10 justify-center px-0' : 'gap-2.5 px-3 py-2 text-left',
      active
        ? 'bg-[#4285f4]/14 text-white border border-[#4285f4]/30'
        : 'text-zinc-400 border border-transparent hover:bg-white/[0.05] hover:text-zinc-100',
    );

  const renderBranchMarker = () => (
    <motion.span
      layoutId="viewer-nav-branch"
      transition={snappySpring}
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[#4285f4]',
        collapsed ? 'left-0' : '-left-[9px]',
      )}
    />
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
          aria-keyshortcuts={isMac ? 'Meta+B' : 'Control+B'}
          title={
            collapsed
              ? `Expand sidebar (${shortcutLabel})`
              : `Collapse sidebar (${shortcutLabel})`
          }
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#161b22] text-zinc-300 hover:border-white/[0.20] hover:text-white transition-colors cursor-pointer"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Scrollable Match & App Navigation */}
      <div
        data-lenis-prevent
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-thin px-2.5 pt-3 pb-6 space-y-4"
      >
        <nav aria-label="Match views" className="space-y-1">
          {!collapsed && (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Match
            </p>
          )}
          <div
            className={cn(
              'space-y-1',
              !collapsed && 'ml-2 border-l border-white/[0.08] pl-2',
            )}
          >
            {MATCH_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectTab(item.key)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  title={collapsed ? item.label : undefined}
                  className={navItemClass(active)}
                >
                  {active && renderBranchMarker()}
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition-colors',
                      active ? 'text-[#8ab4f8]' : 'text-zinc-400 group-hover:text-zinc-200',
                    )}
                  />
                  {!collapsed && (
                    <span className="flex-1 truncate text-[13px] font-medium">{item.label}</span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <nav aria-label="App navigation" className="space-y-1 border-t border-white/[0.06] pt-3">
          {!collapsed && (
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              More
            </p>
          )}

          <div
            className={cn(
              'space-y-1',
              !collapsed && 'ml-2 border-l border-white/[0.08] pl-2',
            )}
          >
            <button
              type="button"
              onClick={() => onSelectTab('news')}
              aria-current={activeTab === 'news' ? 'page' : undefined}
              aria-label="Cricket News"
              title={collapsed ? 'Cricket News' : undefined}
              className={navItemClass(activeTab === 'news')}
            >
              {activeTab === 'news' && renderBranchMarker()}
              <Newspaper
                className={cn(
                  'h-4 w-4 shrink-0 transition-colors',
                  activeTab === 'news'
                    ? 'text-[#8ab4f8]'
                    : 'text-zinc-400 group-hover:text-zinc-200',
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
              {activeTab === 'ask' && renderBranchMarker()}
              <MatchMindIcon
                size={16}
                className={cn(
                  'transition-colors',
                  activeTab === 'ask'
                    ? 'text-[#8ab4f8]'
                    : 'text-zinc-400 group-hover:text-zinc-200',
                )}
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
                'group relative flex w-full items-center rounded-xl border border-transparent text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100 transition-colors cursor-pointer',
                collapsed ? 'h-10 justify-center px-0' : 'justify-between gap-2 px-3 py-2',
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Bell
                  className={cn(
                    'h-4 w-4 shrink-0 transition-colors',
                    notificationsEnabled
                      ? 'text-[#4285f4]'
                      : 'text-zinc-400 group-hover:text-zinc-200',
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
          </div>
        </nav>
      </div>

      {/* User Footer */}
      <div className="shrink-0 border-t border-white/[0.08] p-2.5">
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
            <UserAvatar name={user.name} avatarUrl={user.avatarUrl} role={user.role} size="sm" />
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
