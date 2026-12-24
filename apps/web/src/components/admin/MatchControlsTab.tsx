import { useState } from 'react';
import { Pause, Play, Plus, RotateCcw, Zap } from 'lucide-react';
import type { CustomOutcome, ScorecardDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

interface MatchControlsTabProps {
  matchId: string;
  token: string;
  scorecard: ScorecardDTO | null;
  onMatchCreated: (newMatchId: string) => void;
}

const CUSTOM_OUTCOMES: Array<{ outcome: CustomOutcome; label: string; sub: string; cls: string }> = [
  { outcome: '0', label: '0', sub: 'Dot', cls: 'border-white/[0.08] bg-[#161b22] text-zinc-200 hover:border-white/[0.20]' },
  { outcome: '1', label: '1', sub: 'Single', cls: 'border-white/[0.08] bg-[#161b22] text-zinc-200 hover:border-white/[0.20]' },
  { outcome: '2', label: '2', sub: 'Double', cls: 'border-white/[0.08] bg-[#161b22] text-zinc-200 hover:border-white/[0.20]' },
  { outcome: '3', label: '3', sub: 'Triple', cls: 'border-white/[0.08] bg-[#161b22] text-zinc-200 hover:border-white/[0.20]' },
  { outcome: '4', label: '4', sub: 'Four', cls: 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/20' },
  { outcome: '6', label: '6', sub: 'Six', cls: 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fcd34d] hover:bg-[#f59e0b]/20' },
  { outcome: 'wicket', label: 'W', sub: 'Wicket', cls: 'border-[#ef4444]/40 bg-[#ef4444]/15 text-[#fca5a5] hover:bg-[#ef4444]/25' },
  { outcome: 'wide', label: 'WD', sub: 'Wide', cls: 'border-[#3b82f6]/35 bg-[#3b82f6]/12 text-[#93c5fd] hover:bg-[#3b82f6]/20' },
  { outcome: 'no_ball', label: 'NB', sub: 'No Ball', cls: 'border-[#3b82f6]/35 bg-[#3b82f6]/12 text-[#93c5fd] hover:bg-[#3b82f6]/20' },
];

export function MatchControlsTab({
  matchId,
  token,
  scorecard,
  onMatchCreated,
}: MatchControlsTabProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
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
      setFeedback({ ok: true, text: `${label} dispatched to live stream.` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof ApiError ? err.message : 'Action failed.' });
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
      setFeedback({ ok: true, text: `Created match "${res.match.id}".` });
      setNewId('');
      setNewTitle('');
      onMatchCreated(res.match.id);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof ApiError ? err.message : 'Failed to create match.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Simulation Deck */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Simulation Deck</h3>
            <p className="text-[11px] text-zinc-500">
              Control live deliveries and match state for {matchId}
            </p>
          </div>
          <span
            className={cn(
              'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
              scorecard?.isPaused
                ? 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fcd34d]'
                : 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]',
            )}
          >
            {scorecard?.isPaused ? 'Paused' : 'Running'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction({ action: 'ball' }, 'Random delivery')}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 text-xs font-semibold text-[#090b0f] hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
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
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.10] bg-[#161b22] py-2.5 text-xs font-semibold text-zinc-100 hover:bg-[#1c222b] transition-colors cursor-pointer disabled:opacity-50"
          >
            {scorecard?.isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {scorecard?.isPaused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction({ action: 'reset' }, 'Match reset')}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#ef4444]/35 bg-[#ef4444]/12 py-2.5 text-xs font-semibold text-[#fca5a5] hover:bg-[#ef4444]/20 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Custom Delivery Outcome
          </p>
          <div className="grid grid-cols-3 gap-2">
            {CUSTOM_OUTCOMES.map((item) => (
              <button
                key={item.outcome}
                type="button"
                disabled={busy}
                onClick={() =>
                  void runAction({ action: 'custom', outcome: item.outcome }, item.sub)
                }
                className={cn(
                  'rounded-xl border py-2.5 px-2 transition-colors cursor-pointer disabled:opacity-45 text-center',
                  item.cls,
                )}
              >
                <div className="text-sm font-bold tabular-nums">{item.label}</div>
                <div className="text-[10px] opacity-80">{item.sub}</div>
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <p
            role="status"
            className={cn(
              'rounded-xl border px-3 py-2 text-xs',
              feedback.ok
                ? 'border-[#4285f4]/30 bg-[#4285f4]/10 text-[#8ab4f8]'
                : 'border-[#ef4444]/30 bg-[#ef4444]/10 text-[#fca5a5]',
            )}
          >
            {feedback.text}
          </p>
        )}
      </section>

      {/* Create New Match */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-[#4285f4]" />
          <div>
            <h3 className="text-sm font-semibold text-white">Create New Match</h3>
            <p className="text-[11px] text-zinc-500">
              Launch a fresh match room with custom teams and overs limit
            </p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-[1fr_92px] gap-2.5">
            <div className="space-y-1">
              <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Match ID
              </label>
              <input
                type="text"
                required
                placeholder="ipl-final-2026"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                className="w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3 py-2 text-white placeholder:text-zinc-500 focus:border-white/[0.25] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Overs
              </label>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={oversLimit}
                onChange={(e) => setOversLimit(Number(e.target.value))}
                className="w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3 py-2 text-white tabular-nums focus:border-white/[0.25] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Match Title
            </label>
            <input
              type="text"
              required
              placeholder="India vs Australia - Series Decider"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3 py-2 text-white placeholder:text-zinc-500 focus:border-white/[0.25] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Team A
              </label>
              <input
                type="text"
                required
                value={teamA}
                onChange={(e) => setTeamA(e.target.value)}
                placeholder="Team A"
                className="w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3 py-2 text-white focus:border-white/[0.25] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                Team B
              </label>
              <input
                type="text"
                required
                value={teamB}
                onChange={(e) => setTeamB(e.target.value)}
                placeholder="Team B"
                className="w-full rounded-xl border border-white/[0.10] bg-[#161b22] px-3 py-2 text-white focus:border-white/[0.25] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-white py-2.5 text-xs font-semibold text-[#090b0f] hover:bg-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            Create Match Room
          </button>
        </form>
      </section>
    </div>
  );
}
