import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Lock } from 'lucide-react';
import type {
  LeaderboardEntryDTO,
  PredictionBucket,
  PredictionDTO,
  ScorecardDTO,
  UserDTO,
} from '@krikbuzz/shared';
import { PREDICTION_BUCKETS } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface PredictRankProps {
  matchId: string;
  scorecard: ScorecardDTO | null;
  user: UserDTO | null;
  token: string | null;
  lastScoredTick: number;
  onRequireAuth: () => void;
  compact?: boolean;
}

const BUCKET_DESC: Record<PredictionBucket, string> = {
  '0-5': 'Tight over',
  '6-10': 'Balanced',
  '11+': 'Big hitting',
};

export function PredictRank({
  matchId,
  scorecard,
  user,
  token,
  lastScoredTick,
  onRequireAuth,
  compact = false,
}: PredictRankProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDTO[]>([]);
  const [myPreds, setMyPreds] = useState<PredictionDTO[]>([]);
  const [selectedOver, setSelectedOver] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const targetInnings: 1 | 2 =
    scorecard?.status === 'innings_break' ? 2 : (scorecard?.innings ?? 1);
  const openStartOver = scorecard?.nextPredictableOver ?? null;

  useEffect(() => {
    if (openStartOver !== null) {
      setSelectedOver((prev) => (prev < openStartOver ? openStartOver : prev));
    }
  }, [openStartOver, targetInnings]);

  const loadData = useCallback(async () => {
    try {
      const lb = await api.getLeaderboard(matchId);
      setLeaderboard(lb.leaderboard);
    } catch {
      // keep existing
    }
    if (token) {
      try {
        const mine = await api.getMyPredictions(matchId, token);
        setMyPreds(mine.predictions);
      } catch {
        // keep existing
      }
    } else {
      setMyPreds([]);
    }
  }, [matchId, token]);

  useEffect(() => {
    void loadData();
  }, [loadData, lastScoredTick]);

  const existingForSelected = myPreds.find(
    (p) => p.innings === targetInnings && p.over === selectedOver,
  );

  const handlePredict = async (bucket: PredictionBucket) => {
    if (!token || !user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.submitPrediction(matchId, token, targetInnings, selectedOver, bucket);
      setFeedback({
        kind: 'ok',
        text: `Locked ${bucket} runs for Inn ${targetInnings}, Over ${selectedOver}.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to submit prediction.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const overChoices: number[] = [];
  if (scorecard && openStartOver !== null) {
    for (let o = openStartOver; o <= Math.min(scorecard.oversLimit, openStartOver + 3); o++) {
      overChoices.push(o);
    }
  }

  return (
    <div className={cn('space-y-4', compact && 'space-y-3')}>
      {/* Prediction Card */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-white">
              Over Runs Prediction
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Exact match <strong className="text-[#4285f4] tabular-nums">+10 pts</strong> · Adjacent{' '}
              <strong className="text-[#f59e0b] tabular-nums">+3 pts</strong>
            </p>
          </div>
          <span className="rounded-full border border-white/[0.08] bg-[#161b22] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300 tabular-nums">
            Inn {targetInnings}
          </span>
        </div>

        {overChoices.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#161b22] p-3 text-xs text-zinc-400">
            <Lock className="h-4 w-4 text-zinc-500 shrink-0" />
            <span>No upcoming overs open for predictions right now.</span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {overChoices.map((ov) => {
                const already = myPreds.some((p) => p.innings === targetInnings && p.over === ov);
                const active = selectedOver === ov;
                return (
                  <button
                    key={ov}
                    type="button"
                    onClick={() => {
                      setSelectedOver(ov);
                      setFeedback(null);
                    }}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                      active
                        ? 'border-white bg-white text-[#090b0f]'
                        : 'border-white/[0.08] bg-[#161b22] text-zinc-300 hover:bg-[#1c222b]',
                    )}
                  >
                    <span>Over {ov}</span>
                    {already && (
                      <CheckCircle2
                        className={cn('h-3 w-3', active ? 'text-[#4285f4]' : 'text-[#4285f4]')}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {existingForSelected ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#4285f4]/30 bg-[#4285f4]/10 p-3 text-xs text-[#8ab4f8]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  Locked <strong>{existingForSelected.bucket}</strong> runs for Over{' '}
                  {existingForSelected.over}. Waiting for the over to complete.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {PREDICTION_BUCKETS.map((bucket) => (
                  <button
                    key={bucket}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handlePredict(bucket)}
                    className="rounded-xl border border-white/[0.10] bg-[#161b22] px-2 py-3.5 text-center transition-colors hover:border-[#4285f4]/50 hover:bg-[#4285f4]/10 disabled:opacity-50 cursor-pointer"
                  >
                    <div className="text-lg font-bold tracking-tight text-white tabular-nums">
                      {bucket}
                    </div>
                    <div className="mt-0.5 text-[10px] font-medium text-zinc-400">
                      {BUCKET_DESC[bucket]}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {feedback && (
          <p
            role="status"
            className={cn(
              'rounded-xl border px-3 py-2 text-xs',
              feedback.kind === 'ok'
                ? 'border-[#4285f4]/30 bg-[#4285f4]/10 text-[#8ab4f8]'
                : 'border-[#ef4444]/30 bg-[#ef4444]/10 text-[#fca5a5]',
            )}
          >
            {feedback.text}
          </p>
        )}
      </section>

      {/* Your Recent Picks */}
      {!compact && user && myPreds.length > 0 && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
          <div className="border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
            <h3 className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
              Your Predictions
            </h3>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {[...myPreds].reverse().slice(0, 8).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between px-4 py-2.5 text-xs tabular-nums"
              >
                <span className="text-zinc-300">
                  Inn {p.innings} · Over {p.over}{' '}
                  <span className="mx-1 text-zinc-600">·</span>
                  <strong className="text-white">{p.bucket}</strong>
                </span>
                {p.pointsAwarded === null ? (
                  <span className="text-[11px] font-medium text-[#f59e0b]">Pending</span>
                ) : (
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      p.pointsAwarded === 10
                        ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]'
                        : p.pointsAwarded === 3
                          ? 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fcd34d]'
                          : 'border-white/[0.08] bg-[#161b22] text-zinc-400',
                    )}
                  >
                    {p.actualRuns} runs · +{p.pointsAwarded}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Leaderboard */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#f59e0b]" />
            <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-200">
              Live Leaderboard
            </h2>
          </div>
          <span className="text-[11px] text-zinc-500 tabular-nums">
            {leaderboard.length} player{leaderboard.length === 1 ? '' : 's'}
          </span>
        </div>

        {leaderboard.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-zinc-500">
            No predictions scored yet in this match cycle.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-white/[0.06] hover:bg-transparent">
                <TableHead className="w-12 text-[10px] uppercase tracking-wider text-zinc-500">
                  Rank
                </TableHead>
                <TableHead className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Player
                </TableHead>
                {!compact && (
                  <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">
                    Exact / Close
                  </TableHead>
                )}
                <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">
                  Pts
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {leaderboard.slice(0, compact ? 5 : 50).map((entry) => {
                const isMe = user && entry.userId === user.id;
                const rankBadge =
                  entry.rank === 1
                    ? 'bg-[#f59e0b]/20 text-[#fcd34d] border-[#f59e0b]/40'
                    : entry.rank === 2
                      ? 'bg-zinc-200/15 text-zinc-100 border-zinc-300/30'
                      : entry.rank === 3
                        ? 'bg-[#f97316]/18 text-[#fdba74] border-[#f97316]/35'
                        : 'bg-[#161b22] text-zinc-400 border-white/[0.08]';

                return (
                  <TableRow
                    key={entry.userId}
                    className={cn('border-white/[0.06]', isMe && 'bg-[#4285f4]/[0.06]')}
                  >
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-md border text-[11px] font-bold tabular-nums',
                          rankBadge,
                        )}
                      >
                        {entry.rank}
                      </span>
                    </TableCell>
                    <TableCell>
                      <p className="text-xs font-medium text-zinc-100 truncate">
                        {entry.name}
                        {isMe && (
                          <span className="ml-1.5 text-[10px] font-semibold text-[#4285f4]">
                            You
                          </span>
                        )}
                      </p>
                      {compact && (
                        <p className="text-[10px] text-zinc-500 tabular-nums">
                          {entry.exactHits} exact · {entry.predictionsCount} picks
                        </p>
                      )}
                    </TableCell>
                    {!compact && (
                      <TableCell className="text-right text-xs text-zinc-400 tabular-nums">
                        {entry.exactHits} / {entry.adjacentHits}
                      </TableCell>
                    )}
                    <TableCell className="text-right text-sm font-bold text-[#4285f4] tabular-nums">
                      {entry.points}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
