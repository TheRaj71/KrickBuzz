import { useState } from 'react';
import { Pause, Play, Plus, RotateCcw, ShieldCheck, Zap } from 'lucide-react';
import type { CustomOutcome, ScorecardDTO } from '@krikbuzz/shared';
import { api, ApiError } from '../../lib/api';

interface MatchControlsTabProps {
  matchId: string;
  token: string;
  scorecard: ScorecardDTO | null;
  onMatchCreated: (newMatchId: string) => void;
}

const CUSTOM_OUTCOMES: Array<{ outcome: CustomOutcome; label: string; cls: string }> = [
  { outcome: '0', label: 'DOT', cls: 'bg-white/10 border-white/15 text-slate-100' },
  { outcome: '1', label: '1', cls: 'bg-white/10 border-white/15 text-slate-100' },
  { outcome: '2', label: '2', cls: 'bg-white/10 border-white/15 text-slate-100' },
  { outcome: '3', label: '3', cls: 'bg-white/10 border-white/15 text-slate-100' },
  { outcome: '4', label: '4 FOUR', cls: 'bg-emerald-500/25 border-emerald-400/45 text-emerald-100' },
  { outcome: '6', label: '6 SIX', cls: 'bg-amber-400/25 border-amber-300/50 text-amber-100' },
  { outcome: 'wicket', label: 'WICKET', cls: 'bg-rose-500/25 border-rose-400/50 text-rose-100' },
  { outcome: 'wide', label: 'WIDE', cls: 'bg-sky-500/25 border-sky-400/45 text-sky-100' },
  { outcome: 'no_ball', label: 'NO BALL', cls: 'bg-sky-500/25 border-sky-400/45 text-sky-100' },
];

export function MatchControlsTab({
  matchId,
  token,
  scorecard,
  onMatchCreated,
}: MatchControlsTabProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [newId, setNewId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [teamA, setTeamA] = useState('India Legends');
  const [teamB, setTeamB] = useState('Australia Legends');
  const [oversLimit, setOversLimit] = useState(5);

  const runAction = async (
    payload: { action: 'ball' | 'custom' | 'pause' | 'resume' | 'reset'; outcome?: CustomOutcome },
    label: string,
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.simulate(matchId, token, payload);
      setFeedback(`${label} sent.`);
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.createMatch(token, {
        id: newId,
        title: newTitle,
        teamA,
        teamB,
        oversLimit,
      });
      setFeedback(`Created match '${res.match.id}'`);
      setNewId('');
      setNewTitle('');
      onMatchCreated(res.match.id);
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Failed to create match.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-amber-300" />
          <h3 className="font-display text-sm font-bold text-white">
            Match Simulation ({matchId})
          </h3>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction({ action: 'ball' }, 'Random ball')}
            className="glass-btn flex items-center justify-center gap-1 rounded-2xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5" />
            Next Ball
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void runAction(
                { action: scorecard?.isPaused ? 'resume' : 'pause' },
                scorecard?.isPaused ? 'Resume' : 'Pause',
              )
            }
            className="glass-pill flex items-center justify-center gap-1 rounded-2xl py-2.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer disabled:opacity-50"
          >
            {scorecard?.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {scorecard?.isPaused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction({ action: 'reset' }, 'Match reset')}
            className="rounded-2xl border border-rose-400/35 bg-rose-500/15 flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/25 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-wider text-slate-400 mb-2">
            Trigger Custom Delivery
          </p>
          <div className="grid grid-cols-3 gap-2">
            {CUSTOM_OUTCOMES.map((item) => (
              <button
                key={item.outcome}
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction({ action: 'custom', outcome: item.outcome }, item.label)
                }
                className={`rounded-2xl border py-2.5 text-xs font-bold tabular-nums transition hover:brightness-110 active:scale-[0.97] cursor-pointer disabled:opacity-45 ${item.cls}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <p role="status" className="text-xs text-emerald-200">
            {feedback}
          </p>
        )}
      </section>

      <section className="glass rounded-3xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Plus className="h-4 w-4 text-emerald-300" />
          <h3 className="font-display text-sm font-bold text-white">Create New Match</h3>
        </div>
        <form onSubmit={handleCreate} className="space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="match-id"
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              className="rounded-2xl border border-white/15 bg-black/30 px-3 py-2 text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={50}
              required
              value={oversLimit}
              onChange={(e) => setOversLimit(Number(e.target.value))}
              className="rounded-2xl border border-white/15 bg-black/30 px-3 py-2 text-white focus:border-emerald-400/60 focus:outline-none"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Match title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full rounded-2xl border border-white/15 bg-black/30 px-3 py-2 text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={teamA}
              onChange={(e) => setTeamA(e.target.value)}
              placeholder="Team A"
              className="rounded-2xl border border-white/15 bg-black/30 px-3 py-2 text-white focus:border-emerald-400/60 focus:outline-none"
            />
            <input
              type="text"
              required
              value={teamB}
              onChange={(e) => setTeamB(e.target.value)}
              placeholder="Team B"
              className="rounded-2xl border border-white/15 bg-black/30 px-3 py-2 text-white focus:border-emerald-400/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="glass-btn w-full rounded-2xl py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Create Match
          </button>
        </form>
      </section>
    </div>
  );
}
