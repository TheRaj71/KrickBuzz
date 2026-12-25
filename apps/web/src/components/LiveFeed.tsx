import { Fragment, useMemo } from 'react';
import { Archive } from 'lucide-react';
import { MatchMindIcon } from '@/components/BrandIcons';
import { Skeleton } from '@/components/ui/skeleton';
import { formatBallChip, type BallDTO, type ScorecardDTO } from '@krikbuzz/shared';
import {
  AnimatedCricketBall,
  AnimatedStumpsIcon,
} from '@/components/cricket/AnimatedCricketIcons';
import { cn } from '@/lib/utils';
import { getBallChipTone } from '@/lib/formatters';
import { InningsHighlights } from '@/components/InningsHighlights';

function formatArchivedBallOutcome(ball: BallDTO): string {
  if (ball.isWicket) {
    const out = ball.dismissedBatter ?? ball.striker;
    const kind = (ball.wicketKind ?? 'out').replace('_', ' ');
    return `OUT — ${out} (${kind}).`;
  }
  if (ball.extraType === 'wide') {
    return `Wide ball (+${ball.totalRuns}).`;
  }
  if (ball.extraType === 'no_ball') {
    return ball.runsBatter > 0
      ? `No ball plus ${ball.runsBatter} off the bat (${ball.totalRuns} total).`
      : `No ball (+${ball.totalRuns}).`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'leg_bye') {
    const label = ball.extraType === 'leg_bye' ? 'leg bye' : 'bye';
    return `${ball.runsExtras} ${label}${ball.runsExtras === 1 ? '' : 's'}.`;
  }
  if (ball.runsBatter === 6) return `SIX off ${ball.striker}'s bat.`;
  if (ball.runsBatter === 4) return `FOUR off ${ball.striker}'s bat.`;
  if (ball.runsBatter === 0) return 'Dot ball — no run.';
  return `${ball.runsBatter} run${ball.runsBatter === 1 ? '' : 's'}.`;
}

interface LiveFeedProps {
  balls: BallDTO[];
  scorecard: ScorecardDTO | null;
  loading: boolean;
  isUpcoming?: boolean;
  onJumpToScorecard?: () => void;
  onJumpToHighlights?: () => void;
}

