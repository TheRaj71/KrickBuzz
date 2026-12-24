import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Info,
  LineChart,
  ListOrdered,
  MessageSquare,
  Newspaper,
  Radio,
  Target,
  Users,
  X,
} from 'lucide-react';
import type {
  BallDTO,
  MatchFactSheetDTO,
  MatchInfoDTO,
  MatchSummaryDTO,
  UserDTO,
} from '@krikbuzz/shared';
import { api } from '@/lib/api';
import { clearStoredAuth, loadStoredAuth, saveStoredAuth } from '@/lib/offline';
import { useMatchStream } from '@/lib/useMatchStream';
import {
  getNotificationPermission,
  loadNotificationPrefs,
  loadPromptDismissed,
  loadWicketAlertsPreference,
  saveNotificationPrefs,
  savePromptDismissed,
  saveWicketAlertsPreference,
  showLiveNotification,
  subscribeToWicketPush,
  type NotificationPreferences,
} from '@/lib/push';
import { MatchMindIcon } from '@/components/BrandIcons';
import { NewsTab } from '@/components/NewsTab';
import { NotificationSettingsModal } from '@/components/NotificationSettingsModal';
import { ProfileSettingsModal } from '@/components/ProfileSettingsModal';
import {
  getMatchTeamDisplay,
  type TabKey,
} from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { DesktopSidebar } from '@/components/DesktopSidebar';
import { MatchStrip } from '@/components/MatchStrip';
import { ScoreHeader } from '@/components/ScoreHeader';
import { LiveFeed } from '@/components/LiveFeed';
import { MatchInfoTab } from '@/components/MatchInfoTab';
import { ScorecardTab } from '@/components/ScorecardTab';
import { SquadsTab } from '@/components/SquadsTab';
import { OversTab } from '@/components/OversTab';
import { GraphsTab } from '@/components/GraphsTab';
import { InningsHighlights } from '@/components/InningsHighlights';
import { PredictRank } from '@/components/PredictRank';
import { FanChat } from '@/components/FanChat';
import { AskMatch } from '@/components/AskMatch';
import { AuthModal } from '@/components/AuthModal';
import { AdminPanel } from '@/components/AdminPanel';
import { BottomNav } from '@/components/BottomNav';
import { RightRail } from '@/components/RightRail';
import {
  MatchEventOverlay,
  type MatchEvent,
} from '@/components/cricket/EventOverlay';

const MATCH_TABS: Array<{ key: TabKey; label: string; icon: typeof Radio }> = [
  { key: 'info', label: 'Info', icon: Info },
  { key: 'live', label: 'Live', icon: Radio },
  { key: 'scorecard', label: 'Scorecard', icon: ListOrdered },
  { key: 'squads', label: 'Squads', icon: Users },
  { key: 'overs', label: 'Overs', icon: Activity },
  { key: 'graphs', label: 'Graphs', icon: LineChart },
  { key: 'highlights', label: 'Highlights', icon: BarChart3 },
  { key: 'predict', label: 'Predict', icon: Target },
  { key: 'chat', label: 'Chat', icon: MessageSquare },
];

const MOBILE_APP_TABS: Array<{ key: TabKey; label: string; icon: typeof Radio }> = [
  { key: 'news', label: 'News', icon: Newspaper },
  { key: 'ask', label: 'Ask AI', icon: MatchMindIcon as unknown as typeof Radio },
];

