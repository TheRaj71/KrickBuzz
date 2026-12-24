import { useEffect, useState } from 'react';
import type { BallDTO, MatchFactSheetDTO, MatchInfoDTO } from '@krikbuzz/shared';
import { TeamFlag } from '@/components/TeamFlag';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

interface ScorecardTabProps {
  factSheet: MatchFactSheetDTO | null;
  info: MatchInfoDTO | null;
  balls: BallDTO[];
  loading: boolean;
}

export function ScorecardTab({ factSheet, info, balls, loading }: ScorecardTabProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(1);

  useEffect(() => {
    if (factSheet && factSheet.innings.length > 0) {
      const latest = factSheet.innings[factSheet.innings.length - 1]?.innings;
      if (latest) setSelectedInnings(latest);
    }
  }, [factSheet?.innings.length, factSheet?.matchId]);

  if (loading && !factSheet) {
    return (
      <div className="space-y-3">
        <div className="h-12 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
        <div className="h-72 rounded-2xl border border-white/[0.06] bg-[#11141a] animate-pulse" />
      </div>
    );
  }

  if (!factSheet || factSheet.innings.length === 0) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center space-y-1.5">
        <p className="text-sm font-semibold text-zinc-200">No Scorecard Yet</p>
        <p className="text-xs text-zinc-500">
          Batting, bowling, extras, and fall of wickets populate automatically once the first ball is bowled.
        </p>
      </div>
    );
  }

  const activeInn =
    factSheet.innings.find((i) => i.innings === selectedInnings) ??
    factSheet.innings[0]!;

  // Compute maidens per bowler for the active innings from available balls
  const maidenMap = new Map<string, number>();
  const innBalls = balls.filter((b) => b.innings === activeInn.innings);
  const byOver = new Map<number, BallDTO[]>();
  for (const b of innBalls) {
    const arr = byOver.get(b.over) ?? [];
    arr.push(b);
    byOver.set(b.over, arr);
  }
  for (const overBalls of byOver.values()) {
    const legalCount = overBalls.filter((b) => b.isLegal).length;
    const totalRuns = overBalls.reduce((s, b) => s + b.runsBatter + (b.extraType === 'wide' || b.extraType === 'no_ball' ? b.runsExtras : 0), 0);
    if (legalCount === 6 && totalRuns === 0 && overBalls[0]) {
      const bowlerName = overBalls[0].bowler;
      maidenMap.set(bowlerName, (maidenMap.get(bowlerName) ?? 0) + 1);
    }
  }

  // Derive Did Not Bat list from squad if available
  const battedSet = new Set(activeInn.batters.map((b) => b.name.toLowerCase()));
  const squadObj =
    info?.teamASquad.team === activeInn.battingTeam
      ? info.teamASquad
      : info?.teamBSquad.team === activeInn.battingTeam
        ? info.teamBSquad
        : null;
  const didNotBat = squadObj
    ? squadObj.players.filter((p) => !battedSet.has(p.name.toLowerCase()))
    : [];

  return (
    <div className="space-y-4">
      {/* Innings Pill Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-white/[0.08] bg-[#11141a] p-1 gap-1">
          {factSheet.innings.map((inn) => {
            const active = inn.innings === activeInn.innings;
            const code =
              inn.battingTeam === factSheet.teamA
                ? (info?.teamACode ?? inn.battingTeam.slice(0, 3).toUpperCase())
                : (info?.teamBCode ?? inn.battingTeam.slice(0, 3).toUpperCase());
            return (
              <button
                key={inn.innings}
                type="button"
                onClick={() => setSelectedInnings(inn.innings)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer tabular-nums',
                  active
                    ? 'bg-white text-[#090b0f]'
                    : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                <TeamFlag team={inn.battingTeam} code={code} size="xs" />
                <span>
                  {code} ({inn.innings === 1 ? '1st' : '2nd'})
                </span>
                <span className={active ? 'text-zinc-700' : 'text-zinc-500'}>
                  {inn.runs}-{inn.wickets}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-zinc-400 tabular-nums">
          Run Rate <strong className="text-white">{activeInn.runRate.toFixed(2)}</strong>
        </div>
      </div>

      {/* Batting Table */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <TeamFlag team={activeInn.battingTeam} size="sm" />
            <h3 className="text-xs font-semibold text-white">{activeInn.battingTeam} Batting</h3>
          </div>
          <span className="text-xs font-bold text-white tabular-nums">
            {activeInn.runs}-{activeInn.wickets}{' '}
            <span className="font-normal text-zinc-400">({activeInn.overs} ov)</span>
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="border-white/[0.06] hover:bg-transparent">
              <TableHead className="w-[46%] text-[10px] uppercase tracking-wider text-zinc-500">
                Batter
              </TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">R</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">B</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">4s</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">6s</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">SR</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {activeInn.batters.map((b) => (
              <TableRow key={b.name} className="border-white/[0.06]">
                <TableCell className="py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className={cn('text-xs font-medium', b.isOut ? 'text-zinc-200' : 'text-[#8ab4f8]')}>
                      {b.name}
                    </span>
                    {!b.isOut && (
                      <span className="text-[10px] font-bold text-[#4285f4]">*</span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{b.dismissal}</p>
                </TableCell>
                <TableCell className="text-right text-xs font-bold text-white tabular-nums">
                  {b.runs}
                </TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">
                  {b.balls}
                </TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">
                  {b.fours}
                </TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">
                  {b.sixes}
                </TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">
                  {b.strikeRate.toFixed(1)}
                </TableCell>
              </TableRow>
            ))}

            {/* Extras Row */}
            <TableRow className="border-white/[0.06] bg-[#161b22]/50">
              <TableCell className="py-2.5 text-xs font-medium text-zinc-400">
                Extras
              </TableCell>
              <TableCell colSpan={5} className="py-2.5 text-right text-xs text-zinc-300 tabular-nums">
                <strong className="text-white">{activeInn.extras.total}</strong>{' '}
                <span className="text-zinc-500">
                  (b {activeInn.extras.byes}, lb {activeInn.extras.legByes}, w{' '}
                  {activeInn.extras.wides}, nb {activeInn.extras.noBalls})
                </span>
              </TableCell>
            </TableRow>

            {/* Total Row */}
            <TableRow className="border-white/[0.06] bg-[#161b22]">
              <TableCell className="py-3 text-xs font-semibold text-white">Total</TableCell>
              <TableCell colSpan={5} className="py-3 text-right text-sm font-bold text-white tabular-nums">
                {activeInn.runs}-{activeInn.wickets}{' '}
                <span className="text-xs font-normal text-zinc-400">
                  ({activeInn.overs} ov, RR {activeInn.runRate.toFixed(2)})
                </span>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        {didNotBat.length > 0 && (
          <div className="border-t border-white/[0.06] px-4 py-3 text-xs">
            <span className="font-semibold text-zinc-400 mr-2">Did not bat:</span>
            <span className="text-zinc-300 leading-relaxed">
              {didNotBat.map((p) => p.name).join(', ')}
            </span>
          </div>
        )}
      </section>

      {/* Fall of Wickets */}
      {activeInn.fallOfWickets.length > 0 && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-2.5">
          <h3 className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Fall of Wickets
          </h3>
          <div className="flex flex-wrap gap-2">
            {activeInn.fallOfWickets.map((fow) => (
              <span
                key={fow.wicketNumber}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#161b22] px-2.5 py-1 text-[11px] text-zinc-300 tabular-nums"
              >
                <strong className="text-[#fca5a5]">
                  {fow.score}-{fow.wicketNumber}
                </strong>
                <span className="text-zinc-400">
                  ({fow.batter}, {fow.overLabel})
                </span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Bowling Table */}
      <section className="rounded-2xl border border-white/[0.08] bg-[#11141a] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161b22] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <TeamFlag team={activeInn.bowlingTeam} size="sm" />
            <h3 className="text-xs font-semibold text-white">{activeInn.bowlingTeam} Bowling</h3>
          </div>
          <span className="text-[11px] text-zinc-500 tabular-nums">
            {activeInn.bowlers.length} bowlers used
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="border-white/[0.06] hover:bg-transparent">
              <TableHead className="w-[38%] text-[10px] uppercase tracking-wider text-zinc-500">
                Bowler
              </TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">O</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">M</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">R</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">W</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">NB</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">WD</TableHead>
              <TableHead className="text-right text-[10px] uppercase tracking-wider text-zinc-500">ECO</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {activeInn.bowlers.map((bw) => (
              <TableRow key={bw.name} className="border-white/[0.06]">
                <TableCell className="py-2.5 text-xs font-medium text-zinc-100">
                  {bw.name}
                </TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">{bw.overs}</TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">
                  {maidenMap.get(bw.name) ?? 0}
                </TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">{bw.runs}</TableCell>
                <TableCell className="text-right text-xs font-bold text-[#8ab4f8] tabular-nums">
                  {bw.wickets}
                </TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">{bw.noBalls}</TableCell>
                <TableCell className="text-right text-xs text-zinc-400 tabular-nums">{bw.wides}</TableCell>
                <TableCell className="text-right text-xs text-zinc-300 tabular-nums">
                  {bw.economy.toFixed(2)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