export function LiveFeed({
  balls,
  scorecard,
  loading,
  isUpcoming = false,
  onJumpToScorecard,
}: LiveFeedProps) {
  const ordered = useMemo(() => [...balls].reverse(), [balls]);
  const isCompleted = scorecard?.status === 'completed';
  const hasAnyCommentary = useMemo(
    () => balls.some((b) => Boolean(b.commentary && b.commentary.trim())),
    [balls],
  );

  // Precompute over run totals for inline over dividers
  const overTotals = useMemo(() => {
    const map = new Map<string, { runs: number; wickets: number; bowler: string }>();
    for (const b of balls) {
      const key = `${b.innings}-${b.over}`;
      const existing = map.get(key) ?? { runs: 0, wickets: 0, bowler: b.bowler };
      existing.runs += b.totalRuns;
      if (b.isWicket) existing.wickets += 1;
      existing.bowler = b.bowler;
      map.set(key, existing);
    }
    return map;
  }, [balls]);

  if (isUpcoming && ordered.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-8 text-center space-y-2">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#161b22]">
          <AnimatedCricketBall size={24} spinning={false} variant="leather" />
        </div>
        <h2 className="text-sm font-semibold text-white">Pre-match Coverage Ready</h2>
        <p className="mx-auto max-w-sm text-xs leading-relaxed text-zinc-400">
          Ball-by-ball commentary will stream here automatically once play begins. Check Match Info
          and Squads for lineups, pitch report, and head-to-head trends.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 min-w-0">
      {/* Live "This Over" / "Final Over" Strip — overlap-proof on all viewports */}
      {scorecard && scorecard.recentOverBalls.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] px-3.5 py-2.5 sm:px-4 space-y-2 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3">
          <div className="flex items-center justify-between gap-2 sm:justify-start sm:shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 tabular-nums whitespace-nowrap">
              {isCompleted ? 'Final Over' : 'This Over'} ({scorecard.currentOver})
            </span>
            {onJumpToScorecard && (
              <button
                type="button"
                onClick={onJumpToScorecard}
                className="sm:hidden shrink-0 whitespace-nowrap text-[11px] font-semibold text-[#4285f4] hover:text-[#8ab4f8] transition-colors cursor-pointer"
              >
                Full Scorecard
              </button>
            )}
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5 sm:pb-0">
            {scorecard.recentOverBalls.map((b) => (
              <span
                key={b.seq}
                className={cn(
                  'inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border px-2 text-xs font-bold tabular-nums',
                  getBallChipTone(b),
                )}
              >
                {b.label}
              </span>
            ))}
          </div>

          {onJumpToScorecard && (
            <button
              type="button"
              onClick={onJumpToScorecard}
              className="hidden sm:inline-flex shrink-0 whitespace-nowrap text-[11px] font-semibold text-[#4285f4] hover:text-[#8ab4f8] transition-colors cursor-pointer"
            >
              Full Scorecard
            </button>
          )}
        </div>
      )}

      {/* AI Innings Summaries — smaller screens only (xl+ shows these in RightRail) */}
      {(scorecard?.innings2Summary || scorecard?.innings1Summary) && (
        <div className="space-y-3 xl:hidden">
          {scorecard.innings2Summary && (
            <InningsHighlights innings={2} summary={scorecard.innings2Summary} compact />
          )}
          {scorecard.innings1Summary && (
            <InningsHighlights innings={1} summary={scorecard.innings1Summary} compact />
          )}
        </div>
      )}

      {/* Commentary / Ball Log Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
          {isCompleted && !hasAnyCommentary ? 'Archived Ball Log' : 'Commentary'}
        </h2>
        <span className="text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
          {balls.length} deliveries loaded
        </span>
      </div>

      {/* Clear notice for pre-seeded finished fixtures without recorded live commentary */}
      {isCompleted && ordered.length > 0 && !hasAnyCommentary && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#161b22] px-4 py-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Archive className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
            <p className="text-xs leading-relaxed text-zinc-300">
              This match is archived. Live AI commentary was not recorded for this fixture — showing factual ball outcomes below. Future live matches keep their generated AI commentary permanently after completion.
            </p>
          </div>
          {onJumpToScorecard && (
            <button
              type="button"
              onClick={onJumpToScorecard}
              className="shrink-0 whitespace-nowrap rounded-full border border-[#4285f4]/35 bg-[#4285f4]/12 px-3 py-1 text-[11px] font-semibold text-[#8ab4f8] hover:bg-[#4285f4]/20 transition-colors cursor-pointer"
            >
              View Scorecard
            </button>
          )}
        </div>
      )}

      {loading && ordered.length === 0 ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading live commentary">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="flex items-start gap-3 rounded-2xl border border-white/[0.06] bg-[#11141a] p-4"
            >
              <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-3 w-12" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-3/4" />
              </div>
            </div>
          ))}
        </div>
      ) : ordered.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-white/[0.08] bg-[#161b22]">
            <AnimatedCricketBall size={22} spinning={!isCompleted} variant="leather" />
          </div>
          <p className="text-sm font-medium text-zinc-200">
            {isCompleted ? 'No delivery log recorded' : 'Waiting for the first ball'}
          </p>
          <p className="text-xs text-zinc-500">
            {isCompleted
              ? 'Check the Scorecard tab for final match statistics.'
              : 'Deliveries stream live with real-time AI commentary as soon as the bowler runs in.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] divide-y divide-white/[0.06] overflow-hidden">
          {ordered.map((ball, index) => {
            const prev = ordered[index - 1];
            const showOverDivider =
              index > 0 && prev && (prev.over !== ball.over || prev.innings !== ball.innings);
            const overKey = `${ball.innings}-${ball.over}`;
            const overInfo = overTotals.get(overKey);
            const chip = formatBallChip(ball);
            const isKeyBall = ball.isWicket || ball.runsBatter === 6 || ball.runsBatter === 4;

            return (
              <Fragment key={`${ball.cycle}-${ball.seq}`}>
                {showOverDivider && overInfo && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161b22] px-4 py-2 text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0 rounded-md border border-white/[0.10] bg-[#1c222b] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-zinc-200 tabular-nums whitespace-nowrap">
                        End of Ov {ball.over}
                      </span>
                      <span className="truncate text-zinc-400">
                        Inn {ball.innings} · {overInfo.bowler}
                      </span>
                    </div>
                    <span className="shrink-0 whitespace-nowrap font-semibold text-zinc-200 tabular-nums">
                      {overInfo.runs} run{overInfo.runs === 1 ? '' : 's'}
                      {overInfo.wickets > 0 ? ` · ${overInfo.wickets} wkt` : ''}
                    </span>
                  </div>
                )}

                <article
                  className={cn(
                    'flex items-start gap-3 px-3.5 py-3.5 sm:gap-3.5 sm:px-4 transition-colors hover:bg-white/[0.02]',
                    ball.isWicket && 'bg-[#ef4444]/[0.05]',
                    ball.runsBatter === 6 && 'bg-[#f59e0b]/[0.04]',
                  )}
                >
                  {/* Over & Ball Badge */}
                  <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                    <span
                      className={cn(
                        'flex h-8 min-w-8 items-center justify-center rounded-xl border px-2 text-xs font-bold tabular-nums',
                        getBallChipTone({
                          isWicket: ball.isWicket,
                          isSix: ball.runsBatter === 6,
                          isBoundary: ball.runsBatter === 4,
                          isExtra: Boolean(ball.extraType),
                        }),
                      )}
                    >
                      {chip}
                    </span>
                    <span className="text-[11px] font-medium text-zinc-500 tabular-nums">
                      {ball.overLabel}
                    </span>
                  </div>

                  {/* Commentary Body */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-zinc-100">
                        {ball.bowler}
                        <span className="mx-1.5 font-normal text-zinc-500">to</span>
                        {ball.striker}
                      </p>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {isKeyBall && (
                          <span className="flex items-center">
                            {ball.isWicket ? (
                              <AnimatedStumpsIcon size={16} shatter />
                            ) : (
                              <AnimatedCricketBall
                                size={14}
                                spinning
                                variant={ball.runsBatter === 6 ? 'six' : 'boundary'}
                              />
                            )}
                          </span>
                        )}
                        <span className="text-[11px] text-zinc-600 tabular-nums">
                          #{ball.seq}
                        </span>
                      </div>
                    </div>

                    {ball.commentary ? (
                      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-zinc-300">
                        <MatchMindIcon size={12} className="mt-0.5 shrink-0 text-[#4285f4]" />
                        <span>{ball.commentary}</span>
                      </p>
                    ) : isCompleted ? (
                      <p className="text-xs leading-relaxed text-zinc-400">
                        {formatArchivedBallOutcome(ball)}
                      </p>
                    ) : (
                      <p className="text-[11px] italic text-zinc-500">
                        Generating live commentary...
                      </p>
                    )}

                    {ball.isWicket && ball.dismissedBatter && (
                      <p className="text-[11px] font-medium text-[#fca5a5]">
                        Wicket: {ball.dismissedBatter}
                        {ball.wicketKind ? ` (${ball.wicketKind.replace('_', ' ')})` : ''}
                      </p>
                    )}
                  </div>
                </article>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
