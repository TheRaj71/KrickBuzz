import { Bell, BellOff, Eye, LogIn, LogOut, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import type { ScorecardDTO, UserDTO } from '@krikbuzz/shared';
import type { ConnectionStatus } from '../lib/useMatchStream';

interface ScoreHeaderProps {
  matchTitle: string;
  scorecard: ScorecardDTO | null;
  viewerCount?: number;
  status: ConnectionStatus;
  lastSavedAt: string | null;
  lastBallFlash: 'wicket' | 'six' | 'four' | null;
  user: UserDTO | null;
  pushEnabled: boolean;
  onTogglePush: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function formatViewerCount(count: number): string {
  const safe = Math.max(0, Math.floor(count));
  if (safe >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (safe >= 10_000) {
    return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return safe.toLocaleString();
}

export function ScoreHeader({
  matchTitle,
  scorecard,
  viewerCount = 0,
  status,
  lastSavedAt,
  lastBallFlash,
  user,
  pushEnabled,
  onTogglePush,
  onOpenAuth,
  onLogout,
}: ScoreHeaderProps) {
  const statusBadge =
    status === 'live'
      ? { label: 'LIVE', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35', dot: 'bg-emerald-400' }
      : status === 'reconnecting'
        ? { label: 'SYNCING', cls: 'bg-amber-500/20 text-amber-200 border-amber-400/35', dot: 'bg-amber-400' }
        : status === 'offline'
          ? { label: 'OFFLINE', cls: 'bg-rose-500/20 text-rose-200 border-rose-400/35', dot: 'bg-rose-400' }
          : { label: 'CONNECTING', cls: 'bg-sky-500/20 text-sky-200 border-sky-400/35', dot: 'bg-sky-400' };

  const flashBorder =
    lastBallFlash === 'wicket'
      ? 'ring-2 ring-rose-400/70 animate-wicket-flash'
      : lastBallFlash === 'six'
        ? 'ring-2 ring-amber-400/65'
        : lastBallFlash === 'four'
          ? 'ring-2 ring-emerald-400/60'
          : '';

  return (
    <header className="sticky top-0 z-30 px-3 pt-3 pb-2">
      <div className={`glass-strong mx-auto max-w-2xl rounded-3xl p-4 transition-all duration-300 ${flashBorder}`}>
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/icon.svg" alt="Krikbuzz Live" className="h-7 w-7 rounded-lg shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-display text-sm font-bold tracking-tight text-white truncate">
                  Krikbuzz Live
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider ${statusBadge.cls}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot} ${status === 'live' ? 'animate-pulse' : ''}`}
                  />
                  {statusBadge.label}
                </span>
                <span
                  data-testid="live-viewer-count"
                  aria-label={`${Math.max(0, viewerCount)} watching`}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold text-slate-100 tabular-nums"
                >
                  <Eye className="h-3 w-3 text-rose-400 shrink-0" />
                  <span>{formatViewerCount(viewerCount)}</span>
                  <span className="text-slate-300 font-normal">watching</span>
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{matchTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onTogglePush}
              aria-label={pushEnabled ? 'Wicket alerts enabled' : 'Enable wicket push notifications'}
              title={pushEnabled ? 'Wicket alerts enabled' : 'Enable wicket push notifications'}
              className={`glass-pill flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                pushEnabled ? 'text-emerald-300' : 'text-slate-300'
              }`}
            >
              {pushEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
            </button>

            {user ? (
              <div className="flex items-center gap-1">
                <span className="glass-pill hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-slate-200">
                  {user.role === 'admin' && <ShieldCheck className="h-3 w-3 text-amber-300" />}
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Log out"
                  title="Log out"
                  className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="glass-btn inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-300"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Offline / Reconnect Banner */}
        {status === 'offline' && (
          <div
            role="status"
            className="mt-2.5 flex items-center gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200"
          >
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>
              Offline — showing cached scorecard
              {lastSavedAt ? ` from ${new Date(lastSavedAt).toLocaleTimeString()}` : ''}.
            </span>
          </div>
        )}
        {status === 'reconnecting' && (
          <div
            role="status"
            className="mt-2.5 flex items-center gap-2 rounded-2xl border border-amber-400/30 bg-amber-500/12 px-3 py-1.5 text-xs text-amber-200"
          >
            <Wifi className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            <span>Reconnecting & catching up missed deliveries…</span>
          </div>
        )}

        {/* Main Scoreboard */}
        {scorecard ? (
          <div className="mt-3" aria-live="polite" aria-atomic="true">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                    {scorecard.battingTeam}
                  </span>
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                    Inn {scorecard.innings}
                  </span>
                  {scorecard.isFreeHit && (
                    <span className="rounded-md bg-amber-400/25 border border-amber-300/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                      FREE HIT
                    </span>
                  )}
                  {scorecard.isPaused && (
                    <span className="rounded-md bg-sky-400/20 border border-sky-300/40 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                      PAUSED
                    </span>
                  )}
                </div>

                <div className="mt-0.5 flex items-baseline gap-2.5">
                  <span className="font-display text-4xl font-bold tracking-tight text-white tabular-nums">
                    {scorecard.runs}/{scorecard.wickets}
                  </span>
                  <span className="text-sm font-medium text-slate-300 tabular-nums">
                    ({scorecard.overs} / {scorecard.oversLimit})
                  </span>
                </div>
              </div>

              <div className="text-right">
                <div className="text-[11px] text-slate-400">
                  CRR <span className="font-semibold text-white tabular-nums">{scorecard.runRate.toFixed(2)}</span>
                </div>
                {scorecard.target !== null && (
                  <div className="text-[11px] text-amber-200 tabular-nums">
                    Target <span className="font-semibold">{scorecard.target}</span>
                    {scorecard.requiredRunRate !== null && scorecard.status === 'live' && (
                      <span className="text-slate-300"> · RRR {scorecard.requiredRunRate.toFixed(2)}</span>
                    )}
                  </div>
                )}
                {scorecard.innings1 && (
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    1st: {scorecard.innings1.runs}/{scorecard.innings1.wickets} ({scorecard.innings1.overs})
                  </div>
                )}
              </div>
            </div>

            {/* Result / Innings Break / Chase equation */}
            {scorecard.status === 'completed' && scorecard.winnerText ? (
              <div className="mt-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-center text-xs font-semibold text-amber-200">
                {scorecard.winnerText}
              </div>
            ) : scorecard.status === 'innings_break' ? (
              <div className="mt-2.5 rounded-2xl border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-center text-xs font-semibold text-sky-200">
                Innings Break — Target {(scorecard.innings1?.runs ?? 0) + 1} coming up
              </div>
            ) : (
              scorecard.target !== null &&
              scorecard.runsNeeded !== null &&
              scorecard.ballsRemaining !== null && (
                <p className="mt-1.5 text-xs font-medium text-emerald-200 tabular-nums">
                  Need {scorecard.runsNeeded} runs off {scorecard.ballsRemaining} balls
                </p>
              )
            )}

            {/* Batters / Bowler strip */}
            {scorecard.status !== 'completed' && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px] text-slate-300">
                <div className="flex items-center gap-2 truncate">
                  <span className="font-semibold text-white">{scorecard.striker}*</span>
                  <span className="text-slate-500">·</span>
                  <span>{scorecard.nonStriker}</span>
                </div>
                <div className="text-slate-300 truncate">
                  Bowl: <span className="font-medium text-sky-200">{scorecard.bowler}</span>
                </div>
              </div>
            )}

            {/* This Over Ball Chips */}
            {scorecard.recentOverBalls.length > 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                  Ov {scorecard.currentOver}
                </span>
                {scorecard.recentOverBalls.map((b) => {
                  const chipCls = b.isWicket
                    ? 'bg-rose-500/30 border-rose-400/50 text-rose-100'
                    : b.isSix
                      ? 'bg-amber-400/30 border-amber-300/55 text-amber-100'
                      : b.isBoundary
                        ? 'bg-emerald-500/30 border-emerald-400/55 text-emerald-100'
                        : b.isExtra
                          ? 'bg-sky-500/25 border-sky-400/45 text-sky-100'
                          : 'bg-white/10 border-white/15 text-slate-200';
                  return (
                    <span
                      key={b.seq}
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums shrink-0 ${chipCls}`}
                    >
                      {b.label}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="mt-3 space-y-2 animate-pulse">
            <div className="h-4 w-32 rounded bg-white/10" />
            <div className="h-9 w-44 rounded bg-white/10" />
            <div className="h-3 w-full rounded bg-white/10" />
          </div>
        )}
      </div>
    </header>
  );
}
