import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Zap,
} from 'lucide-react';
import type { CustomOutcome, MatchSummaryDTO, ScorecardDTO } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface MatchControlsTabProps {
  matches: MatchSummaryDTO[];
  matchId: string;
  token: string;
  scorecard: ScorecardDTO | null;
  statusLabel: string;
  cooldownSec: number;
  onSelectMatch: (matchId: string) => void;
  onCooldownChanged: (nextSeconds: number) => void;
  onMatchCreated: (newMatchId: string) => void;
  onMatchStateChanged: () => void;
}

const CUSTOM_OUTCOMES: Array<{
  outcome: CustomOutcome;
  label: string;
  sub: string;
  cls: string;
}> = [
  {
    outcome: '0',
    label: '0',
    sub: 'Dot Ball',
    cls: 'border-white/[0.10] bg-[#161b22] text-zinc-100 hover:border-white/[0.24] hover:bg-[#1c222b]',
  },
  {
    outcome: '1',
    label: '1',
    sub: 'Single',
    cls: 'border-white/[0.10] bg-[#161b22] text-zinc-100 hover:border-white/[0.24] hover:bg-[#1c222b]',
  },
  {
    outcome: '2',
    label: '2',
    sub: 'Double',
    cls: 'border-white/[0.10] bg-[#161b22] text-zinc-100 hover:border-white/[0.24] hover:bg-[#1c222b]',
  },
  {
    outcome: '3',
    label: '3',
    sub: 'Triple',
    cls: 'border-white/[0.10] bg-[#161b22] text-zinc-100 hover:border-white/[0.24] hover:bg-[#1c222b]',
  },
  {
    outcome: '4',
    label: '4',
    sub: 'Boundary',
    cls: 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/22',
  },
  {
    outcome: '6',
    label: '6',
    sub: 'Maximum',
    cls: 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d] hover:bg-[#f59e0b]/22',
  },
  {
    outcome: 'wicket',
    label: 'W',
    sub: 'Wicket',
    cls: 'border-[#ef4444]/45 bg-[#ef4444]/15 text-[#fca5a5] hover:bg-[#ef4444]/25',
  },
  {
    outcome: 'wide',
    label: 'WD',
    sub: 'Wide',
    cls: 'border-[#4285f4]/30 bg-[#161b22] text-[#8ab4f8] hover:bg-[#4285f4]/15',
  },
  {
    outcome: 'no_ball',
    label: 'NB',
    sub: 'No Ball',
    cls: 'border-[#4285f4]/30 bg-[#161b22] text-[#8ab4f8] hover:bg-[#4285f4]/15',
  },
];

const COOLDOWN_PRESETS = [0, 5, 10, 15, 30, 60];

function formatCooldown(seconds: number): string {
  return seconds === 0 ? 'Off' : `${seconds}s`;
}

