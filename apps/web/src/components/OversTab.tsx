import { useEffect, useMemo, useState } from 'react';
import { formatBallChip, type BallDTO } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';
import { getBallChipTone } from '@/lib/formatters';

interface OversTabProps {
  balls: BallDTO[];
  teamA: string;
  teamB: string;
}

interface OverSummaryRow {
  innings: 1 | 2;
  over: number;
  bowler: string;
  runs: number;
  wickets: number;
  balls: BallDTO[];
}

export function OversTab({ balls, teamA, teamB }: OversTabProps) {
  const inningsAvailable = useMemo(() => {
    const set = new Set<1 | 2>();
    for (const b of balls) set.add(b.innings);
    return Array.from(set).sort((a, b) => a - b);
  }, [balls]);

  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(1);

  useEffect(() => {
    if (inningsAvailable.length > 0 && !inningsAvailable.includes(selectedInnings)) {
      setSelectedInnings(inningsAvailable[inningsAvailable.length - 1] ?? 1);
    }
  }, [inningsAvailable, selectedInnings]);

  const rows = useMemo<OverSummaryRow[]>(() => {
    const map = new Map<number, OverSummaryRow>();
    for (const b of balls) {
      if (b.innings !== selectedInnings) continue;
      const existing = map.get(b.over) ?? {
        innings: b.innings,
        over: b.over,
        bowler: b.bowler,
        runs: 0,
        wickets: 0,
        balls: [],
      };
      existing.runs += b.totalRuns;
      if (b.isWicket) existing.wickets += 1;
      existing.bowler = b.bowler;
      existing.balls.push(b);
      map.set(b.over, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.over - a.over);
  }, [balls, selectedInnings]);

  const maxRuns = Math.max(1, ...rows.map((r) => r.runs));

  if (balls.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-1.5">
        <p className="text-sm font-semibold text-zinc-200">No Overs Bowled Yet</p>
        <p className="text-xs text-zinc-500">
          Over-by-over summaries and run volume bars appear as deliveries are recorded.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {inningsAvailable.length > 1 && (
        <div className="inline-flex rounded-full border border-white/[0.08] bg-[#11141a] p-1 gap-1">
          {inningsAvailable.map((inn) => (
            <button
              key={inn}
              type="button"
              onClick={() => setSelectedInnings(inn)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                selectedInnings === inn
                  ? 'bg-white text-[#090b0f]'
                  : 'text-zinc-400 hover:text-zinc-200',
              )}
            >
              Inn {inn} ({inn === 1 ? teamA : teamB})
            </button>
          ))}
        </div>
      )}

      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] divide-y divide-white/[0.06] overflow-hidden">
        <div className="flex items-center justify-between bg-[#161b22] px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
          <span>Over-by-Over Breakdown</span>
          <span className="tabular-nums">{rows.length} overs</span>
        </div>

        {rows.map((row) => {
          const widthPct = Math.max(6, Math.round((row.runs / maxRuns) * 100));
          return (
            <div
              key={`${row.innings}-${row.over}`}
              className="grid gap-2.5 px-4 py-3 sm:grid-cols-[72px_130px_1fr_110px] sm:items-center"
            >
              <div className="flex items-center justify-between sm:block">
                <span className="text-xs font-bold text-white tabular-nums">
                  Ov {row.over}
                </span>
                <span className="text-[11px] font-semibold text-zinc-300 tabular-nums sm:hidden">
                  {row.runs} run{row.runs === 1 ? '' : 's'}
                  {row.wickets > 0 ? ` · ${row.wickets}W` : ''}
                </span>
              </div>

              <div className="truncate text-xs text-zinc-400">{row.bowler}</div>

              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                {row.balls.map((b) => (
                  <span
                    key={`${b.cycle}-${b.seq}`}
                    className={cn(
                      'inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums',
                      getBallChipTone({
                        isWicket: b.isWicket,
                        isSix: b.runsBatter === 6,
                        isBoundary: b.runsBatter === 4,
                        isExtra: Boolean(b.extraType),
                      }),
                    )}
                  >
                    {formatBallChip(b)}
                  </span>
                ))}
              </div>

              <div className="hidden sm:flex flex-col items-end gap-1">
                <span className="text-xs font-semibold text-white tabular-nums">
                  {row.runs} run{row.runs === 1 ? '' : 's'}
                  {row.wickets > 0 && (
                    <span className="ml-1 text-[#fca5a5]">{row.wickets}W</span>
                  )}
                </span>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1c222b]">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      row.wickets > 0
                        ? 'bg-[#ef4444]'
                        : row.runs >= 12
                          ? 'bg-[#f59e0b]'
                          : 'bg-[#4285f4]',
                    )}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
