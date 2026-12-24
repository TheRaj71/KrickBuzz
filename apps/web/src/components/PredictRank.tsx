import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Lock, Trophy } from 'lucide-react';
import type {
  LeaderboardEntryDTO,
  PredictionBucket,
  PredictionDTO,
  ScorecardDTO,
  UserDTO,
} from '@krikbuzz/shared';
import { PREDICTION_BUCKETS } from '@krikbuzz/shared';
import { api, ApiError } from '../lib/api';

interface PredictRankProps {
  matchId: string;
  scorecard: ScorecardDTO | null;
  user: UserDTO | null;
  token: string | null;
  lastScoredTick: number;
  onRequireAuth: () => void;
}

const BUCKET_DESC: Record<PredictionBucket, string> = {
  '0-5': 'Tight over',
  '6-10': 'Balanced over',
  '11+': 'Big hitting',
};

export function PredictRank({
  matchId,
  scorecard,
  user,
  token,
  lastScoredTick,
  onRequireAuth,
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
        text: `Locked in ${bucket} runs for Inn ${targetInnings}, Over ${selectedOver}!`,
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
    <div className="space-y-4">
      {/* Prediction Card */}
      <section className="glass rounded-3xl p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-white">Predict Next Over Runs</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Exact bucket: <span className="text-emerald-300 font-semibold">+10 pts</span> · Adjacent:{' '}
              <span className="text-amber-200 font-semibold">+3 pts</span>
            </p>
          </div>
          <span className="glass-pill rounded-full px-2.5 py-1 text-[10px] font-semibold text-slate-200">
            Inn {targetInnings}
          </span>
        </div>

        {overChoices.length === 0 ? (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-black/20 border border-white/10 p-3 text-xs text-slate-300">
            <Lock className="h-4 w-4 text-slate-400 shrink-0" />
            <span>No upcoming overs open for prediction right now.</span>
          </div>
        ) : (
          <>
            <div className="mt-3 flex items-center gap-2 overflow-x-auto scrollbar-none">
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
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold tabular-nums transition shrink-0 cursor-pointer border ${
                      active
                        ? 'bg-emerald-400/25 border-emerald-300/60 text-emerald-100'
                        : 'bg-white/5 border-white/12 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    Over {ov} {already ? '✓' : ''}
                  </button>
                );
              })}
            </div>

            {existingForSelected ? (
              <div className="mt-3 flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 p-3 text-xs text-emerald-100">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  You predicted <strong>{existingForSelected.bucket}</strong> runs for Over{' '}
                  {existingForSelected.over}. Waiting for the over to finish!
                </span>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {PREDICTION_BUCKETS.map((bucket) => (
                  <button
                    key={bucket}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handlePredict(bucket)}
                    className="group rounded-2xl border border-white/15 bg-white/[0.06] px-2 py-3.5 text-center transition hover:border-emerald-300/55 hover:bg-emerald-500/18 active:scale-[0.98] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-400"
                  >
                    <div className="font-display text-lg font-bold text-white tabular-nums group-hover:text-emerald-200">
                      {bucket}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{BUCKET_DESC[bucket]}</div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {feedback && (
          <p
            role="status"
            className={`mt-3 rounded-2xl border px-3 py-2 text-xs ${
              feedback.kind === 'ok'
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                : 'border-rose-400/35 bg-rose-500/15 text-rose-100'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </section>

      {/* My Predictions History */}
      {user && myPreds.length > 0 && (
        <section className="glass rounded-3xl p-4">
          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-300">
            Your Predictions
          </h3>
          <div className="mt-2.5 space-y-1.5">
            {[...myPreds].reverse().slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl bg-black/20 border border-white/10 px-3 py-2 text-xs tabular-nums"
              >
                <span className="text-slate-200">
                  Inn {p.innings} · Ov {p.over} — <strong>{p.bucket}</strong>
                </span>
                {p.pointsAwarded === null ? (
                  <span className="text-[11px] text-amber-200">Pending</span>
                ) : (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      p.pointsAwarded === 10
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : p.pointsAwarded === 3
                          ? 'bg-amber-500/25 text-amber-200'
                          : 'bg-white/10 text-slate-400'
                    }`}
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
      <section className="glass rounded-3xl p-4">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-300" />
          <h2 className="font-display text-sm font-bold text-white">Live Leaderboard</h2>
        </div>

        {leaderboard.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">
            No predictions yet for this match cycle. Be the first on the board!
          </p>
        ) : (
          <div className="mt-3 space-y-1.5">
            {leaderboard.map((entry) => {
              const rankCls =
                entry.rank === 1
                  ? 'border-amber-300/45 bg-amber-400/15'
                  : entry.rank === 2
                    ? 'border-slate-300/35 bg-white/10'
                    : entry.rank === 3
                      ? 'border-orange-300/30 bg-orange-500/10'
                      : 'border-white/10 bg-black/15';
              const isMe = user && entry.userId === user.id;
              return (
                <div
                  key={entry.userId}
                  className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-xs ${rankCls} ${
                    isMe ? 'ring-1 ring-emerald-400/60' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-display text-sm font-bold text-white w-5 text-center tabular-nums">
                      {entry.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {entry.name} {isMe && <span className="text-[10px] text-emerald-300">(You)</span>}
                      </p>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        {entry.exactHits} exact · {entry.adjacentHits} close · {entry.predictionsCount} total
                      </p>
                    </div>
                  </div>
                  <span className="font-display text-base font-bold text-emerald-300 tabular-nums shrink-0">
                    {entry.points}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