export default function App() {
  const [matches, setMatches] = useState<MatchSummaryDTO[]>([]);
  const [viewerCountsByMatch, setViewerCountsByMatch] = useState<Record<string, number>>({});
  const [matchId, setMatchId] = useState('demo');
  const [tab, setTab] = useState<TabKey>('live');
  const [searchQuery, setSearchQuery] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(() => loadWicketAlertsPreference());
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPrefs(),
  );
  const [notifSettingsOpen, setNotifSettingsOpen] = useState(false);
  const [profileSettingsOpen, setProfileSettingsOpen] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(() => loadPromptDismissed());

  const [matchInfo, setMatchInfo] = useState<MatchInfoDTO | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [factSheet, setFactSheet] = useState<MatchFactSheetDTO | null>(null);
  const [loadingScorecard, setLoadingScorecard] = useState(false);
  const [fullBalls, setFullBalls] = useState<BallDTO[]>([]);
  const [activeEvent, setActiveEvent] = useState<MatchEvent | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const lastSeenEventSeqRef = useRef<{ matchId: string; cycle: number; seq: number } | null>(null);

  const [auth, setAuth] = useState<{ token: string; user: UserDTO } | null>(() =>
    loadStoredAuth<UserDTO>(),
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  }, []);

  const updateBanState = useCallback((isChatBanned: boolean, reason?: string) => {
    setAuth((prev) => {
      if (!prev) return prev;
      const updatedUser: UserDTO = {
        ...prev.user,
        isChatBanned,
        chatBannedReason: isChatBanned ? (reason ?? prev.user.chatBannedReason ?? null) : null,
      };
      saveStoredAuth(prev.token, updatedUser);
      return { ...prev, user: updatedUser };
    });
  }, []);

  const handleWsBanUpdate = useCallback(
    (isChatBanned: boolean) => {
      updateBanState(isChatBanned);
      showToast(
        isChatBanned ? 'Your chat access has been restricted.' : 'Your chat access was restored.',
      );
    },
    [updateBanState, showToast],
  );

  const stream = useMatchStream(matchId, {
    currentUserId: auth?.user.id,
    onUserBanUpdated: handleWsBanUpdate,
    onMatchStarted: ({ matchId: startedId, title }) => {
      if (pushEnabled && notifPrefs.newMatches) {
        void showLiveNotification({
          title: 'Match Started Live',
          body: `${title} is now live — tap to follow ball by ball.`,
          matchId: startedId,
          tag: `match-started-${startedId}`,
        });
      }
      showToast(`${title} just started live!`);
    },
  });

  // Cmd/Ctrl+K focuses match filter input on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync active match's live WS viewer count into match switcher map
  useEffect(() => {
    setViewerCountsByMatch((prev) => {
      if (prev[matchId] === stream.viewerCount) return prev;
      return { ...prev, [matchId]: stream.viewerCount };
    });
  }, [matchId, stream.viewerCount]);

  // Handle OAuth redirect code exchange & initial URL matchId
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthCode = params.get('oauthCode');
    const authError = params.get('authError');
    const urlMatchId = params.get('matchId');

    if (urlMatchId) setMatchId(urlMatchId);

    if (authError) {
      showToast(`Sign-in error: ${authError.replace(/_/g, ' ')}`);
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (oauthCode) {
      window.history.replaceState({}, '', window.location.pathname);
      api
        .oauthExchange(oauthCode)
        .then((res) => {
          setAuth({ token: res.token, user: res.user });
          saveStoredAuth(res.token, res.user);
          showToast(`Signed in as ${res.user.name}`);
        })
        .catch(() => showToast('OAuth sign-in expired. Please try again.'));
    }
  }, [showToast]);

  // Quietly verify stored auth token
  useEffect(() => {
    if (!auth?.token) return;
    api
      .me(auth.token)
      .then((res) => {
        setAuth((prev) => (prev ? { ...prev, user: res.user } : null));
        saveStoredAuth(auth.token, res.user);
      })
      .catch(() => {
        setAuth(null);
        clearStoredAuth();
      });
  }, []);

  // Load match list & initial viewer counts
  const refreshMatches = useCallback(() => {
    api
      .listMatches()
      .then((res) => {
        setMatches(res.matches);
        setViewerCountsByMatch((prev) => {
          const next = { ...prev };
          for (const m of res.matches) {
            if (m.id !== matchId || next[m.id] === undefined) {
              next[m.id] = Math.max(0, m.viewerCount ?? m.scorecard.viewerCount ?? 0);
            }
          }
          return next;
        });
      })
      .catch(() => {});
  }, [matchId]);

  useEffect(() => {
    refreshMatches();
  }, [refreshMatches]);

  const currentMatch = useMemo(
    () => matches.find((m) => m.id === matchId) ?? null,
    [matches, matchId],
  );

  // Hydrate match info & full ball list for complete scorecards / graphs / overs
  useEffect(() => {
    let cancelled = false;
    setLoadingInfo(true);
    setMatchInfo(currentMatch?.meta ?? null);

    api
      .getMatchInfo(matchId)
      .then((res) => {
        if (!cancelled) setMatchInfo(res.info);
      })
      .catch(() => {
        // fallback to match.meta
      })
      .finally(() => {
        if (!cancelled) setLoadingInfo(false);
      });

    api
      .getBalls(matchId, 0)
      .then((res) => {
        if (!cancelled) setFullBalls(res.balls);
      })
      .catch(() => {
        if (!cancelled) setFullBalls([]);
      });

    return () => {
      cancelled = true;
    };
  }, [matchId]);

  // Refresh scorecard fact sheet when match changes or new deliveries arrive
  const currentSeq = stream.scorecard?.lastSeq ?? 0;
  const currentCycle = stream.scorecard?.cycle ?? 1;

  useEffect(() => {
    let cancelled = false;
    setLoadingScorecard(true);
    api
      .getScorecard(matchId)
      .then((res) => {
        if (!cancelled) setFactSheet(res.factSheet);
      })
      .catch(() => {
        if (!cancelled) setFactSheet(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingScorecard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [matchId, currentCycle, currentSeq]);

  // Merge DB-loaded full ball history with live WS deliveries (fixes >160 ball ODI/T20 charts!)
  const mergedBalls = useMemo<BallDTO[]>(() => {
    if (fullBalls.length === 0) return stream.balls;
    const byKey = new Map<string, BallDTO>();
    for (const b of fullBalls) {
      if (b.matchId === matchId && b.cycle === currentCycle) {
        byKey.set(`${b.cycle}-${b.seq}`, b);
      }
    }
    for (const b of stream.balls) {
      if (b.matchId === matchId && b.cycle === currentCycle) {
        byKey.set(`${b.cycle}-${b.seq}`, b);
      }
    }
    return Array.from(byKey.values()).sort((a, b) => a.seq - b.seq);
  }, [fullBalls, stream.balls, matchId, currentCycle]);

  // Reset event tracker on match switch
  useEffect(() => {
    lastSeenEventSeqRef.current = null;
    setActiveEvent(null);
  }, [matchId]);

  // Trigger broadcast MatchEventOverlay only on fresh live balls
  useEffect(() => {
    const latest = stream.balls[stream.balls.length - 1];
    if (!latest || latest.matchId !== matchId) return;

    const prev = lastSeenEventSeqRef.current;
    if (!prev || prev.matchId !== matchId || prev.cycle !== latest.cycle) {
      lastSeenEventSeqRef.current = { matchId, cycle: latest.cycle, seq: latest.seq };
      return;
    }

    if (latest.seq <= prev.seq) return;
    lastSeenEventSeqRef.current = { matchId, cycle: latest.cycle, seq: latest.seq };

    if (latest.isWicket) {
      const dismissalText = latest.dismissedBatter
        ? `${latest.dismissedBatter}${latest.wicketKind ? ` (${latest.wicketKind.replace('_', ' ')})` : ''}`
        : `${latest.striker} out`;
      setActiveEvent({
        id: `${latest.cycle}-${latest.seq}-w`,
        kind: 'wicket',
        title: 'WICKET',
        subtitle: latest.dismissedBatter
          ? `${latest.dismissedBatter}${latest.wicketKind ? ` (${latest.wicketKind.replace('_', ' ')})` : ''}`
          : undefined,
        batter: latest.striker,
        bowler: latest.bowler,
      });

      if (pushEnabled && notifPrefs.wickets && stream.scorecard) {
        void showLiveNotification({
          title: `WICKET! ${stream.scorecard.battingTeam} ${stream.scorecard.runs}/${stream.scorecard.wickets}`,
          body: `${dismissalText} b ${latest.bowler} — Over ${latest.overLabel}`,
          matchId: latest.matchId,
          tag: `wicket-${latest.matchId}-${latest.cycle}-${latest.seq}`,
        });
      }
    } else if (latest.runsBatter === 6) {
      setActiveEvent({
        id: `${latest.cycle}-${latest.seq}-6`,
        kind: 'six',
        title: 'SIX',
        batter: latest.striker,
        bowler: latest.bowler,
        runs: 6,
      });
      if (pushEnabled && notifPrefs.boundaries && stream.scorecard) {
        void showLiveNotification({
          title: `SIX! ${stream.scorecard.battingTeam} ${stream.scorecard.runs}/${stream.scorecard.wickets}`,
          body: `${latest.striker} launches ${latest.bowler} for six (${latest.overLabel}).`,
          matchId: latest.matchId,
          tag: `six-${latest.matchId}-${latest.cycle}-${latest.seq}`,
        });
      }
    } else if (latest.runsBatter === 4) {
      setActiveEvent({
        id: `${latest.cycle}-${latest.seq}-4`,
        kind: 'four',
        title: 'FOUR',
        batter: latest.striker,
        bowler: latest.bowler,
        runs: 4,
      });
      if (pushEnabled && notifPrefs.boundaries && stream.scorecard) {
        void showLiveNotification({
          title: `FOUR! ${stream.scorecard.battingTeam} ${stream.scorecard.runs}/${stream.scorecard.wickets}`,
          body: `${latest.striker} finds the boundary off ${latest.bowler} (${latest.overLabel}).`,
          matchId: latest.matchId,
          tag: `four-${latest.matchId}-${latest.cycle}-${latest.seq}`,
        });
      }
    } else if (latest.extraType === 'no_ball') {
      setActiveEvent({
        id: `${latest.cycle}-${latest.seq}-nb`,
        kind: 'free_hit',
        title: 'FREE HIT',
        subtitle: 'No ball delivered — next ball is a free hit',
        batter: latest.striker,
        bowler: latest.bowler,
      });
      if (pushEnabled && notifPrefs.otherAlerts && stream.scorecard) {
        void showLiveNotification({
          title: `FREE HIT — ${stream.scorecard.battingTeam}`,
          body: `No ball by ${latest.bowler} to ${latest.striker} (${latest.overLabel}).`,
          matchId: latest.matchId,
          tag: `nb-${latest.matchId}-${latest.cycle}-${latest.seq}`,
        });
      }
    } else if (stream.scorecard?.status === 'innings_break') {
      setActiveEvent({
        id: `${latest.cycle}-${latest.seq}-ib`,
        kind: 'innings_break',
        title: 'INNINGS BREAK',
        subtitle: `Target ${(stream.scorecard.innings1?.runs ?? 0) + 1}`,
      });
      if (pushEnabled && notifPrefs.milestones) {
        void showLiveNotification({
          title: 'Innings Break',
          body: `${stream.scorecard.battingTeam} finished on ${stream.scorecard.runs}/${stream.scorecard.wickets}. Target ${(stream.scorecard.innings1?.runs ?? 0) + 1}.`,
          matchId: latest.matchId,
          tag: `ib-${latest.matchId}-${latest.cycle}`,
        });
      }
    } else if (latest.isLegal && latest.ballInOver === 6) {
      setActiveEvent({
        id: `${latest.cycle}-${latest.seq}-ov`,
        kind: 'over_complete',
        title: `OVER ${latest.over} COMPLETE`,
        subtitle: `${latest.bowler} finished over ${latest.over}`,
      });
    }
  }, [stream.balls, stream.scorecard, matchId, pushEnabled, notifPrefs]);

  const fixtureState = currentMatch
    ? getMatchTeamDisplay(currentMatch, stream.scorecard).fixtureState
    : (stream.scorecard?.status ?? 'live');
  const isUpcoming = fixtureState === 'upcoming';

  const handleToggleMasterPush = async () => {
    if (pushEnabled) {
      saveWicketAlertsPreference(false);
      setPushEnabled(false);
      showToast('Alerts paused');
      return;
    }
    try {
      const res = await subscribeToWicketPush(auth?.token);
      if (res.ok) {
        setPushEnabled(true);
        setPromptDismissed(true);
      }
      showToast(res.message);
    } catch {
      showToast('Failed to enable notifications.');
    }
  };

  const handleChangeNotifPref = (key: keyof NotificationPreferences, value: boolean) => {
    setNotifPrefs((prev) => {
      const next = { ...prev, [key]: value };
      saveNotificationPrefs(next);
      return next;
    });
  };

  const handleSendTestAlert = () => {
    void showLiveNotification({
      title: 'Krikbuzz Live Test Alert',
      body: 'Live Chrome & PWA notifications are working properly.',
      tag: `test-${Date.now()}`,
      matchId,
    });
    showToast('Test notification sent');
  };

  const handleOpenNotifSettings = () => {
    setNotifSettingsOpen(true);
  };

  const handleLogout = () => {
    setAuth(null);
    clearStoredAuth();
    if (tab === 'admin') setTab('live');
    showToast('Signed out');
  };

  const handleSelectMatch = (id: string) => {
    setMatchId(id);
    const chosen = matches.find((m) => m.id === id);
    if (chosen && getMatchTeamDisplay(chosen).fixtureState === 'upcoming' && tab === 'live') {
      setTab('info');
    }
  };

  const teamA = currentMatch?.teamA ?? stream.scorecard?.battingTeam ?? 'Team A';
  const teamB = currentMatch?.teamB ?? stream.scorecard?.bowlingTeam ?? 'Team B';

  if (tab === 'admin' && auth?.user.role === 'admin') {
    return (
      <>
        <AdminPanel
          matches={matches}
          matchId={matchId}
          viewerCountsByMatch={viewerCountsByMatch}
          user={auth.user}
          token={auth.token}
          scorecard={stream.scorecard}
          chatMessages={stream.chatMessages}
          chatCooldownSec={stream.chatCooldownSec}
          onSelectMatch={handleSelectMatch}
          onMessageDeleted={stream.removeChatLocal}
          onMatchCreated={(newId) => {
            refreshMatches();
            setMatchId(newId);
          }}
          onMatchesChanged={refreshMatches}
          onBackToLive={() => setTab('live')}
        />

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full border border-white/[0.14] bg-[#161b22] px-4 py-2 text-xs font-medium text-white shadow-2xl whitespace-nowrap"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-[#090b0f] canvas-dots text-zinc-100 flex">
      {/* Desktop Left Navigation Sidebar */}
      <DesktopSidebar
        matches={matches}
        activeMatchId={matchId}
        activeTab={tab}
        viewerCountsByMatch={viewerCountsByMatch}
        searchQuery={searchQuery}
        searchInputRef={searchInputRef}
        user={auth?.user ?? null}
        notificationsEnabled={pushEnabled}
        onSearchChange={setSearchQuery}
        onSelectMatch={handleSelectMatch}
        onSelectTab={setTab}
        onOpenNotifications={handleOpenNotifSettings}
        onOpenProfile={() => setProfileSettingsOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Horizontal Match Strip — mobile/tablet only (desktop uses left sidebar) */}
        <div className="lg:hidden">
          <MatchStrip
            matches={matches}
            activeMatchId={matchId}
            viewerCountsByMatch={viewerCountsByMatch}
            onSelectMatch={handleSelectMatch}
          />
        </div>

        {/* Workspace Grid */}
        <main className="flex-1 w-full px-3 pt-4 pb-28 lg:px-5 lg:pb-10">
          <div className="mx-auto max-w-[1440px] flex items-start gap-5">
            {/* Primary Match Centre Column */}
            <div className="flex-1 min-w-0 space-y-4">
              <ScoreHeader
                match={currentMatch}
                matchInfo={matchInfo}
                scorecard={stream.scorecard}
                balls={mergedBalls}
                viewerCount={stream.viewerCount}
                status={stream.status}
                lastSavedAt={stream.lastSavedAt}
                lastBallFlash={stream.lastBallFlash}
                user={auth?.user ?? null}
                onOpenProfile={() => setProfileSettingsOpen(true)}
                onOpenAuth={() => setAuthOpen(true)}
              />

              {stream.error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/12 px-4 py-2.5 text-xs text-[#fca5a5]"
                >
                  {stream.error}
                </div>
              )}

              {/* Cricbuzz-style Underline Tab Bar (in-match views only on desktop) */}
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.08]">
                <div className="min-w-0 flex-1 overflow-x-auto scrollbar-none">
                  <div
                    role="tablist"
                    aria-label="Match views"
                    className="flex items-center gap-1 min-w-max lg:min-w-0 lg:justify-between lg:gap-0 lg:flex-nowrap"
                  >
                    {MATCH_TABS.map((t) => {
                      const Icon = t.icon;
                      const active = tab === t.key;
                      const hideOnXl = (t.key === 'predict' || t.key === 'chat') && !active;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setTab(t.key)}
                          className={cn(
                            'relative inline-flex items-center gap-1 px-2 xl:px-1.5 2xl:gap-1.5 2xl:px-2.5 py-2.5 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0',
                            hideOnXl && 'xl:hidden',
                            active
                              ? 'text-white'
                              : 'text-zinc-400 hover:text-zinc-200',
                          )}
                        >
                          <Icon
                            className={cn(
                              'h-3 w-3 2xl:h-3.5 2xl:w-3.5 shrink-0',
                              active ? 'text-[#4285f4]' : 'text-zinc-500',
                            )}
                          />
                          <span>{t.label}</span>
                          {active && (
                            <span className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-[#4285f4]" />
                          )}
                        </button>
                      );
                    })}
                    {/* App-level links shown in tab strip on mobile/tablet only where sidebar is hidden */}
                    {MOBILE_APP_TABS.map((t) => {
                      const Icon = t.icon;
                      const active = tab === t.key;
                      return (
                        <button
                          key={t.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setTab(t.key)}
                          className={cn(
                            'relative inline-flex lg:hidden items-center gap-1.5 px-2.5 py-2.5 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0',
                            active
                              ? 'text-white'
                              : 'text-zinc-400 hover:text-zinc-200',
                          )}
                        >
                          <Icon
                            className={cn(
                              'h-3.5 w-3.5 shrink-0',
                              active ? 'text-[#4285f4]' : 'text-zinc-500',
                            )}
                          />
                          <span>{t.label}</span>
                          {active && (
                            <span className="absolute inset-x-1.5 bottom-0 h-[2px] rounded-full bg-[#4285f4]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Active Tab Panel */}
              <div className="min-w-0">
                {tab === 'info' && (
                  <MatchInfoTab
                    match={currentMatch}
                    info={matchInfo}
                    loading={loadingInfo}
                  />
                )}

                {tab === 'live' && (
                  <LiveFeed
                    balls={mergedBalls}
                    scorecard={stream.scorecard}
                    loading={stream.loading}
                    isUpcoming={isUpcoming}
                    onJumpToScorecard={() => setTab('scorecard')}
                    onJumpToHighlights={() => setTab('highlights')}
                  />
                )}

                {tab === 'scorecard' && (
                  <ScorecardTab
                    factSheet={factSheet}
                    info={matchInfo}
                    balls={mergedBalls}
                    loading={loadingScorecard}
                  />
                )}

                {tab === 'squads' && (
                  <SquadsTab info={matchInfo} loading={loadingInfo} />
                )}

                {tab === 'overs' && (
                  <OversTab balls={mergedBalls} teamA={teamA} teamB={teamB} />
                )}

                {tab === 'graphs' && (
                  <GraphsTab
                    balls={mergedBalls}
                    scorecard={stream.scorecard}
                    teamA={teamA}
                    teamB={teamB}
                  />
                )}

                {tab === 'highlights' && (
                  <div className="space-y-4">
                    {stream.scorecard?.innings2Summary && (
                      <InningsHighlights innings={2} summary={stream.scorecard.innings2Summary} />
                    )}
                    {stream.scorecard?.innings1Summary && (
                      <InningsHighlights innings={1} summary={stream.scorecard.innings1Summary} />
                    )}
                    {!stream.scorecard?.innings1Summary && !stream.scorecard?.innings2Summary && (
                      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-zinc-200">
                          AI Highlights Pending
                        </p>
                        <p className="text-xs text-zinc-500">
                          Innings summaries are generated automatically after each innings finishes.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'predict' && (
                  <PredictRank
                    matchId={matchId}
                    scorecard={stream.scorecard}
                    user={auth?.user ?? null}
                    token={auth?.token ?? null}
                    lastScoredTick={stream.lastScoredTick}
                    onRequireAuth={() => setAuthOpen(true)}
                  />
                )}

                {tab === 'chat' && (
                  <FanChat
                    matchId={matchId}
                    messages={stream.chatMessages}
                    user={auth?.user ?? null}
                    token={auth?.token ?? null}
                    cooldownSeconds={stream.chatCooldownSec}
                    onMessageSent={stream.appendChatLocal}
                    onMessageDeleted={stream.removeChatLocal}
                    onBanDetected={(reason) => updateBanState(true, reason)}
                    onRequireAuth={() => setAuthOpen(true)}
                  />
                )}

                {tab === 'news' && <NewsTab />}

                {tab === 'ask' && <AskMatch matchId={matchId} />}
              </div>
            </div>

            {/* Desktop Right Rail (live AI highlights + Quick Predict + Fan Chat preview) */}
            {tab !== 'admin' && (
              <RightRail
                matchId={matchId}
                activeTab={tab}
                scorecard={stream.scorecard}
                chatMessages={stream.chatMessages}
                chatCooldownSec={stream.chatCooldownSec}
                user={auth?.user ?? null}
                token={auth?.token ?? null}
                lastScoredTick={stream.lastScoredTick}
                onMessageSent={stream.appendChatLocal}
                onMessageDeleted={stream.removeChatLocal}
                onBanDetected={(reason) => updateBanState(true, reason)}
                onRequireAuth={() => setAuthOpen(true)}
                onNavigateTab={setTab}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile / Tablet Floating Liquid Glass Bottom Nav */}
      <BottomNav
        active={tab}
        isAdmin={auth?.user.role === 'admin'}
        onChange={setTab}
      />

      {/* Live Broadcast Match Event Overlay */}
      <MatchEventOverlay
        event={activeEvent}
        onComplete={() => setActiveEvent(null)}
      />

      {/* Responsive Auth (Bottom Sheet on mobile/tablet, Dialog on desktop) */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(token, user) => {
          setAuth({ token, user });
          saveStoredAuth(token, user);
          showToast(`Signed in as ${user.name}`);
        }}
      />

      {/* Responsive Notification Settings (Bottom Sheet on mobile, Dialog on desktop) */}
      <NotificationSettingsModal
        open={notifSettingsOpen}
        onOpenChange={setNotifSettingsOpen}
        enabled={pushEnabled}
        prefs={notifPrefs}
        onToggleMaster={() => void handleToggleMasterPush()}
        onChangePref={handleChangeNotifPref}
        onSendTest={handleSendTestAlert}
      />

      {/* Responsive Profile & Settings (Avatar Upload via Neon S3 + Notifications + Sign Out) */}
      <ProfileSettingsModal
        open={profileSettingsOpen}
        onOpenChange={setProfileSettingsOpen}
        user={auth?.user ?? null}
        token={auth?.token ?? null}
        notificationsEnabled={pushEnabled}
        onUserUpdated={(updatedUser) => {
          setAuth((prev) => {
            if (!prev) return prev;
            saveStoredAuth(prev.token, updatedUser);
            return { ...prev, user: updatedUser };
          });
        }}
        onOpenNotifications={handleOpenNotifSettings}
        onOpenAdmin={auth?.user.role === 'admin' ? () => setTab('admin') : undefined}
        onLogout={handleLogout}
        onToast={showToast}
      />

      {/* One-time non-intrusive opt-in bar when browser permission is still 'default' */}
      {!promptDismissed && getNotificationPermission() === 'default' && !pushEnabled && (
        <div
          role="region"
          aria-label="Notification permission prompt"
          className="fixed bottom-[86px] left-3 right-3 z-30 mx-auto max-w-md lg:bottom-5 lg:left-auto lg:right-[368px] lg:mx-0 flex items-center justify-between gap-2.5 rounded-2xl border border-white/[0.12] bg-[#161b22] px-3.5 py-2.5 shadow-2xl"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="h-4 w-4 shrink-0 text-[#4285f4]" />
            <p className="text-[11px] text-zinc-200 leading-snug">
              Get live alerts for wickets, boundaries &amp; new matches
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotifSettingsOpen(true)}
              className="rounded-full bg-[#4285f4] px-2.5 py-1 text-[11px] font-semibold text-[#ffffff] hover:bg-[#669df6] transition-colors cursor-pointer"
            >
              Allow
            </button>
            <button
              type="button"
              onClick={() => {
                savePromptDismissed(true);
                setPromptDismissed(true);
              }}
              aria-label="Dismiss notification prompt"
              className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full border border-white/[0.14] bg-[#161b22] px-4 py-2 text-xs font-medium text-white shadow-2xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
