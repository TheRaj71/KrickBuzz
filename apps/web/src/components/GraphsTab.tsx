import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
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

const COLORS = {
  inn1: '#4285f4', // Gemini Blue — Innings 1 (teamA)
  inn2: '#f59e0b', // Warm Amber — Innings 2 (teamB)
  rrr: '#ef4444', // Crisp Red — Required Run Rate
  wicket: '#ef4444', // Crisp Red — Wicket bars & markers
  grid: 'rgba(255,255,255,0.08)',
  axis: '#a1a1aa',
} as const;

const BREAKDOWN_COLORS = {
  dots: '#64748b', // Slate
  ones: '#4285f4', // Gemini Blue
  twos: '#60a5fa', // Sky Blue
  threes: '#a855f7', // Violet
  fours: '#06b6d4', // Cyan
  sixes: '#f59e0b', // Amber
  extras: '#ef4444', // Red
} as const;

type BreakdownKey = keyof typeof BREAKDOWN_COLORS;

const BREAKDOWN_META: ReadonlyArray<{ key: BreakdownKey; label: string; color: string }> = [
  { key: 'dots', label: 'Dots', color: BREAKDOWN_COLORS.dots },
  { key: 'ones', label: '1s', color: BREAKDOWN_COLORS.ones },
  { key: 'twos', label: '2s', color: BREAKDOWN_COLORS.twos },
  { key: 'threes', label: '3s', color: BREAKDOWN_COLORS.threes },
  { key: 'fours', label: '4s', color: BREAKDOWN_COLORS.fours },
  { key: 'sixes', label: '6s', color: BREAKDOWN_COLORS.sixes },
  { key: 'extras', label: 'Extras', color: BREAKDOWN_COLORS.extras },
];

const BAR_CURSOR = { fill: 'rgba(255,255,255,0.05)', stroke: 'none', strokeWidth: 0 } as const;
const LINE_CURSOR = {
  stroke: 'rgba(255,255,255,0.16)',
  strokeWidth: 1,
  strokeDasharray: '3 3',
} as const;
const ACTIVE_BAR_STYLE = { stroke: 'none', opacity: 0.92 } as const;

interface LegendItem {
  label: string;
  color: string;
  variant?: 'bar' | 'line' | 'dashed' | 'dot';
}

function ChartLegend({ items }: { items: LegendItem[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs font-medium text-zinc-200">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-2">
          {item.variant === 'line' ? (
            <span
              className="inline-block h-0.5 w-4 rounded-full"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
          ) : item.variant === 'dashed' ? (
            <span
              className="inline-block w-4 border-t-2 border-dashed"
              style={{ borderColor: item.color }}
              aria-hidden="true"
            />
          ) : item.variant === 'dot' ? (
            <span
              className="inline-block h-2.5 w-2.5 rounded-full border border-[#11141a]"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
          ) : (
            <span
              className="inline-block h-2.5 w-2.5 rounded-[3px]"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            />
          )}
          <span className="leading-none">{item.label}</span>
        </span>
      ))}
    </div>
  );
}

interface TooltipPayloadEntry {
  dataKey?: string | number | ((obj: any) => any);
  name?: string | number;
  value?: number | string | ReadonlyArray<string | number> | null;
  color?: string;
  payload?: unknown;
}

interface ChartTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<TooltipPayloadEntry>;
  labelPrefix?: string;
  formatValue?: (entry: TooltipPayloadEntry) => string;
  getSwatchColor?: (entry: TooltipPayloadEntry) => string;
  getMetaNote?: (entry: TooltipPayloadEntry) => string | null;
}

