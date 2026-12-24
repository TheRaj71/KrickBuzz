import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import type { MatchSummaryDTO, UserDTO } from '@krikbuzz/shared';
import { api } from './lib/api';
import { clearStoredAuth, loadStoredAuth, saveStoredAuth } from './lib/offline';
import { useMatchStream } from './lib/useMatchStream';
import { subscribeToWicketPush } from './lib/push';
import { formatViewerCount, ScoreHeader } from './components/ScoreHeader';
import { LiveFeed } from './components/LiveFeed';
import { PredictRank } from './components/PredictRank';
import { FanChat } from './components/FanChat';
import { AskMatch } from './components/AskMatch';
import { AuthModal } from './components/AuthModal';
import { AdminPanel } from './components/AdminPanel';
import { BottomNav, type TabKey } from './components/BottomNav';

export default function App() {
  const [matches, setMatches] = useState<MatchSummaryDTO[]>([]);
  const [viewerCountsByMatch, setViewerCountsByMatch] = useState<Record<string, number>>({});
  const [matchId, setMatchId] = useState('demo');
  const [tab, setTab] = useState<TabKey>('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);

  const [auth, setAuth] = useState<{ token: string; user: UserDTO } | null>(() =>
    loadStoredAuth<UserDTO>(),
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  }, []);

  const updateBanState = useCallback(
    (isChatBanned: boolean, reason?: string) => {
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
    },
    [],
  );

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
  });

  // Sync active match's live WS viewer count into the match switcher map
  useEffect(() => {
    setViewerCountsByMatch((prev) => {
      if (prev[matchId] === stream.viewerCount) return prev;
      return { ...prev, [matchId]: stream.viewerCount };
    });
  }, [matchId, stream.viewerCount]);

  // Handle OAuth 2.0 single-use code exchange on redirect back from Google/GitHub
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

  // Validate stored token quietly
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

  // Load match switcher list & seed viewer counts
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

  const currentMatchTitle =
    matches.find((m) => m.id === matchId)?.title ?? 'India Legends vs Australia Legends — Live Demo';

  const handleTogglePush = async () => {
    try {
      const res = await subscribeToWicketPush(auth?.token);
      if (res.ok) setPushEnabled(true);
      showToast(res.message);
    } catch {
      showToast('Failed to enable wicket notifications.');
    }
  };

  const handleLogout = () => {
    setAuth(null);
    clearStoredAuth();
    if (tab === 'admin') setTab('live');
    showToast('Signed out');
  };

  return (
    <div className="min-h-dvh pb-28">
      <div className="stadium-bg" aria-hidden="true" />

      <ScoreHeader
        matchTitle={currentMatchTitle}
        scorecard={stream.scorecard}
        viewerCount={stream.viewerCount}
        status={stream.status}
        lastSavedAt={stream.lastSavedAt}
        lastBallFlash={stream.lastBallFlash}
        user={auth?.user ?? null}
        pushEnabled={pushEnabled}
        onTogglePush={() => void handleTogglePush()}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
      />

      <main className="mx-auto max-w-2xl px-3 pt-2 space-y-3">
        {/* Match Selector when multiple matches exist */}
        {matches.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5">
            {matches.map((m) => {
              const count =
                m.id === matchId
                  ? stream.viewerCount
                  : (viewerCountsByMatch[m.id] ?? m.viewerCount ?? 0);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMatchId(m.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold shrink-0 transition cursor-pointer border ${
                    m.id === matchId
                      ? 'bg-emerald-400/20 border-emerald-300/45 text-emerald-100'
                      : 'bg-white/[0.06] border-white/12 text-slate-300 hover:bg-white/12'
                  }`}
                >
                  <span>{m.id === 'demo' ? 'LIVE DEMO' : m.title}</span>
                  <span
                    data-testid={`match-chip-viewers-${m.id}`}
                    className="inline-flex items-center gap-0.5 rounded-full bg-black/30 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 tabular-nums"
                  >
                    <Eye className="h-2.5 w-2.5 text-rose-400" />
                    {formatViewerCount(count)}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {stream.error && (
          <div
            role="alert"
            className="glass rounded-2xl border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100"
          >
            {stream.error}
          </div>
        )}

        {tab === 'live' && (
          <LiveFeed
            matchId={matchId}
            balls={stream.balls}
            scorecard={stream.scorecard}
            loading={stream.loading}
          />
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
            onMessageSent={stream.appendChatLocal}
            onMessageDeleted={stream.removeChatLocal}
            onBanDetected={(reason) => updateBanState(true, reason)}
            onRequireAuth={() => setAuthOpen(true)}
          />
        )}

        {tab === 'ask' && <AskMatch matchId={matchId} />}

        {tab === 'admin' && auth?.user.role === 'admin' && (
          <AdminPanel
            matchId={matchId}
            token={auth.token}
            currentUserId={auth.user.id}
            scorecard={stream.scorecard}
            chatMessages={stream.chatMessages}
            onMessageDeleted={stream.removeChatLocal}
            onMatchCreated={(newId) => {
              refreshMatches();
              setMatchId(newId);
            }}
          />
        )}
      </main>

      <BottomNav active={tab} isAdmin={auth?.user.role === 'admin'} onChange={setTab} />

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSuccess={(token, user) => {
          setAuth({ token, user });
          saveStoredAuth(token, user);
          showToast(`Signed in as ${user.name}`);
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 glass-strong rounded-full px-4 py-2 text-xs font-medium text-white shadow-xl animate-ball-pop whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
