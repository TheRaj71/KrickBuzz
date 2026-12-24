import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye } from 'lucide-react';
import type { MatchSummaryDTO } from '@krikbuzz/shared';
import { TeamFlag } from '@/components/TeamFlag';
import { LivePulseDot } from '@/components/cricket/AnimatedCricketIcons';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { formatViewerCount, getMatchTeamDisplay } from '@/lib/formatters';

interface MatchStripProps {
  matches: MatchSummaryDTO[];
  activeMatchId: string;
  viewerCountsByMatch: Record<string, number>;
  onSelectMatch: (matchId: string) => void;
}

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Results' },
] as const;

type FilterKey = (typeof FILTER_TABS)[number]['key'];

export function MatchStrip({
  matches,
  activeMatchId,
  viewerCountsByMatch,
  onSelectMatch,
}: MatchStripProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState<FilterKey>('all');

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const filteredMatches = matches.filter((m) => {
    if (filter === 'all') return true;
    const { fixtureState } = getMatchTeamDisplay(m);
    if (filter === 'live') return fixtureState === 'live' || fixtureState === 'innings_break';
    return fixtureState === filter;
  });

  if (matches.length === 0) {
    return (
      <section
        aria-label="Loading matches"
        aria-busy="true"
        className="border-b border-white/[0.08] bg-[#0d1016]"
      >
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2 lg:px-5">
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-5 w-20 rounded-md" />
          <Skeleton className="h-5 w-20 rounded-md" />
          <Skeleton className="h-5 w-20 rounded-md" />
        </div>
        <div className="flex gap-2.5 overflow-hidden px-3 py-3 lg:px-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="w-[260px] shrink-0 rounded-xl border border-white/[0.08] bg-[#11141a] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-4 w-9 rounded-full" />
              </div>
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-16" />
              </div>
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-14" />
              </div>
              <Skeleton className="h-3 w-36" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Matches strip"
      className="border-b border-white/[0.08] bg-[#0d1016]"
    >
      {/* Compact Cricbuzz-style top quick-switch bar */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-3 py-1.5 lg:px-5">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none min-w-0">
          <span className="mr-2 shrink-0 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Matches
          </span>
          {matches.slice(0, 6).map((m) => {
            const codeA = m.meta?.teamACode ?? m.teamA.slice(0, 3).toUpperCase();
            const codeB = m.meta?.teamBCode ?? m.teamB.slice(0, 3).toUpperCase();
            const active = m.id === activeMatchId;
            const { fixtureState } = getMatchTeamDisplay(m);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMatch(m.id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-[#1c222b] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200',
                )}
              >
                <span className="tracking-tight">{codeA} vs {codeB}</span>
                {fixtureState === 'live' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4285f4]" />
                )}
                {fixtureState === 'upcoming' && (
                  <span className="text-[10px] text-zinc-500">Preview</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="hidden sm:flex items-center gap-1 shrink-0">
          {FILTER_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer',
                filter === t.key
                  ? 'bg-white text-[#090b0f]'
                  : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable match cards row */}
      <div className="relative px-3 py-2.5 lg:px-5">
        <div
          ref={scrollRef}
          className="flex items-stretch gap-2.5 overflow-x-auto scrollbar-none scroll-smooth pr-10"
        >
          {filteredMatches.map((m) => {
            const active = m.id === activeMatchId;
            const view = getMatchTeamDisplay(m);
            const viewers = viewerCountsByMatch[m.id] ?? m.viewerCount ?? 0;
            const format = m.meta?.format ?? 'T20';
            const matchLabel = m.meta?.matchNumber ?? `${m.oversLimit} ov`;
            const isLive = view.fixtureState === 'live' || view.fixtureState === 'innings_break';
            const isCompleted = view.fixtureState === 'completed';

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMatch(m.id)}
                data-testid={`match-chip-${m.id}`}
                className={cn(
                  'group relative flex w-[238px] sm:w-[252px] shrink-0 flex-col justify-between rounded-2xl border p-3 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-[#4285f4]/50 bg-[#161b22]'
                    : 'border-white/[0.08] bg-[#11141a] hover:border-white/[0.16] hover:bg-[#161b22]',
                )}
              >
                {/* Card top meta row */}
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="truncate font-medium text-zinc-400">
                    {matchLabel} · {m.meta?.series ? m.meta.series.split(',')[0] : m.title}
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                      format === 'TEST'
                        ? 'bg-[#ef4444]/15 text-[#fca5a5]'
                        : format === 'ODI'
                          ? 'bg-[#3b82f6]/15 text-[#93c5fd]'
                          : 'bg-[#1c222b] text-zinc-200',
                    )}
                  >
                    {format}
                  </span>
                </div>

                {/* Teams + scores */}
                <div className="mt-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamFlag team={m.teamA} code={m.meta?.teamACode} size="sm" />
                      <span className="truncate text-xs font-semibold text-zinc-100">
                        {m.meta?.teamACode ?? m.teamA}
                      </span>
                    </div>
                    {view.teamAScore ? (
                      <span className="shrink-0 text-xs font-bold text-white tabular-nums">
                        {view.teamAScore}{' '}
                        <span className="font-normal text-zinc-400">{view.teamAOvers}</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-zinc-500">—</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamFlag team={m.teamB} code={m.meta?.teamBCode} size="sm" />
                      <span className="truncate text-xs font-semibold text-zinc-100">
                        {m.meta?.teamBCode ?? m.teamB}
                      </span>
                    </div>
                    {view.teamBScore ? (
                      <span className="shrink-0 text-xs font-bold text-white tabular-nums">
                        {view.teamBScore}{' '}
                        <span className="font-normal text-zinc-400">{view.teamBOvers}</span>
                      </span>
                    ) : (
                      <span className="text-[10px] text-zinc-500">—</span>
                    )}
                  </div>
                </div>

                {/* Card footer status + viewer count */}
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 truncate text-[10px] font-medium',
                      isLive
                        ? 'text-[#4285f4]'
                        : isCompleted
                          ? 'text-[#93c5fd]'
                          : 'text-[#f59e0b]',
                    )}
                  >
                    {isLive && <LivePulseDot active tone="live" />}
                    <span className="truncate">{view.statusLine}</span>
                  </span>

                  <span
                    data-testid={`match-chip-viewers-${m.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 tabular-nums"
                  >
                    <Eye className="h-2.5 w-2.5 text-zinc-400" />
                    {formatViewerCount(viewers)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Desktop horizontal scroll controls */}
        <button
          type="button"
          onClick={() => scrollByAmount(-280)}
          aria-label="Scroll matches left"
          className="hidden lg:flex absolute left-1.5 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full border border-white/[0.12] bg-[#161b22] text-zinc-300 hover:bg-[#1c222b] hover:text-white transition-colors cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => scrollByAmount(280)}
          aria-label="Scroll matches right"
          className="hidden lg:flex absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 items-center justify-center rounded-full border border-white/[0.12] bg-[#161b22] text-zinc-300 hover:bg-[#1c222b] hover:text-white transition-colors cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
