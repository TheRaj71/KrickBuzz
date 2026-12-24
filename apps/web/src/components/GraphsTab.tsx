import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BallDTO, ScorecardDTO } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';

interface GraphsTabProps {
  balls: BallDTO[];
  scorecard: ScorecardDTO | null;
  teamA: string;
  teamB: string;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#161b22',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: '12px',
  color: '#f4f4f5',
  fontSize: '12px',
};

export function GraphsTab({ balls, scorecard, teamA, teamB }: GraphsTabProps) {
  const [manhattanInn, setManhattanInn] = useState<'all' | 1 | 2>('all');

  const analytics = useMemo(() => {
    const inn1Map = new Map<number, { runs: number; wickets: number; legalBalls: number }>();
    const inn2Map = new Map<number, { runs: number; wickets: number; legalBalls: number }>();

    const breakdown1 = { dots: 0, ones: 0, twos: 0, threes: 0, fours: 0, sixes: 0, extras: 0 };
    const breakdown2 = { dots: 0, ones: 0, twos: 0, threes: 0, fours: 0, sixes: 0, extras: 0 };

    let maxOver = 0;
    for (const b of balls) {
      maxOver = Math.max(maxOver, b.over);
      const map = b.innings === 1 ? inn1Map : inn2Map;
      const entry = map.get(b.over) ?? { runs: 0, wickets: 0, legalBalls: 0 };
      entry.runs += b.totalRuns;
      if (b.isWicket) entry.wickets += 1;
      if (b.isLegal) entry.legalBalls += 1;
      map.set(b.over, entry);

      const bk = b.innings === 1 ? breakdown1 : breakdown2;
      if (b.extraType) bk.extras += b.runsExtras;
      if (b.runsBatter === 6) bk.sixes += 1;
      else if (b.runsBatter === 4) bk.fours += 1;
      else if (b.runsBatter === 3) bk.threes += 1;
      else if (b.runsBatter === 2) bk.twos += 1;
      else if (b.runsBatter === 1) bk.ones += 1;
      else if (!b.extraType && b.runsBatter === 0) bk.dots += 1;
    }

    const manhattan: Array<{
      over: string;
      overNum: number;
      inn1Runs: number;
      inn1Wickets: number;
      inn2Runs: number;
      inn2Wickets: number;
    }> = [];

    const worm: Array<{
      over: string;
      inn1Total: number | null;
      inn2Total: number | null;
    }> = [{ over: '0', inn1Total: inn1Map.size > 0 ? 0 : null, inn2Total: inn2Map.size > 0 ? 0 : null }];

    const runRates: Array<{
      over: string;
      crr1: number | null;
      crr2: number | null;
      rrr2: number | null;
    }> = [];

    let cum1 = 0;
    let legal1 = 0;
    let cum2 = 0;
    let legal2 = 0;
    const totalBallsLimit = (scorecard?.oversLimit ?? maxOver) * 6;
    const target = scorecard?.target ?? (inn1Map.size > 0 ? Array.from(inn1Map.values()).reduce((s, v) => s + v.runs, 0) + 1 : null);

    for (let ov = 1; ov <= maxOver; ov++) {
      const o1 = inn1Map.get(ov);
      const o2 = inn2Map.get(ov);

      if (o1) {
        cum1 += o1.runs;
        legal1 += o1.legalBalls;
      }
      if (o2) {
        cum2 += o2.runs;
        legal2 += o2.legalBalls;
      }

      manhattan.push({
        over: String(ov),
        overNum: ov,
        inn1Runs: o1?.runs ?? 0,
        inn1Wickets: o1?.wickets ?? 0,
        inn2Runs: o2?.runs ?? 0,
        inn2Wickets: o2?.wickets ?? 0,
      });

      worm.push({
        over: String(ov),
        inn1Total: o1 ? cum1 : null,
        inn2Total: o2 ? cum2 : null,
      });

      const remBalls2 = Math.max(0, totalBallsLimit - legal2);
      const rrr2 =
        o2 && target !== null && remBalls2 > 0
          ? Number((((target - cum2) * 6) / remBalls2).toFixed(2))
          : null;

      runRates.push({
        over: String(ov),
        crr1: o1 && legal1 > 0 ? Number(((cum1 * 6) / legal1).toFixed(2)) : null,
        crr2: o2 && legal2 > 0 ? Number(((cum2 * 6) / legal2).toFixed(2)) : null,
        rrr2: rrr2 !== null && rrr2 >= 0 ? rrr2 : null,
      });
    }

    const scoringBreakdown = [
      { label: 'Dots', inn1: breakdown1.dots, inn2: breakdown2.dots },
      { label: '1s', inn1: breakdown1.ones, inn2: breakdown2.ones },
      { label: '2s', inn1: breakdown1.twos, inn2: breakdown2.twos },
      { label: '3s', inn1: breakdown1.threes, inn2: breakdown2.threes },
      { label: '4s', inn1: breakdown1.fours, inn2: breakdown2.fours },
      { label: '6s', inn1: breakdown1.sixes, inn2: breakdown2.sixes },
      { label: 'Extras', inn1: breakdown1.extras, inn2: breakdown2.extras },
    ];

    return {
      manhattan,
      worm,
      runRates,
      scoringBreakdown,
      hasInn1: inn1Map.size > 0,
      hasInn2: inn2Map.size > 0,
    };
  }, [balls, scorecard]);

  if (balls.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-1.5">
        <p className="text-sm font-semibold text-zinc-200">No Analytics Data Yet</p>
        <p className="text-xs text-zinc-500">
          Manhattan bars, worm progression, run rate curves, and scoring breakdowns populate live during the match.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {/* Manhattan Chart */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white tracking-tight">Manhattan</h3>
            <p className="text-[11px] text-zinc-500">
              Runs per over (red highlights wicket overs in single-innings view)
            </p>
          </div>
          {analytics.hasInn2 && (
            <div className="inline-flex rounded-full border border-white/[0.08] bg-[#161b22] p-0.5 text-[10px]">
              {(['all', 1, 2] as const).map((k) => (
                <button
                  key={String(k)}
                  type="button"
                  onClick={() => setManhattanInn(k)}
                  className={cn(
                    'rounded-full px-2.5 py-1 font-semibold cursor-pointer transition-colors',
                    manhattanInn === k ? 'bg-white text-[#090b0f]' : 'text-zinc-400 hover:text-white',
                  )}
                >
                  {k === 'all' ? 'Compare' : `Inn ${k}`}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.manhattan} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="over" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Legend wrapperStyle={{ fontSize: '11px', color: '#a1a1aa' }} />
              {(manhattanInn === 'all' || manhattanInn === 1) && (
                <Bar dataKey="inn1Runs" name={`${teamA} (Inn 1)`} fill="#4285f4" radius={[4, 4, 0, 0]}>
                  {manhattanInn === 1 &&
                    analytics.manhattan.map((entry) => (
                      <Cell
                        key={`c1-${entry.overNum}`}
                        fill={entry.inn1Wickets > 0 ? '#ef4444' : '#4285f4'}
                      />
                    ))}
                </Bar>
              )}
              {analytics.hasInn2 && (manhattanInn === 'all' || manhattanInn === 2) && (
                <Bar dataKey="inn2Runs" name={`${teamB} (Inn 2)`} fill="#3b82f6" radius={[4, 4, 0, 0]}>
                  {manhattanInn === 2 &&
                    analytics.manhattan.map((entry) => (
                      <Cell
                        key={`c2-${entry.overNum}`}
                        fill={entry.inn2Wickets > 0 ? '#ef4444' : '#3b82f6'}
                      />
                    ))}
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Worm Progression Chart */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white tracking-tight">Worm Progression</h3>
          <p className="text-[11px] text-zinc-500">Cumulative runs across overs</p>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics.worm} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="over" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '11px', color: '#a1a1aa' }} />
              {analytics.hasInn1 && (
                <Line
                  type="monotone"
                  dataKey="inn1Total"
                  name={`${teamA} (Inn 1)`}
                  stroke="#4285f4"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                />
              )}
              {analytics.hasInn2 && (
                <Line
                  type="monotone"
                  dataKey="inn2Total"
                  name={`${teamB} (Inn 2)`}
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Run Rate Progression */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-white tracking-tight">Run Rate Progression</h3>
          <p className="text-[11px] text-zinc-500">Current vs required run rate per over</p>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics.runRates} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="over" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend wrapperStyle={{ fontSize: '11px', color: '#a1a1aa' }} />
              {analytics.hasInn1 && (
                <Line
                  type="monotone"
                  dataKey="crr1"
                  name="Inn 1 CRR"
                  stroke="#4285f4"
                  strokeWidth={2}
                  dot={false}
                />
              )}
              {analytics.hasInn2 && (
                <Line
                  type="monotone"
                  dataKey="crr2"
                  name="Inn 2 CRR"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={false}
                />
              )}
              {analytics.hasInn2 && (
                <Line
                  type="monotone"
                  dataKey="rrr2"
                  name="Required RR"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Scoring Breakdown */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3 xl:col-span-2">
        <div>
          <h3 className="text-sm font-semibold text-white tracking-tight">Scoring Breakdown</h3>
          <p className="text-[11px] text-zinc-500">Count of dots, singles, doubles, boundaries, and extras</p>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.scoringBreakdown} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis dataKey="label" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
              <Legend wrapperStyle={{ fontSize: '11px', color: '#a1a1aa' }} />
              <Bar dataKey="inn1" name="Innings 1" fill="#4285f4" radius={[4, 4, 0, 0]} />
              {analytics.hasInn2 && (
                <Bar dataKey="inn2" name="Innings 2" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