function ChartTooltip({
  active,
  label,
  payload,
  labelPrefix = '',
  formatValue,
  getSwatchColor,
  getMetaNote,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const headerText =
    label !== undefined && label !== null && String(label) !== ''
      ? `${labelPrefix}${String(label)}`
      : null;

  return (
    <div className="min-w-[168px] rounded-xl border border-white/15 bg-[#161b22] px-3 py-2.5 text-xs text-zinc-100 shadow-xl">
      {headerText && (
        <div className="mb-1.5 border-b border-white/10 pb-1 font-semibold text-white tabular-nums">
          {headerText}
        </div>
      )}
      <div className="space-y-1.5">
        {payload.map((entry, idx) => {
          if (entry.value === null || entry.value === undefined) return null;
          const swatch = getSwatchColor ? getSwatchColor(entry) : (entry.color ?? COLORS.inn1);
          const note = getMetaNote ? getMetaNote(entry) : null;
          return (
            <div key={`${String(entry.dataKey ?? idx)}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="inline-flex items-center gap-2 text-zinc-200">
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: swatch }}
                  aria-hidden="true"
                />
                <span>{String(entry.name ?? '')}</span>
              </span>
              <span className="flex items-center gap-1.5 font-semibold text-white tabular-nums">
                <span>{formatValue ? formatValue(entry) : String(entry.value)}</span>
                {note && (
                  <span
                    className="rounded px-1.5 py-0.5 text-xs font-semibold leading-none text-white tabular-nums"
                    style={{ backgroundColor: COLORS.wicket }}
                  >
                    {note}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface WormPoint {
  over: string;
  inn1Total: number | null;
  inn2Total: number | null;
  inn1Wickets: number;
  inn2Wickets: number;
}

interface WicketDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: WormPoint;
  wicketKey: 'inn1Wickets' | 'inn2Wickets';
}

function WicketDot({ cx, cy, index, payload, wicketKey }: WicketDotProps) {
  const wickets = payload ? payload[wicketKey] : 0;
  if (typeof cx !== 'number' || typeof cy !== 'number' || !wickets || wickets <= 0) {
    return <g key={`empty-${wicketKey}-${String(index ?? 0)}`} />;
  }
  return (
    <circle
      key={`wdot-${wicketKey}-${String(index ?? 0)}`}
      cx={cx}
      cy={cy}
      r={wickets > 1 ? 5.5 : 4.5}
      fill={COLORS.wicket}
      stroke="#11141a"
      strokeWidth={1.5}
    />
  );
}

export function GraphsTab({ balls, scorecard, teamA, teamB }: GraphsTabProps) {
  const [manhattanInn, setManhattanInn] = useState<'all' | 1 | 2>('all');
  const [breakdownInn, setBreakdownInn] = useState<'all' | 1 | 2>('all');

  const analytics = useMemo(() => {
    const inn1Map = new Map<number, { runs: number; wickets: number; legalBalls: number }>();
    const inn2Map = new Map<number, { runs: number; wickets: number; legalBalls: number }>();

    const breakdown1: Record<BreakdownKey, number> = {
      dots: 0,
      ones: 0,
      twos: 0,
      threes: 0,
      fours: 0,
      sixes: 0,
      extras: 0,
    };
    const breakdown2: Record<BreakdownKey, number> = {
      dots: 0,
      ones: 0,
      twos: 0,
      threes: 0,
      fours: 0,
      sixes: 0,
      extras: 0,
    };

    let maxOver = 0;
    let hasAnyWicket = false;
    for (const b of balls) {
      maxOver = Math.max(maxOver, b.over);
      const map = b.innings === 1 ? inn1Map : inn2Map;
      const entry = map.get(b.over) ?? { runs: 0, wickets: 0, legalBalls: 0 };
      entry.runs += b.totalRuns;
      if (b.isWicket) {
        entry.wickets += 1;
        hasAnyWicket = true;
      }
      if (b.isLegal) entry.legalBalls += 1;
      map.set(b.over, entry);

      const bk = b.innings === 1 ? breakdown1 : breakdown2;
      if (b.extraType) bk.extras += 1;
      else if (b.runsBatter === 6) bk.sixes += 1;
      else if (b.runsBatter === 4) bk.fours += 1;
      else if (b.runsBatter === 3) bk.threes += 1;
      else if (b.runsBatter === 2) bk.twos += 1;
      else if (b.runsBatter === 1) bk.ones += 1;
      else if (b.runsBatter === 0) bk.dots += 1;
    }

    const manhattan: Array<{
      over: string;
      overNum: number;
      inn1Runs: number;
      inn1Wickets: number;
      inn2Runs: number;
      inn2Wickets: number;
    }> = [];

    const worm: WormPoint[] = [
      {
        over: '0',
        inn1Total: inn1Map.size > 0 ? 0 : null,
        inn2Total: inn2Map.size > 0 ? 0 : null,
        inn1Wickets: 0,
        inn2Wickets: 0,
      },
    ];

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
    const target =
      scorecard?.target ??
      (inn1Map.size > 0 ? Array.from(inn1Map.values()).reduce((s, v) => s + v.runs, 0) + 1 : null);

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
        inn1Wickets: o1?.wickets ?? 0,
        inn2Wickets: o2?.wickets ?? 0,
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

    const scoringBreakdown = BREAKDOWN_META.map((meta) => ({
      key: meta.key,
      label: meta.label,
      color: meta.color,
      inn1: breakdown1[meta.key],
      inn2: breakdown2[meta.key],
      all: breakdown1[meta.key] + breakdown2[meta.key],
    }));

    return {
      manhattan,
      worm,
      runRates,
      scoringBreakdown,
      hasInn1: inn1Map.size > 0,
      hasInn2: inn2Map.size > 0,
      hasAnyWicket,
    };
  }, [balls, scorecard]);

  if (balls.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-1.5">
        <p className="text-sm font-semibold text-zinc-200">No Analytics Data Yet</p>
        <p className="text-xs text-zinc-400">
          Manhattan bars, worm progression, run rate curves, and scoring breakdowns populate live during the match.
        </p>
      </div>
    );
  }

  const activeManhattanInn = analytics.hasInn2 ? manhattanInn : 'all';
  const activeBreakdownInn = analytics.hasInn2 ? breakdownInn : 'all';

  const manhattanLegend: LegendItem[] = [];
  if (activeManhattanInn === 'all' || activeManhattanInn === 1) {
    manhattanLegend.push({ label: `${teamA} (Inn 1)`, color: COLORS.inn1, variant: 'bar' });
  }
  if (analytics.hasInn2 && (activeManhattanInn === 'all' || activeManhattanInn === 2)) {
    manhattanLegend.push({ label: `${teamB} (Inn 2)`, color: COLORS.inn2, variant: 'bar' });
  }
  if (activeManhattanInn !== 'all' && analytics.hasAnyWicket) {
    manhattanLegend.push({ label: 'Wicket over', color: COLORS.wicket, variant: 'bar' });
  }

  const wormLegend: LegendItem[] = [];
  if (analytics.hasInn1) {
    wormLegend.push({ label: `${teamA} (Inn 1)`, color: COLORS.inn1, variant: 'line' });
  }
  if (analytics.hasInn2) {
    wormLegend.push({ label: `${teamB} (Inn 2)`, color: COLORS.inn2, variant: 'line' });
  }
  if (analytics.hasAnyWicket) {
    wormLegend.push({ label: 'Wicket over', color: COLORS.wicket, variant: 'dot' });
  }

  const runRateLegend: LegendItem[] = [];
  if (analytics.hasInn1) {
    runRateLegend.push({ label: `${teamA} CRR (Inn 1)`, color: COLORS.inn1, variant: 'line' });
  }
  if (analytics.hasInn2) {
    runRateLegend.push({ label: `${teamB} CRR (Inn 2)`, color: COLORS.inn2, variant: 'line' });
    runRateLegend.push({ label: 'Required RR', color: COLORS.rrr, variant: 'dashed' });
  }

  const breakdownRows = analytics.scoringBreakdown.map((item) => {
    const value =
      activeBreakdownInn === 1 ? item.inn1 : activeBreakdownInn === 2 ? item.inn2 : item.all;
    return { key: item.key, label: item.label, color: item.color, value };
  });
  const breakdownTotal = breakdownRows.reduce((sum, item) => sum + item.value, 0);
  const breakdownSlices = breakdownRows.filter((item) => item.value > 0);
  const breakdownScopeLabel =
    activeBreakdownInn === 1
      ? `${teamA} (Inn 1)`
      : activeBreakdownInn === 2
        ? `${teamB} (Inn 2)`
        : analytics.hasInn2
          ? 'Both innings'
          : `${teamA} (Inn 1)`;

  return (
    <div className="grid gap-4 xl:grid-cols-2 [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none">
      {/* Manhattan Chart */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white tracking-tight">Manhattan</h3>
            <p className="text-xs text-zinc-400">
              Runs per over (red highlights wicket overs in single-innings view)
            </p>
          </div>
          {analytics.hasInn2 && (
            <div className="inline-flex rounded-full border border-white/[0.08] bg-[#161b22] p-0.5 text-xs">
              {(['all', 1, 2] as const).map((k) => (
                <button
                  key={String(k)}
                  type="button"
                  onClick={() => setManhattanInn(k)}
                  className={cn(
                    'rounded-full px-3 py-1 font-semibold cursor-pointer transition-colors',
                    activeManhattanInn === k ? 'bg-white text-[#090b0f]' : 'text-zinc-300 hover:text-white',
                  )}
                >
                  {k === 'all' ? 'Compare' : `Inn ${k}`}
                </button>
              ))}
            </div>
          )}
        </div>

        <ChartLegend items={manhattanLegend} />

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.manhattan} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis
                dataKey="over"
                stroke={COLORS.axis}
                tick={{ fill: '#d4d4d8', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke={COLORS.axis}
                tick={{ fill: '#d4d4d8', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={BAR_CURSOR}
                content={({ active, label, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={label}
                    payload={payload}
                    labelPrefix="Over "
                    formatValue={(entry) => `${String(entry.value ?? 0)} runs`}
                    getSwatchColor={(entry) => {
                      const row = entry.payload as
                        | { inn1Wickets?: number; inn2Wickets?: number }
                        | undefined;
                      if (entry.dataKey === 'inn1Runs') {
                        return activeManhattanInn === 1 && (row?.inn1Wickets ?? 0) > 0
                          ? COLORS.wicket
                          : COLORS.inn1;
                      }
                      return activeManhattanInn === 2 && (row?.inn2Wickets ?? 0) > 0
                        ? COLORS.wicket
                        : COLORS.inn2;
                    }}
                    getMetaNote={(entry) => {
                      const row = entry.payload as
                        | { inn1Wickets?: number; inn2Wickets?: number }
                        | undefined;
                      const w =
                        entry.dataKey === 'inn1Runs'
                          ? (row?.inn1Wickets ?? 0)
                          : (row?.inn2Wickets ?? 0);
                      return w > 0 ? `${w}W` : null;
                    }}
                  />
                )}
              />
              {(activeManhattanInn === 'all' || activeManhattanInn === 1) && (
                <Bar
                  dataKey="inn1Runs"
                  name={`${teamA} (Inn 1)`}
                  fill={COLORS.inn1}
                  radius={[4, 4, 0, 0]}
                  activeBar={ACTIVE_BAR_STYLE}
                  animationDuration={450}
                >
                  {activeManhattanInn === 1 &&
                    analytics.manhattan.map((entry) => (
                      <Cell
                        key={`c1-${entry.overNum}`}
                        fill={entry.inn1Wickets > 0 ? COLORS.wicket : COLORS.inn1}
                      />
                    ))}
                </Bar>
              )}
              {analytics.hasInn2 && (activeManhattanInn === 'all' || activeManhattanInn === 2) && (
                <Bar
                  dataKey="inn2Runs"
                  name={`${teamB} (Inn 2)`}
                  fill={COLORS.inn2}
                  radius={[4, 4, 0, 0]}
                  activeBar={ACTIVE_BAR_STYLE}
                  animationDuration={450}
                >
                  {activeManhattanInn === 2 &&
                    analytics.manhattan.map((entry) => (
                      <Cell
                        key={`c2-${entry.overNum}`}
                        fill={entry.inn2Wickets > 0 ? COLORS.wicket : COLORS.inn2}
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
          <p className="text-xs text-zinc-400">Cumulative runs across overs with wicket markers</p>
        </div>

        <ChartLegend items={wormLegend} />

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics.worm} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis
                dataKey="over"
                stroke={COLORS.axis}
                tick={{ fill: '#d4d4d8', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke={COLORS.axis}
                tick={{ fill: '#d4d4d8', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={LINE_CURSOR}
                content={({ active, label, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={label}
                    payload={payload}
                    labelPrefix="Over "
                    formatValue={(entry) => `${String(entry.value ?? 0)} runs`}
                    getSwatchColor={(entry) =>
                      entry.dataKey === 'inn1Total' ? COLORS.inn1 : COLORS.inn2
                    }
                    getMetaNote={(entry) => {
                      const row = entry.payload as WormPoint | undefined;
                      const w =
                        entry.dataKey === 'inn1Total'
                          ? (row?.inn1Wickets ?? 0)
                          : (row?.inn2Wickets ?? 0);
                      return w > 0 ? `${w}W` : null;
                    }}
                  />
                )}
              />
              {analytics.hasInn1 && (
                <Line
                  type="monotone"
                  dataKey="inn1Total"
                  name={`${teamA} (Inn 1)`}
                  stroke={COLORS.inn1}
                  strokeWidth={2.5}
                  animationDuration={450}
                  dot={(props) => (
                    <WicketDot
                      cx={props.cx}
                      cy={props.cy}
                      index={props.index}
                      payload={props.payload as WormPoint | undefined}
                      wicketKey="inn1Wickets"
                    />
                  )}
                  activeDot={{ r: 5, fill: COLORS.inn1, stroke: '#11141a', strokeWidth: 1.5 }}
                  connectNulls
                />
              )}
              {analytics.hasInn2 && (
                <Line
                  type="monotone"
                  dataKey="inn2Total"
                  name={`${teamB} (Inn 2)`}
                  stroke={COLORS.inn2}
                  strokeWidth={2.5}
                  animationDuration={450}
                  dot={(props) => (
                    <WicketDot
                      cx={props.cx}
                      cy={props.cy}
                      index={props.index}
                      payload={props.payload as WormPoint | undefined}
                      wicketKey="inn2Wickets"
                    />
                  )}
                  activeDot={{ r: 5, fill: COLORS.inn2, stroke: '#11141a', strokeWidth: 1.5 }}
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
          <p className="text-xs text-zinc-400">Current vs required run rate per over</p>
        </div>

        <ChartLegend items={runRateLegend} />

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics.runRates} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={COLORS.grid} vertical={false} />
              <XAxis
                dataKey="over"
                stroke={COLORS.axis}
                tick={{ fill: '#d4d4d8', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke={COLORS.axis}
                tick={{ fill: '#d4d4d8', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={LINE_CURSOR}
                content={({ active, label, payload }) => (
                  <ChartTooltip
                    active={active}
                    label={label}
                    payload={payload}
                    labelPrefix="Over "
                    formatValue={(entry) => {
                      const num = typeof entry.value === 'number' ? entry.value : Number(entry.value);
                      return Number.isFinite(num) ? `${num.toFixed(2)} rpo` : String(entry.value ?? '');
                    }}
                    getSwatchColor={(entry) => {
                      if (entry.dataKey === 'crr1') return COLORS.inn1;
                      if (entry.dataKey === 'crr2') return COLORS.inn2;
                      return COLORS.rrr;
                    }}
                  />
                )}
              />
              {analytics.hasInn1 && (
                <Line
                  type="monotone"
                  dataKey="crr1"
                  name={`${teamA} CRR`}
                  stroke={COLORS.inn1}
                  strokeWidth={2.5}
                  animationDuration={450}
                  dot={false}
                  activeDot={{ r: 5, fill: COLORS.inn1, stroke: '#11141a', strokeWidth: 1.5 }}
                />
              )}
              {analytics.hasInn2 && (
                <Line
                  type="monotone"
                  dataKey="crr2"
                  name={`${teamB} CRR`}
                  stroke={COLORS.inn2}
                  strokeWidth={2.5}
                  animationDuration={450}
                  dot={false}
                  activeDot={{ r: 5, fill: COLORS.inn2, stroke: '#11141a', strokeWidth: 1.5 }}
                />
              )}
              {analytics.hasInn2 && (
                <Line
                  type="monotone"
                  dataKey="rrr2"
                  name="Required RR"
                  stroke={COLORS.rrr}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  animationDuration={450}
                  dot={false}
                  activeDot={{ r: 5, fill: COLORS.rrr, stroke: '#11141a', strokeWidth: 1.5 }}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Scoring Breakdown — Donut Chart */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-4 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white tracking-tight">Scoring Breakdown</h3>
            <p className="text-xs text-zinc-400">
              Delivery distribution across dots, runs, boundaries, and extras ({breakdownScopeLabel})
            </p>
          </div>
          {analytics.hasInn2 && (
            <div className="inline-flex rounded-full border border-white/[0.08] bg-[#161b22] p-0.5 text-xs">
              {(['all', 1, 2] as const).map((k) => (
                <button
                  key={String(k)}
                  type="button"
                  onClick={() => setBreakdownInn(k)}
                  className={cn(
                    'rounded-full px-3 py-1 font-semibold cursor-pointer transition-colors',
                    activeBreakdownInn === k ? 'bg-white text-[#090b0f]' : 'text-zinc-300 hover:text-white',
                  )}
                >
                  {k === 'all' ? 'All' : `Inn ${k}`}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-6 md:flex-row md:items-center md:justify-center md:gap-10">
          <div className="relative h-60 w-60 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip
                  content={({ active, payload }) => (
                    <ChartTooltip
                      active={active}
                      payload={payload}
                      formatValue={(entry) => {
                        const count = typeof entry.value === 'number' ? entry.value : Number(entry.value ?? 0);
                        const pct = breakdownTotal > 0 ? ((count / breakdownTotal) * 100).toFixed(1) : '0.0';
                        return `${count} (${pct}%)`;
                      }}
                      getSwatchColor={(entry) => {
                        const row = entry.payload as { color?: string } | undefined;
                        return row?.color ?? COLORS.inn1;
                      }}
                    />
                  )}
                />
                <Pie
                  data={breakdownSlices}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="56%"
                  outerRadius="82%"
                  paddingAngle={2}
                  stroke="#11141a"
                  strokeWidth={2}
                  animationDuration={450}
                >
                  {breakdownSlices.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-bold leading-none tracking-tight text-white tabular-nums">
                {breakdownTotal}
              </span>
              <span className="mt-1 text-xs font-medium text-zinc-400">
                {breakdownTotal === 1 ? 'ball' : 'balls'}
              </span>
            </div>
          </div>

          <div className="grid w-full max-w-md grid-cols-2 gap-2.5 sm:grid-cols-3 md:max-w-lg md:grid-cols-2 lg:grid-cols-3">
            {breakdownRows.map((item) => {
              const pct = breakdownTotal > 0 ? (item.value / breakdownTotal) * 100 : 0;
              return (
                <div
                  key={item.key}
                  className={cn(
                    'flex flex-col gap-1 rounded-xl border border-white/[0.06] bg-[#161b22] px-3 py-2.5',
                    item.value === 0 && 'opacity-55',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium text-zinc-300">{item.label}</span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-sm font-semibold text-white">{item.value}</span>
                    <span className="text-xs text-zinc-400">{pct.toFixed(1)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
