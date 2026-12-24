import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Eye,
  LogIn,
  MapPin,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { BallDTO, MatchInfoDTO, MatchSummaryDTO, ScorecardDTO, UserDTO } from '@krikbuzz/shared';
import type { ConnectionStatus } from '@/lib/useMatchStream';
import { TeamFlag } from '@/components/TeamFlag';
import { UserAvatar } from '@/components/UserAvatar';
import { LivePulseDot } from '@/components/cricket/AnimatedCricketIcons';
import { AnimatedNumber, AnimatedScoreline } from '@/components/cricket/AnimatedScoreValue';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  formatCountdown,
  formatViewerCount,
  getBallChipTone,
  getMatchTeamDisplay,
} from '@/lib/formatters';

export { formatViewerCount };

interface ScoreHeaderProps {
  match: MatchSummaryDTO | null;
  matchInfo: MatchInfoDTO | null;
  scorecard: ScorecardDTO | null;
  balls?: BallDTO[];
  viewerCount: number;
  status: ConnectionStatus;
  lastSavedAt: string | null;
  lastBallFlash: 'wicket' | 'six' | 'four' | null;
  user: UserDTO | null;
  onOpenProfile: () => void;
  onOpenAuth: () => void;
}

export function ScoreHeader({
  match,
  matchInfo,
  scorecard,
  balls = [],
  viewerCount,
  status,
  lastSavedAt,
  lastBallFlash,
  user,
  onOpenProfile,
  onOpenAuth,
}: ScoreHeaderProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeStats = useMemo(() => {
    if (!scorecard || balls.length === 0) return null;
    const currentInningsBalls = balls.filter((b) => b.innings === scorecard.innings);

    const calcBatter = (name: string | null | undefined) => {
      if (!name) return null;
      let runs = 0;
      let faced = 0;
      let fours = 0;
      let sixes = 0;
      for (const b of currentInningsBalls) {
        if (b.striker !== name) continue;
        const isWide = b.extraType === 'wide';
        if (!isWide) faced += 1;
        runs += b.runsBatter;
        if (b.runsBatter === 4) fours += 1;
        if (b.runsBatter === 6) sixes += 1;
      }
      const sr = faced > 0 ? ((runs / faced) * 100).toFixed(1) : '0.0';
      return { name, runs, balls: faced, fours, sixes, sr };
    };

    const calcBowler = (name: string | null | undefined) => {
      if (!name) return null;
      let runs = 0;
      let legalBalls = 0;
      let wickets = 0;
      for (const b of currentInningsBalls) {
        if (b.bowler !== name) continue;
        if (b.extraType !== 'bye' && b.extraType !== 'leg_bye') {
          runs += b.totalRuns;
        }
        if (b.isLegal) legalBalls += 1;
        if (b.isWicket && b.wicketKind !== 'run_out') wickets += 1;
      }
      const completedOvers = Math.floor(legalBalls / 6);
      const remBalls = legalBalls % 6;
      const overs = `${completedOvers}.${remBalls}`;
      const econ = legalBalls > 0 ? (runs / (legalBalls / 6)).toFixed(2) : '0.00';
      return { name, runs, legalBalls, overs, wickets, econ };
    };

    return {
      striker: calcBatter(scorecard.striker),
      nonStriker: calcBatter(scorecard.nonStriker),
      bowler: calcBowler(scorecard.bowler),
    };
  }, [balls, scorecard]);

  const info = matchInfo ?? match?.meta ?? null;
  const fixtureState = match
    ? getMatchTeamDisplay(match, scorecard).fixtureState
    : (scorecard?.status ?? 'live');
  const isUpcoming = fixtureState === 'upcoming';

  useEffect(() => {
    if (!isUpcoming) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isUpcoming]);

  const countdown = isUpcoming ? formatCountdown(info?.startsAtIso, nowMs) : null;
  const localStartLabel = info?.startsAtIso
    ? (() => {
        const d = new Date(info.startsAtIso);
        if (Number.isNaN(d.getTime())) return info.startTimeLocal;
        try {
          return new Intl.DateTimeFormat(undefined, {
            hour: 'numeric',
            minute: '2-digit',
          }).format(d);
        } catch {
          return info.startTimeLocal;
        }
      })()
    : (info?.startTimeLocal ?? 'TBA');

  const teamA = match?.teamA ?? scorecard?.battingTeam ?? 'Team A';
  const teamB = match?.teamB ?? scorecard?.bowlingTeam ?? 'Team B';
  const teamACode = info?.teamACode ?? teamA.slice(0, 3).toUpperCase();
  const teamBCode = info?.teamBCode ?? teamB.slice(0, 3).toUpperCase();
  const matchTitle = match?.title ?? `${teamA} vs ${teamB}`;

  const flashRing =
    lastBallFlash === 'wicket'
      ? 'border-[#ef4444]/60'
      : lastBallFlash === 'six'
        ? 'border-[#f59e0b]/60'
        : lastBallFlash === 'four'
          ? 'border-[#4285f4]/60'
          : 'border-white/[0.08]';

  const isCompleted = fixtureState === 'completed';
  const isInningsBreak = fixtureState === 'innings_break';

  const statusMeta =
    status === 'offline'
      ? { label: 'OFFLINE', tone: 'offline' as const, cls: 'text-[#ef4444] bg-[#ef4444]/12 border-[#ef4444]/30', active: false }
      : status === 'reconnecting'
        ? { label: 'SYNCING', tone: 'reconnecting' as const, cls: 'text-[#f59e0b] bg-[#f59e0b]/12 border-[#f59e0b]/30', active: false }
        : isCompleted
          ? { label: 'RESULT', tone: 'live' as const, cls: 'text-[#93c5fd] bg-[#3b82f6]/12 border-[#3b82f6]/30', active: false }
          : isUpcoming
            ? { label: 'UPCOMING', tone: 'reconnecting' as const, cls: 'text-[#fcd34d] bg-[#f59e0b]/12 border-[#f59e0b]/30', active: false }
            : isInningsBreak
              ? { label: 'BREAK', tone: 'reconnecting' as const, cls: 'text-[#93c5fd] bg-[#3b82f6]/12 border-[#3b82f6]/30', active: false }
              : status === 'live'
                ? { label: 'LIVE', tone: 'live' as const, cls: 'text-[#4285f4] bg-[#4285f4]/12 border-[#4285f4]/30', active: true }
                : { label: 'CONNECTING', tone: 'reconnecting' as const, cls: 'text-[#93c5fd] bg-[#3b82f6]/12 border-[#3b82f6]/30', active: false };

  if (!match && !scorecard) {
    return (
      <header
        aria-busy="true"
        aria-label="Loading scoreboard"
        className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2 flex-1">
            <Skeleton className="h-3 w-44" />
            <Skeleton className="h-5 w-64 max-w-full" />
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#161b22] px-3.5 py-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-14" />
              </div>
            </div>
            <Skeleton className="h-7 w-20" />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#161b22] px-3.5 py-3">
            <div className="flex items-center gap-3">
              <Skeleton className="h-8 w-8 rounded-full" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-14" />
              </div>
            </div>
            <Skeleton className="h-7 w-16" />
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <Skeleton className="h-3.5 w-48" />
          <Skeleton className="h-3.5 w-24" />
        </div>
      </header>
    );
  }

  return (
    <header
      className={cn(
        'rounded-2xl border bg-[#11141a] transition-colors duration-300 overflow-hidden',
        flashRing,
      )}
    >
      {/* Top Broadcast Meta Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5 lg:px-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm sm:text-lg font-semibold leading-snug tracking-tight text-white">
              {matchTitle}
            </h1>
            {info?.format && (
              <span className="rounded-md border border-white/[0.10] bg-[#1c222b] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200">
                {info.format}
              </span>
            )}
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider',
                statusMeta.cls,
              )}
            >
              {statusMeta.active && <LivePulseDot active tone={statusMeta.tone} />}
              {statusMeta.label}
            </span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-400">
            {info?.series && (
              <span className="truncate">
                {info.series}
                {info.matchNumber ? ` · ${info.matchNumber}` : ''}
              </span>
            )}
            {info?.venue && (
              <span className="inline-flex items-center gap-1 truncate text-zinc-500">
                <MapPin className="h-3 w-3 shrink-0" />
                {info.venue}
                {info.city ? `, ${info.city}` : ''}
              </span>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <span
            data-testid="live-viewer-count"
            aria-label={`${Math.max(0, viewerCount)} watching`}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#161b22] px-2.5 py-1 text-[11px] font-medium text-zinc-200 tabular-nums"
          >
            <Eye className="h-3.5 w-3.5 text-[#4285f4]" />
            <AnimatedNumber value={Math.max(0, viewerCount)} format={formatViewerCount} />
            <span className="hidden sm:inline text-zinc-500">watching</span>
          </span>

          {/* Compact mobile/tablet auth & avatar controls (desktop also has sidebar footer) */}
          <div className="lg:hidden">
            {user ? (
              <button
                type="button"
                onClick={onOpenProfile}
                aria-label="Open profile and settings"
                title={user.name}
                className="flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-[#161b22] p-0.5 hover:border-white/[0.22] transition-colors cursor-pointer"
              >
                <UserAvatar name={user.name} avatarUrl={user.avatarUrl} size="sm" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-[#090b0f] hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                <LogIn className="h-3 w-3" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Offline / Reconnecting Banner */}
      {status === 'offline' && (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-[#ef4444]/25 bg-[#ef4444]/10 px-4 py-2 text-xs text-[#fca5a5]"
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
          className="flex items-center gap-2 border-b border-[#f59e0b]/25 bg-[#f59e0b]/10 px-4 py-2 text-xs text-[#fcd34d]"
        >
          <Wifi className="h-3.5 w-3.5 shrink-0" />
          <span>Reconnecting and syncing missed deliveries...</span>
        </div>
      )}

      {/* Main Hero Area: Upcoming Countdown OR Live/Completed Scoreboard */}
      <div className="p-5 lg:p-6">
        {isUpcoming ? (
          <div className="space-y-4">
            {/* Side-by-Side Teams Hero */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-white/[0.06] bg-[#161b22] p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row items-center sm:items-center gap-2.5 sm:gap-3.5 min-w-0">
                <TeamFlag team={teamA} code={teamACode} size="lg" />
                <div className="text-center sm:text-left min-w-0">
                  <p className="text-lg sm:text-xl font-semibold tracking-tight text-white truncate">
                    {teamACode}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">{teamA}</p>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center px-2">
                <span className="rounded-full border border-white/[0.10] bg-[#1c222b] px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  VS
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 sm:gap-3.5 min-w-0">
                <div className="text-center sm:text-right min-w-0">
                  <p className="text-lg sm:text-xl font-semibold tracking-tight text-white truncate">
                    {teamBCode}
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">{teamB}</p>
                </div>
                <TeamFlag team={teamB} code={teamBCode} size="lg" />
              </div>
            </div>

            {/* Live Countdown + Start Time Matrix (Cricbuzz style) */}
            <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
              <div className="rounded-2xl border border-white/[0.06] bg-[#161b22] px-4 py-4 flex flex-col items-center justify-center text-center">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#f59e0b]">
                  <Clock className="h-3 w-3" />
                  Match Starts In
                </span>
                <p className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums">
                  {countdown ? countdown.label : (info?.startTimeIst ?? 'TBA')}
                </p>
                {info?.dateLabel && (
                  <p className="mt-1 text-xs text-zinc-400">{info.dateLabel}</p>
                )}
              </div>

              <div className="grid grid-cols-3 divide-x divide-white/[0.08] rounded-2xl border border-white/[0.06] bg-[#161b22] overflow-hidden">
                <div className="flex flex-col items-center justify-center p-2.5 text-center">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    LOCAL
                  </span>
                  <span className="mt-1 whitespace-nowrap text-[11px] sm:text-xs font-semibold text-zinc-100 tabular-nums">
                    {localStartLabel}
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center p-2.5 text-center">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    GMT
                  </span>
                  <span className="mt-1 whitespace-nowrap text-[11px] sm:text-xs font-semibold text-zinc-100 tabular-nums">
                    {info?.startTimeGmt ?? 'TBA'}
                  </span>
                </div>
                <div className="flex flex-col items-center justify-center p-2.5 text-center">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    IST
                  </span>
                  <span className="mt-1 whitespace-nowrap text-[11px] sm:text-xs font-semibold text-zinc-100 tabular-nums">
                    {info?.startTimeIst ?? 'TBA'}
                  </span>
                </div>
              </div>
            </div>

            {info?.previewSummary && (
              <p className="text-xs leading-relaxed text-zinc-400">{info.previewSummary}</p>
            )}
          </div>
        ) : scorecard ? (
          <div className="space-y-4" aria-live="polite" aria-atomic="true">
            {/* Primary Live / Completed Score Row */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <TeamFlag
                    team={scorecard.battingTeam}
                    code={scorecard.battingTeam === teamA ? teamACode : teamBCode}
                    size="lg"
                  />
                  <span className="text-sm font-semibold uppercase tracking-wider text-zinc-100">
                    {scorecard.battingTeam}
                  </span>
                  <span className="rounded border border-white/[0.08] bg-[#1c222b] px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                    Inn {scorecard.innings}
                  </span>
                  {scorecard.isFreeHit && (
                    <span className="rounded border border-[#f59e0b]/45 bg-[#f59e0b]/18 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#fcd34d]">
                      Free Hit
                    </span>
                  )}
                  {scorecard.isPaused && scorecard.status === 'live' && (
                    <span className="rounded border border-[#3b82f6]/40 bg-[#3b82f6]/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#93c5fd]">
                      Paused
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-3.5 pt-1">
                  <AnimatedScoreline
                    runs={scorecard.runs}
                    wickets={scorecard.wickets}
                    className="text-5xl sm:text-[3.5rem] leading-none font-bold tracking-tight text-white tabular-nums"
                  />
                  <span className="text-lg sm:text-xl font-medium text-zinc-400 tabular-nums">
                    ({scorecard.overs}
                    <span className="text-zinc-600"> / {scorecard.oversLimit}</span>)
                  </span>
                </div>
              </div>

              {/* Right Metric Matrix */}
              <div className="flex flex-wrap items-center gap-4 sm:gap-5 sm:justify-end">
                <div className="flex flex-col sm:items-end">
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                    CRR
                  </span>
                  <span className="text-sm sm:text-base font-semibold text-white tabular-nums">
                    <AnimatedNumber value={scorecard.runRate} decimals={2} />
                  </span>
                </div>

                {scorecard.target !== null && (
                  <div className="flex flex-col sm:items-end">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      Target
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-[#f59e0b] tabular-nums">
                      {scorecard.target}
                    </span>
                  </div>
                )}

                {scorecard.requiredRunRate !== null && scorecard.status === 'live' && (
                  <div className="flex flex-col sm:items-end">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      RRR
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-[#93c5fd] tabular-nums">
                      <AnimatedNumber value={scorecard.requiredRunRate} decimals={2} />
                    </span>
                  </div>
                )}

                {scorecard.innings1 && (
                  <div className="flex flex-col sm:items-end border-l border-white/[0.08] pl-4">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      1st Inn ({scorecard.bowlingTeam === teamA ? teamACode : teamBCode})
                    </span>
                    <span className="text-sm font-medium text-zinc-300 tabular-nums">
                      {scorecard.innings1.runs}/{scorecard.innings1.wickets}{' '}
                      <span className="text-zinc-500">({scorecard.innings1.overs})</span>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Result / Innings Break / Chase Status Line */}
            {scorecard.status === 'completed' && (scorecard.winnerText || info?.resultText) ? (
              <div className="rounded-xl border border-[#3b82f6]/30 bg-[#3b82f6]/10 px-3.5 py-2 text-xs font-semibold text-[#93c5fd]">
                {info?.resultText ?? scorecard.winnerText}
                {info?.playerOfMatch ? (
                  <span className="ml-2 font-normal text-zinc-400">
                    · Player of the Match: <strong className="text-zinc-200">{info.playerOfMatch}</strong>
                  </span>
                ) : null}
              </div>
            ) : scorecard.status === 'innings_break' ? (
              <div className="rounded-xl border border-[#3b82f6]/30 bg-[#3b82f6]/10 px-3.5 py-2 text-xs font-semibold text-[#93c5fd]">
                Innings Break — Target {(scorecard.innings1?.runs ?? 0) + 1} coming up
              </div>
            ) : (
              scorecard.target !== null &&
              scorecard.runsNeeded !== null &&
              scorecard.ballsRemaining !== null && (
                <div className="rounded-xl border border-[#4285f4]/30 bg-[#4285f4]/10 px-3.5 py-2 text-xs font-medium text-[#8ab4f8] tabular-nums">
                  {scorecard.battingTeam} need <strong>{scorecard.runsNeeded}</strong> runs off{' '}
                  <strong>{scorecard.ballsRemaining}</strong> balls
                </div>
              )
            )}

            {/* Active Players Quick Stats (Batters Runs/SR + Bowler Figures/Economy) & This Over */}
            <div className="border-t border-white/[0.06] pt-4 space-y-3">
              {scorecard.status !== 'completed' ? (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                  {/* Active Batters Card */}
                  <div className="min-w-0 rounded-xl border border-white/[0.06] bg-[#161b22] px-3.5 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      <span>Batters</span>
                      <div className="flex shrink-0 items-center gap-3 tabular-nums">
                        <span className="w-12 text-right">R (B)</span>
                        <span className="w-10 text-right hidden sm:inline">4s/6s</span>
                        <span className="w-11 text-right">SR</span>
                      </div>
                    </div>
                    {[
                      { data: activeStats?.striker, name: scorecard.striker, onStrike: true },
                      { data: activeStats?.nonStriker, name: scorecard.nonStriker, onStrike: false },
                    ].map((row, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 text-xs min-w-0"
                      >
                        <span
                          className={cn(
                            'truncate min-w-0',
                            row.onStrike ? 'font-semibold text-white' : 'font-medium text-zinc-300',
                          )}
                        >
                          {row.name ?? '—'}
                          {row.onStrike && row.name ? (
                            <span className="ml-0.5 text-[#4285f4]">*</span>
                          ) : null}
                        </span>
                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          <span className="w-12 text-right font-semibold text-zinc-100 whitespace-nowrap">
                            {row.data ? `${row.data.runs} (${row.data.balls})` : '0 (0)'}
                          </span>
                          <span className="w-10 text-right text-zinc-400 hidden sm:inline whitespace-nowrap">
                            {row.data ? `${row.data.fours}/${row.data.sixes}` : '0/0'}
                          </span>
                          <span className="w-11 text-right text-zinc-400 whitespace-nowrap">
                            {row.data ? row.data.sr : '0.0'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Active Bowler & Current Over Card */}
                  <div className="min-w-0 overflow-hidden flex flex-col justify-between gap-2.5 rounded-xl border border-white/[0.06] bg-[#161b22] px-3.5 py-2.5">
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                        <span>Bowler</span>
                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          <span className="w-16 text-right">W-R (O)</span>
                          <span className="w-10 text-right">ECON</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                        <span className="truncate min-w-0 font-semibold text-white">
                          {scorecard.bowler ?? '—'}
                        </span>
                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          <span className="w-16 text-right font-semibold text-zinc-100 whitespace-nowrap">
                            {activeStats?.bowler
                              ? `${activeStats.bowler.wickets}-${activeStats.bowler.runs} (${activeStats.bowler.overs})`
                              : '0-0 (0.0)'}
                          </span>
                          <span className="w-10 text-right font-semibold text-[#8ab4f8] whitespace-nowrap">
                            {activeStats?.bowler ? activeStats.bowler.econ : '0.00'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {scorecard.recentOverBalls.length > 0 && (
                      <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto scrollbar-none border-t border-white/[0.06] pt-2">
                        <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 tabular-nums">
                          Ov {scorecard.currentOver}
                        </span>
                        {scorecard.recentOverBalls.map((b) => (
                          <span
                            key={b.seq}
                            className={cn(
                              'inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums',
                              getBallChipTone(b),
                            )}
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-zinc-400">
                    {info?.toss ? `Toss: ${info.toss}` : 'Full scorecard and analytics available below'}
                  </div>
                  {scorecard.recentOverBalls.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                      <span className="mr-1 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 tabular-nums">
                        Ov {scorecard.currentOver}
                      </span>
                      {scorecard.recentOverBalls.map((b) => (
                        <span
                          key={b.seq}
                          className={cn(
                            'inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums',
                            getBallChipTone(b),
                          )}
                        >
                          {b.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3 animate-pulse">
            <div className="h-4 w-36 rounded bg-white/[0.06]" />
            <div className="h-10 w-52 rounded bg-white/[0.06]" />
            <div className="h-3 w-full rounded bg-white/[0.04]" />
          </div>
        )}
      </div>
    </header>
  );
}
