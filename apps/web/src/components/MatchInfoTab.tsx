import {
  Cloud,
  Droplets,
  MapPin,
  Thermometer,
  Wind,
} from 'lucide-react';
import type { MatchInfoDTO, MatchSummaryDTO } from '@krikbuzz/shared';
import { TeamFlag } from '@/components/TeamFlag';
import { cn } from '@/lib/utils';

interface MatchInfoTabProps {
  match: MatchSummaryDTO | null;
  info: MatchInfoDTO | null;
  loading?: boolean;
}

export function MatchInfoTab({ match, info, loading = false }: MatchInfoTabProps) {
  if (loading && !info) {
    return (
      <div className="space-y-3">
        <div className="h-56 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
        <div className="h-44 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
      </div>
    );
  }

  const teamA = match?.teamA ?? 'Team A';
  const teamB = match?.teamB ?? 'Team B';
  const teamACode = info?.teamACode ?? teamA.slice(0, 3).toUpperCase();
  const teamBCode = info?.teamBCode ?? teamB.slice(0, 3).toUpperCase();
  const h2h = info?.headToHead;

  const infoRows: Array<{ label: string; value: string }> = [
    { label: 'Match', value: info ? `${info.matchNumber} · ${match?.title ?? ''}` : (match?.title ?? '—') },
    { label: 'Series', value: info?.series ?? 'Krikbuzz Live Showcase' },
    { label: 'Format', value: info?.format ?? `${match?.oversLimit ?? 20}-over match` },
    { label: 'Date', value: info?.dateLabel ?? 'Today' },
    {
      label: 'Time',
      value: info
        ? [
            /\bIST\b/i.test(info.startTimeIst) ? info.startTimeIst : `${info.startTimeIst} IST`,
            /\bGMT\b/i.test(info.startTimeGmt) ? info.startTimeGmt : `${info.startTimeGmt} GMT`,
            /local/i.test(info.startTimeLocal) ? info.startTimeLocal : `${info.startTimeLocal} Local`,
          ].join(' · ')
        : 'Live now',
    },
    {
      label: 'Venue',
      value: info
        ? `${info.venue}${info.city ? `, ${info.city}` : ''}${info.country ? `, ${info.country}` : ''}`
        : 'TBA',
    },
    { label: 'Toss', value: info?.toss ?? 'To be updated at toss' },
    {
      label: 'Umpires',
      value: info?.umpires.length ? info.umpires.join(', ') : 'TBA',
    },
    ...(info?.thirdUmpire ? [{ label: '3rd Umpire', value: info.thirdUmpire }] : []),
    ...(info?.referee ? [{ label: 'Match Referee', value: info.referee }] : []),
  ];

  const totalWins = h2h ? Math.max(1, h2h.teamAWins + h2h.teamBWins) : 1;
  const teamAPct = h2h ? Math.round((h2h.teamAWins / totalWins) * 100) : 50;
  const teamBPct = h2h ? 100 - teamAPct : 50;

  return (
    <div className="space-y-4">
      {/* Match Details Table (Cricbuzz style) */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="border-b border-white/[0.06] px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
            Match Info
          </h2>
        </div>

        <dl className="divide-y divide-white/[0.06]">
          {infoRows.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[112px_1fr] sm:grid-cols-[148px_1fr] gap-3 px-4 py-2.5 text-xs"
            >
              <dt className="font-medium text-zinc-500">{row.label}</dt>
              <dd className="text-zinc-200 leading-relaxed">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Head-to-Head Side-by-Side Comparison */}
      {h2h && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Head-to-Head
            </h2>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {h2h.played} played · {h2h.noResult} NR
            </span>
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <TeamFlag team={teamA} code={teamACode} size="md" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{teamACode}</p>
                <p className="text-xs text-zinc-400 tabular-nums">{h2h.teamAWins} wins</p>
              </div>
            </div>

            <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
              VS
            </span>

            <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">{teamBCode}</p>
                <p className="text-xs text-zinc-400 tabular-nums">{h2h.teamBWins} wins</p>
              </div>
              <TeamFlag team={teamB} code={teamBCode} size="md" />
            </div>
          </div>

          {/* Solid Split Win Bar (no gradients) */}
          <div className="space-y-1.5">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#1c222b]">
              <div
                className="h-full bg-[#4285f4] transition-all"
                style={{ width: `${teamAPct}%` }}
              />
              <div
                className="h-full bg-[#3b82f6] transition-all"
                style={{ width: `${teamBPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums text-zinc-400">
              <span className="text-[#4285f4]">{teamAPct}%</span>
              <span className="text-[#3b82f6]">{teamBPct}%</span>
            </div>
          </div>

          {/* Recent Form Guide */}
          <div className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-3">
            <div className="space-y-1.5">
              <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                {teamACode} Recent Form
              </p>
              <div className="flex items-center gap-1">
                {h2h.teamARecentForm.map((r, i) => (
                  <span
                    key={`a-${i}`}
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold',
                      r === 'W'
                        ? 'bg-[#4285f4]/18 text-[#8ab4f8] border border-[#4285f4]/35'
                        : r === 'L'
                          ? 'bg-[#ef4444]/18 text-[#fca5a5] border border-[#ef4444]/35'
                          : 'bg-white/[0.06] text-zinc-400 border border-white/[0.10]',
                    )}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 flex flex-col items-end">
              <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
                {teamBCode} Recent Form
              </p>
              <div className="flex items-center gap-1">
                {h2h.teamBRecentForm.map((r, i) => (
                  <span
                    key={`b-${i}`}
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-bold',
                      r === 'W'
                        ? 'bg-[#4285f4]/18 text-[#8ab4f8] border border-[#4285f4]/35'
                        : r === 'L'
                          ? 'bg-[#ef4444]/18 text-[#fca5a5] border border-[#ef4444]/35'
                          : 'bg-white/[0.06] text-zinc-400 border border-white/[0.10]',
                    )}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Venue Averages */}
          <div className="grid grid-cols-3 gap-2.5 border-t border-white/[0.06] pt-3">
            <div className="rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Avg 1st Inn</p>
              <p className="mt-1 text-base font-bold text-white tabular-nums">
                {h2h.avgFirstInnings}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Venue Avg</p>
              <p className="mt-1 text-base font-bold text-white tabular-nums">
                {h2h.venueAvgScore}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">Highest Total</p>
              <p className="mt-1 text-sm sm:text-base font-bold text-white tabular-nums truncate">
                {h2h.highestTotal}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Weather & Pitch Report */}
      {info && (
        <div className="grid gap-3 md:grid-cols-2">
          <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Weather Conditions
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
                <Thermometer className="h-4 w-4 text-[#f59e0b] shrink-0" />
                <div>
                  <p className="text-[10px] text-zinc-500">Temp</p>
                  <p className="text-sm font-semibold text-white tabular-nums">
                    {info.weather.tempC} C
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
                <Droplets className="h-4 w-4 text-[#3b82f6] shrink-0" />
                <div>
                  <p className="text-[10px] text-zinc-500">Humidity</p>
                  <p className="text-sm font-semibold text-white tabular-nums">
                    {info.weather.humidityPct}%
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
                <Wind className="h-4 w-4 text-zinc-400 shrink-0" />
                <div>
                  <p className="text-[10px] text-zinc-500">Wind</p>
                  <p className="text-sm font-semibold text-white tabular-nums">
                    {info.weather.windKph} kph
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-white/[0.06] bg-[#161b22] p-3">
                <Cloud className="h-4 w-4 text-zinc-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] text-zinc-500">Sky</p>
                  <p className="truncate text-xs font-semibold text-white">
                    {info.weather.condition}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#4285f4]" />
              <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
                Pitch Report
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-zinc-300">{info.pitchReport}</p>
            {info.previewSummary && (
              <div className="border-t border-white/[0.06] pt-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Match Preview
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {info.previewSummary}
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
