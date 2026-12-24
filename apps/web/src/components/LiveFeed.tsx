import { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { formatBallChip, type BallDTO, type MatchFactSheetDTO, type ScorecardDTO } from '@krikbuzz/shared';
import { api } from '../lib/api';
import { InningsHighlights } from './InningsHighlights';

interface LiveFeedProps {
  matchId: string;
  balls: BallDTO[];
  scorecard: ScorecardDTO | null;
  loading: boolean;
}

export function LiveFeed({ matchId, balls, scorecard, loading }: LiveFeedProps) {
  const [showScorecard, setShowScorecard] = useState(false);
  const [factSheet, setFactSheet] = useState<MatchFactSheetDTO | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  const toggleScorecard = async () => {
    const next = !showScorecard;
    setShowScorecard(next);
    if (next) {
      setLoadingCard(true);
      try {
        const res = await api.getScorecard(matchId);
        setFactSheet(res.factSheet);
      } catch {
        // leave empty
      } finally {
        setLoadingCard(false);
      }
    }
  };

  const ordered = [...balls].reverse();

  return (
    <div className="space-y-3">
      {/* G2 Innings Summaries */}
      {scorecard?.innings2Summary && (
        <InningsHighlights innings={2} summary={scorecard.innings2Summary} />
      )}
      {scorecard?.innings1Summary && (
        <InningsHighlights innings={1} summary={scorecard.innings1Summary} />
      )}

      {/* Expandable Full Scorecard */}
      <div className="glass rounded-3xl overflow-hidden">
        <button
          type="button"
          onClick={toggleScorecard}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-200 hover:bg-white/5 transition cursor-pointer"
        >
          <span>Full Batting & Bowling Scorecard</span>
          {showScorecard ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showScorecard && (
          <div className="border-t border-white/10 p-4 space-y-4 text-xs">
            {loadingCard && !factSheet ? (
              <p className="text-slate-400">Loading scorecard…</p>
            ) : !factSheet || factSheet.innings.length === 0 ? (
              <p className="text-slate-400">Scorecard appears once the first delivery is bowled.</p>
            ) : (
              factSheet.innings.map((inn) => (
                <div key={inn.innings} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display font-bold text-white">
                      {inn.battingTeam} <span className="text-slate-400 font-normal">({inn.overs} ov)</span>
                    </h4>
                    <span className="font-bold text-emerald-300 tabular-nums">
                      {inn.runs}/{inn.wickets}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left tabular-nums">
                      <thead className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                        <tr>
                          <th className="py-1.5 pr-2">Batter</th>
                          <th className="py-1.5 px-1 text-right">R</th>
                          <th className="py-1.5 px-1 text-right">B</th>
                          <th className="py-1.5 px-1 text-right">4s</th>
                          <th className="py-1.5 px-1 text-right">6s</th>
                          <th className="py-1.5 pl-1 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {inn.batters.map((b) => (
                          <tr key={b.name}>
                            <td className="py-1.5 pr-2">
                              <div className="text-slate-100 font-medium">{b.name}</div>
                              <div className="text-[10px] text-slate-400">{b.dismissal}</div>
                            </td>
                            <td className="py-1.5 px-1 text-right font-semibold text-white">{b.runs}</td>
                            <td className="py-1.5 px-1 text-right text-slate-300">{b.balls}</td>
                            <td className="py-1.5 px-1 text-right text-slate-300">{b.fours}</td>
                            <td className="py-1.5 px-1 text-right text-slate-300">{b.sixes}</td>
                            <td className="py-1.5 pl-1 text-right text-slate-300">{b.strikeRate.toFixed(0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="overflow-x-auto pt-1">
                    <table className="w-full text-left tabular-nums">
                      <thead className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                        <tr>
                          <th className="py-1.5 pr-2">Bowler</th>
                          <th className="py-1.5 px-1 text-right">O</th>
                          <th className="py-1.5 px-1 text-right">R</th>
                          <th className="py-1.5 px-1 text-right">W</th>
                          <th className="py-1.5 pl-1 text-right">Econ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {inn.bowlers.map((bw) => (
                          <tr key={bw.name}>
                            <td className="py-1.5 pr-2 text-slate-100 font-medium">{bw.name}</td>
                            <td className="py-1.5 px-1 text-right text-slate-300">{bw.overs}</td>
                            <td className="py-1.5 px-1 text-right text-slate-300">{bw.runs}</td>
                            <td className="py-1.5 px-1 text-right font-semibold text-emerald-300">{bw.wickets}</td>
                            <td className="py-1.5 pl-1 text-right text-slate-300">{bw.economy.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Ball-by-Ball Feed */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="font-display text-sm font-bold text-white">Live Ball-by-Ball</h2>
          <span className="text-[11px] text-slate-400 tabular-nums">{balls.length} deliveries</span>
        </div>

        {loading && ordered.length === 0 ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div key={n} className="glass h-16 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : ordered.length === 0 ? (
          <div className="glass rounded-3xl p-8 text-center">
            <p className="text-sm font-medium text-slate-200">Waiting for the first ball…</p>
            <p className="mt-1 text-xs text-slate-400">
              Deliveries stream live every few seconds with instant AI commentary.
            </p>
          </div>
        ) : (
          ordered.map((ball) => {
            const chip = formatBallChip(ball);
            const badgeStyle = ball.isWicket
              ? 'bg-rose-500/30 border-rose-400/55 text-rose-100'
              : ball.runsBatter === 6
                ? 'bg-amber-400/30 border-amber-300/60 text-amber-100'
                : ball.runsBatter === 4
                  ? 'bg-emerald-500/30 border-emerald-400/55 text-emerald-100'
                  : ball.extraType
                    ? 'bg-sky-500/25 border-sky-400/45 text-sky-100'
                    : 'bg-white/10 border-white/15 text-slate-200';

            return (
              <article
                key={`${ball.cycle}-${ball.seq}`}
                className="glass rounded-2xl p-3 flex items-start gap-3 animate-ball-pop"
              >
                <div className="flex flex-col items-center gap-1 shrink-0 w-12">
                  <span
                    className={`flex h-9 min-w-9 items-center justify-center rounded-2xl border px-2 font-display text-sm font-bold tabular-nums ${badgeStyle}`}
                  >
                    {chip}
                  </span>
                  <span className="text-[10px] font-medium text-slate-400 tabular-nums">
                    {ball.overLabel}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white truncate">
                      {ball.bowler} <span className="text-slate-400 font-normal">to</span> {ball.striker}
                    </p>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">#{ball.seq}</span>
                  </div>

                  {ball.commentary ? (
                    <p className="mt-1 text-xs text-slate-200 leading-relaxed flex items-start gap-1.5">
                      <Sparkles className="h-3 w-3 text-emerald-300 shrink-0 mt-0.5" />
                      <span>{ball.commentary}</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] italic text-slate-400">
                      Generating commentary…
                    </p>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
