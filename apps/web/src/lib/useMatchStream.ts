import { useEffect, useRef, useState } from 'react';
import type {
  BallDTO,
  ChatMessageDTO,
  InningsSummary,
  ScorecardDTO,
  WsServerMessage,
} from '@krikbuzz/shared';
import { api, WS_BASE } from './api';
import { loadOfflineSnapshot, saveOfflineSnapshot } from './offline';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

export interface UseMatchStreamOptions {
  currentUserId?: string;
  onUserBanUpdated?: (isChatBanned: boolean) => void;
  onMatchStarted?: (payload: { matchId: string; title: string }) => void;
}

export interface UseMatchStreamResult {
  scorecard: ScorecardDTO | null;
  balls: BallDTO[];
  chatMessages: ChatMessageDTO[];
  chatCooldownSec: number;
  viewerCount: number;
  status: ConnectionStatus;
  lastSavedAt: string | null;
  lastScoredTick: number;
  lastBallFlash: 'wicket' | 'six' | 'four' | null;
  loading: boolean;
  error: string | null;
  appendChatLocal: (msg: ChatMessageDTO) => void;
  removeChatLocal: (messageId: string) => void;
}

export function useMatchStream(
  matchId: string,
  options?: UseMatchStreamOptions,
): UseMatchStreamResult {
  const [scorecard, setScorecard] = useState<ScorecardDTO | null>(null);
  const [balls, setBalls] = useState<BallDTO[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageDTO[]>([]);
  const [chatCooldownSec, setChatCooldownSec] = useState<number>(15);
  const [viewerCount, setViewerCount] = useState<number>(0);
  const [status, setStatus] = useState<ConnectionStatus>(
    navigator.onLine ? 'connecting' : 'offline',
  );
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [lastScoredTick, setLastScoredTick] = useState(0);
  const [lastBallFlash, setLastBallFlash] = useState<'wicket' | 'six' | 'four' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const lastSeqRef = useRef(0);
  const cycleRef = useRef(1);
  const flashTimerRef = useRef<number | null>(null);
  const scorecardRef = useRef<ScorecardDTO | null>(null);
  const ballsRef = useRef<BallDTO[]>([]);
  const currentUserIdRef = useRef<string | undefined>(options?.currentUserId);
  const onUserBanUpdatedRef = useRef<((isChatBanned: boolean) => void) | undefined>(
    options?.onUserBanUpdated,
  );
  const onMatchStartedRef = useRef<UseMatchStreamOptions['onMatchStarted']>(
    options?.onMatchStarted,
  );

  useEffect(() => {
    currentUserIdRef.current = options?.currentUserId;
    onUserBanUpdatedRef.current = options?.onUserBanUpdated;
    onMatchStartedRef.current = options?.onMatchStarted;
  }, [options?.currentUserId, options?.onUserBanUpdated, options?.onMatchStarted]);

  useEffect(() => {
    scorecardRef.current = scorecard;
  }, [scorecard]);

  useEffect(() => {
    ballsRef.current = balls;
  }, [balls]);

  const persistSnapshot = (sc: ScorecardDTO, list: BallDTO[]) => {
    const savedAt = new Date().toISOString();
    setLastSavedAt(savedAt);
    saveOfflineSnapshot({
      matchId,
      cycle: sc.cycle,
      lastSeq: sc.lastSeq,
      scorecard: sc,
      balls: list,
      savedAt,
    });
  };

  useEffect(() => {
    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    // Reset view and hydrate immediately from offline snapshot (Bonus: PWA offline scorecard)
    const cached = loadOfflineSnapshot(matchId);
    if (cached) {
      setScorecard(cached.scorecard);
      setBalls(cached.balls);
      setLastSavedAt(cached.savedAt);
      setViewerCount(
        typeof cached.scorecard.viewerCount === 'number'
          ? Math.max(0, cached.scorecard.viewerCount)
          : 0,
      );
      lastSeqRef.current = cached.lastSeq;
      cycleRef.current = cached.cycle;
      setLoading(false);
    } else {
      setScorecard(null);
      setBalls([]);
      setViewerCount(0);
      lastSeqRef.current = 0;
      setLoading(true);
    }
    setChatMessages([]);
    setError(null);

    const triggerFlash = (ball: BallDTO) => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (ball.isWicket) setLastBallFlash('wicket');
      else if (ball.runsBatter === 6) setLastBallFlash('six');
      else if (ball.runsBatter === 4) setLastBallFlash('four');
      else return;
      flashTimerRef.current = window.setTimeout(() => setLastBallFlash(null), 2000);
    };

    const connectWs = () => {
      if (disposed) return;
      if (!navigator.onLine) {
        setStatus('offline');
        return;
      }

      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
      const since = lastSeqRef.current;
      const socket = new WebSocket(
        `${WS_BASE}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`,
      );
      ws = socket;

      socket.onopen = () => {
        if (disposed) return;
        attempt = 0;
        setStatus('live');
        setError(null);
        setLoading(false);
      };

      socket.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(String(event.data)) as WsServerMessage;
          switch (msg.type) {
            case 'ball': {
              // Handle cycle change cleanly
              if (msg.cycle !== cycleRef.current) {
                cycleRef.current = msg.cycle;
                lastSeqRef.current = 0;
                ballsRef.current = [];
              }
              if (msg.seq > lastSeqRef.current) {
                lastSeqRef.current = msg.seq;
              }
              setScorecard(msg.scorecard);
              if (typeof msg.scorecard.viewerCount === 'number') {
                setViewerCount(Math.max(0, msg.scorecard.viewerCount));
              }
              setBalls((prev) => {
                if (prev.some((b) => b.cycle === msg.cycle && b.seq === msg.seq)) {
                  return prev;
                }
                const next = [...prev, msg.ball].sort((a, b) => a.seq - b.seq).slice(-160);
                persistSnapshot(msg.scorecard, next);
                return next;
              });
              triggerFlash(msg.ball);
              setLoading(false);
              break;
            }
            case 'commentary': {
              setBalls((prev) => {
                const next = prev.map((b) =>
                  b.cycle === msg.cycle && b.seq === msg.seq
                    ? { ...b, commentary: msg.commentary }
                    : b,
                );
                if (scorecardRef.current) {
                  persistSnapshot(scorecardRef.current, next);
                }
                return next;
              });
              break;
            }
            case 'match_state': {
              cycleRef.current = msg.cycle;
              setScorecard(msg.scorecard);
              if (typeof msg.scorecard.viewerCount === 'number') {
                setViewerCount(Math.max(0, msg.scorecard.viewerCount));
              }
              persistSnapshot(msg.scorecard, ballsRef.current);
              setLoading(false);
              break;
            }
            case 'match_started': {
              cycleRef.current = msg.cycle;
              setScorecard(msg.scorecard);
              persistSnapshot(msg.scorecard, ballsRef.current);
              setLoading(false);
              onMatchStartedRef.current?.({ matchId: msg.matchId, title: msg.title });
              break;
            }
            case 'innings_summary': {
              setScorecard((prev) => {
                if (!prev) return prev;
                const key = msg.innings === 1 ? 'innings1Summary' : 'innings2Summary';
                const updated: ScorecardDTO = {
                  ...prev,
                  [key]: msg.summary as InningsSummary,
                };
                persistSnapshot(updated, ballsRef.current);
                return updated;
              });
              break;
            }
            case 'chat': {
              setChatMessages((prev) => {
                if (prev.some((m) => m.id === msg.message.id)) return prev;
                return [...prev, msg.message].slice(-100);
              });
              break;
            }
            case 'chat_deleted': {
              if (msg.matchId === matchId) {
                setChatMessages((prev) => prev.filter((m) => m.id !== msg.messageId));
              }
              break;
            }
            case 'user_ban_updated': {
              if (currentUserIdRef.current && msg.userId === currentUserIdRef.current) {
                onUserBanUpdatedRef.current?.(msg.isChatBanned);
              }
              break;
            }
            case 'chat_config': {
              if (msg.matchId === matchId && typeof msg.cooldownSeconds === 'number') {
                setChatCooldownSec(Math.max(0, msg.cooldownSeconds));
              }
              break;
            }
            case 'viewer_count': {
              if (msg.matchId === matchId && typeof msg.viewerCount === 'number') {
                setViewerCount(Math.max(0, msg.viewerCount));
              }
              break;
            }
            case 'prediction_scored': {
              setLastScoredTick((t) => t + 1);
              break;
            }
            case 'match_reset': {
              cycleRef.current = msg.cycle;
              lastSeqRef.current = 0;
              ballsRef.current = [];
              setBalls([]);
              setChatMessages([]);
              setScorecard(msg.scorecard);
              if (typeof msg.scorecard.viewerCount === 'number') {
                setViewerCount(Math.max(0, msg.scorecard.viewerCount));
              }
              persistSnapshot(msg.scorecard, []);
              setLastScoredTick((t) => t + 1);
              break;
            }
            case 'error': {
              setError(msg.message);
              break;
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        if (!navigator.onLine) {
          setStatus('offline');
          return;
        }
        setStatus('reconnecting');
        const delay = Math.min(1000 * 2 ** attempt, 12_000) + Math.floor(Math.random() * 500);
        attempt += 1;
        reconnectTimer = window.setTimeout(connectWs, delay);
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    // Hydrate initial REST chat + match state + viewer count, then open WS
    api
      .getChat(matchId)
      .then((res) => {
        if (!disposed) setChatMessages(res.messages);
      })
      .catch(() => {});

    api
      .getChatConfig(matchId)
      .then((res) => {
        if (!disposed && typeof res.cooldownSeconds === 'number') {
          setChatCooldownSec(Math.max(0, res.cooldownSeconds));
        }
      })
      .catch(() => {});

    api
      .listMatches()
      .then((res) => {
        if (disposed) return;
        const found = res.matches.find((m) => m.id === matchId);
        if (found) {
          cycleRef.current = found.cycle;
          setScorecard(found.scorecard);
          if (typeof found.viewerCount === 'number') {
            setViewerCount(Math.max(0, found.viewerCount));
          } else if (typeof found.scorecard.viewerCount === 'number') {
            setViewerCount(Math.max(0, found.scorecard.viewerCount));
          }
          setLoading(false);
        }
      })
      .catch(() => {
        if (!disposed && !cached) {
          setError('Unable to reach server. Retrying live connection...');
          setLoading(false);
        }
      });

    api
      .getMatchViewers(matchId)
      .then((res) => {
        if (!disposed && typeof res.viewerCount === 'number') {
          setViewerCount(Math.max(0, res.viewerCount));
        }
      })
      .catch(() => {});

    connectWs();

    const handleOnline = () => {
      attempt = 0;
      if (!ws || ws.readyState === WebSocket.CLOSED) connectWs();
    };
    const handleOffline = () => {
      setStatus('offline');
      ws?.close();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      ws?.close();
    };
  }, [matchId]);

  const appendChatLocal = (msg: ChatMessageDTO) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-100);
    });
  };

  const removeChatLocal = (messageId: string) => {
    setChatMessages((prev) => prev.filter((m) => m.id !== messageId));
  };

  return {
    scorecard,
    balls,
    chatMessages,
    chatCooldownSec,
    viewerCount,
    status,
    lastSavedAt,
    lastScoredTick,
    lastBallFlash,
    loading,
    error,
    appendChatLocal,
    removeChatLocal,
  };
}