export function MatchControlsTab({
  matches,
  matchId,
  token,
  scorecard,
  statusLabel,
  cooldownSec,
  onSelectMatch,
  onCooldownChanged,
  onMatchCreated,
  onMatchStateChanged,
}: MatchControlsTabProps) {
  const [busy, setBusy] = useState(false);
  const [savingCooldown, setSavingCooldown] = useState(false);
  const [draftCooldown, setDraftCooldown] = useState<number>(cooldownSec);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [newId, setNewId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [teamA, setTeamA] = useState('India Legends');
  const [teamB, setTeamB] = useState('Australia Legends');
  const [oversLimit, setOversLimit] = useState(5);

  useEffect(() => {
    setDraftCooldown(cooldownSec);
  }, [matchId, cooldownSec]);

  const appliedCooldown = cooldownSec;
  const isCooldownDirty = draftCooldown !== appliedCooldown;
  const activeMatch = matches.find((m) => m.id === matchId) ?? null;

  const runAction = async (
    payload: { action: 'ball' | 'custom' | 'pause' | 'resume' | 'reset'; outcome?: CustomOutcome },
    label: string,
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.simulate(matchId, token, payload);
      setFeedback({ ok: true, text: `${label} dispatched to ${matchId}.` });
      onMatchStateChanged();
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof ApiError ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const applyCooldown = async (nextSec: number) => {
    const clamped = Math.max(0, Math.min(120, Math.round(nextSec)));
    setDraftCooldown(clamped);
    setSavingCooldown(true);
    setFeedback(null);
    try {
      const res = await api.setAdminChatCooldown(matchId, token, clamped);
      setDraftCooldown(res.cooldownSeconds);
      onCooldownChanged(res.cooldownSeconds);
      setFeedback({
        ok: true,
        text:
          res.cooldownSeconds === 0
            ? `Slow mode disabled for ${matchId}.`
            : `Live chat slow mode updated to ${res.cooldownSeconds}s for ${matchId}.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to update slow-mode cooldown.',
      });
    } finally {
      setSavingCooldown(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.createMatch(token, {
        id: newId.trim(),
        title: newTitle.trim(),
        teamA: teamA.trim(),
        teamB: teamB.trim(),
        oversLimit,
      });
      setFeedback({ ok: true, text: `Created match room "${res.match.id}".` });
      setNewId('');
      setNewTitle('');
      onMatchCreated(res.match.id);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Failed to create match.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Match Deck Header Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#11141a] px-5 py-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#4285f4]/30 bg-[#4285f4]/12 text-[#8ab4f8]">
            <Radio className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-[14px] font-semibold text-white">
                {activeMatch?.title ?? matchId}
              </p>
              <span
                className={cn(
                  'shrink-0 whitespace-nowrap inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                  statusLabel === 'Completed'
                    ? 'border-white/[0.14] bg-[#1c222b] text-zinc-300'
                    : statusLabel === 'Live'
                      ? 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]'
                      : 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]',
                )}
              >
                {statusLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              Operating room: <span className="font-medium text-zinc-200">{matchId}</span>
              {activeMatch ? ` · ${activeMatch.oversLimit} overs` : ''}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-[270px] shrink-0">
          <Select value={matchId} onValueChange={onSelectMatch}>
            <SelectTrigger aria-label="Select match room in Match Deck">
              <SelectValue placeholder="Choose match room" />
            </SelectTrigger>
            <SelectContent>
              {matches.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.meta?.teamACode ?? m.teamA.slice(0, 3).toUpperCase()} vs{' '}
                  {m.meta?.teamBCode ?? m.teamB.slice(0, 3).toUpperCase()} · {m.id}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={cn(
            'rounded-xl border px-4 py-2.5 text-[13px] font-medium',
            feedback.ok
              ? 'border-[#4285f4]/35 bg-[#4285f4]/12 text-[#8ab4f8]'
              : 'border-[#ef4444]/35 bg-[#ef4444]/12 text-[#fca5a5]',
          )}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        {/* Simulation Deck */}
        <section className="xl:col-span-7 rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-white">
                Ball-by-Ball Simulation Deck
              </h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                Dispatch deliveries and control live state for{' '}
                <span className="font-medium text-zinc-200">{matchId}</span>
              </p>
            </div>
            <span
              className={cn(
                'shrink-0 whitespace-nowrap inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold',
                statusLabel === 'Completed'
                  ? 'border-white/[0.14] bg-[#1c222b] text-zinc-300'
                  : statusLabel === 'Live'
                    ? 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8]'
                    : 'border-[#f59e0b]/40 bg-[#f59e0b]/12 text-[#fcd34d]',
              )}
            >
              {statusLabel === 'Live' ? 'Running Live' : statusLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <Button
              type="button"
              variant="accent"
              size="lg"
              disabled={busy}
              onClick={() => void runAction({ action: 'ball' }, 'Random delivery')}
              className="w-full"
            >
              <Zap className="h-4 w-4" />
              Next Ball
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={busy}
              onClick={() =>
                void runAction(
                  { action: scorecard?.isPaused ? 'resume' : 'pause' },
                  scorecard?.isPaused ? 'Resume match' : 'Pause match',
                )
              }
              className="w-full"
            >
              {scorecard?.isPaused ? (
                <>
                  <Play className="h-4 w-4 text-[#4285f4]" />
                  Resume Match
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4 text-[#f59e0b]" />
                  Pause Match
                </>
              )}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={busy}
              onClick={() => void runAction({ action: 'reset' }, 'Match reset')}
              className="w-full border-[#ef4444]/40 bg-[#ef4444]/10 text-[#fca5a5] hover:bg-[#ef4444]/20 hover:text-[#fecaca]"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Match
            </Button>
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Custom Delivery Outcome
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {CUSTOM_OUTCOMES.map((item) => (
                <button
                  key={item.outcome}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction({ action: 'custom', outcome: item.outcome }, item.sub)
                  }
                  className={cn(
                    'rounded-xl border px-3 py-3 transition-colors cursor-pointer disabled:opacity-45 text-center',
                    item.cls,
                  )}
                >
                  <div className="text-base font-bold tabular-nums">{item.label}</div>
                  <div className="mt-0.5 text-xs opacity-85">{item.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Live Chat Slow-Mode Cooldown Slider */}
          <div
            className={cn(
              'rounded-xl border p-4 space-y-3.5 transition-colors',
              isCooldownDirty
                ? 'border-[#f59e0b]/40 bg-[#161b22]'
                : 'border-white/[0.08] bg-[#161b22]',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#4285f4]" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[13px] font-semibold text-white">
                      Live Chat Slow-Mode Cooldown
                    </h3>
                    {isCooldownDirty && (
                      <span className="shrink-0 whitespace-nowrap inline-flex items-center rounded-full border border-[#f59e0b]/45 bg-[#f59e0b]/14 px-2 py-0.5 text-[11px] font-semibold text-[#fcd34d]">
                        Unsaved change
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400 tabular-nums">
                    <span>
                      Saved:{' '}
                      <strong className="text-zinc-100">
                        {formatCooldown(appliedCooldown)}
                      </strong>
                    </span>
                    {isCooldownDirty && (
                      <>
                        <ArrowRight className="h-3 w-3 text-[#fcd34d]" />
                        <span className="text-[#fcd34d]">
                          Pending:{' '}
                          <strong className="text-[#fcd34d]">
                            {formatCooldown(draftCooldown)}
                          </strong>
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <span
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-sm font-bold tabular-nums',
                  isCooldownDirty
                    ? 'border-[#f59e0b]/40 bg-[#0b0e13] text-[#fcd34d]'
                    : 'border-white/[0.10] bg-[#0b0e13] text-[#8ab4f8]',
                )}
              >
                {formatCooldown(draftCooldown)}
              </span>
            </div>

            <div className="space-y-2">
              <input
                type="range"
                min={0}
                max={120}
                step={1}
                value={draftCooldown}
                onChange={(e) => setDraftCooldown(Number(e.target.value))}
                aria-label="Slow-mode cooldown seconds slider"
                className="w-full h-2 cursor-pointer appearance-none rounded-full bg-[#090b0f] accent-[#4285f4]"
              />
              <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400 tabular-nums">
                <span>0s (Off)</span>
                <span>30s</span>
                <span>60s</span>
                <span>90s</span>
                <span>120s</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {COOLDOWN_PRESETS.map((sec) => {
                  const isDraftMatch = draftCooldown === sec;
                  const isSavedMatch = appliedCooldown === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={savingCooldown}
                      onClick={() => setDraftCooldown(sec)}
                      aria-pressed={isDraftMatch}
                      className={cn(
                        'rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-45',
                        isDraftMatch
                          ? isCooldownDirty
                            ? 'border-[#f59e0b] bg-[#f59e0b]/20 text-[#fcd34d]'
                            : 'border-[#4285f4] bg-[#4285f4] text-white'
                          : isSavedMatch
                            ? 'border-[#4285f4]/40 bg-[#4285f4]/12 text-[#8ab4f8] hover:bg-[#4285f4]/20'
                            : 'border-white/[0.10] bg-[#11141a] text-zinc-300 hover:bg-[#1c222b] hover:text-white',
                      )}
                    >
                      {formatCooldown(sec)}
                    </button>
                  );
                })}
              </div>

              <Button
                type="button"
                variant={isCooldownDirty ? 'accent' : 'secondary'}
                size="sm"
                disabled={savingCooldown || !isCooldownDirty}
                onClick={() => void applyCooldown(draftCooldown)}
              >
                {savingCooldown
                  ? 'Saving...'
                  : isCooldownDirty
                    ? 'Apply Cooldown'
                    : 'Applied'}
              </Button>
            </div>
          </div>
        </section>

        {/* Create New Match Room */}
        <section className="xl:col-span-5 rounded-2xl border border-white/[0.08] bg-[#11141a] p-5 space-y-4 h-fit">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#4285f4]/30 bg-[#4285f4]/12 text-[#8ab4f8]">
              <Plus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-white">
                Create Match Room
              </h2>
              <p className="text-xs text-zinc-400">
                Spin up a new live fixture with custom teams and overs
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_104px] gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-match-id"
                  className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Match ID
                </label>
                <Input
                  id="admin-match-id"
                  type="text"
                  required
                  placeholder="ipl-final-2026"
                  value={newId}
                  onChange={(e) => setNewId(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-match-overs"
                  className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Overs
                </label>
                <Input
                  id="admin-match-overs"
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={oversLimit}
                  onChange={(e) => setOversLimit(Number(e.target.value))}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-match-title"
                className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
              >
                Match Title
              </label>
              <Input
                id="admin-match-title"
                type="text"
                required
                placeholder="India vs Australia - Series Decider"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-team-a"
                  className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Team A
                </label>
                <Input
                  id="admin-team-a"
                  type="text"
                  required
                  value={teamA}
                  onChange={(e) => setTeamA(e.target.value)}
                  placeholder="Team A"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-team-b"
                  className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Team B
                </label>
                <Input
                  id="admin-team-b"
                  type="text"
                  required
                  value={teamB}
                  onChange={(e) => setTeamB(e.target.value)}
                  placeholder="Team B"
                />
              </div>
            </div>

            <Button type="submit" disabled={busy} size="lg" className="w-full">
              Create Match Room
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
