import {
  computeRunRate,
  formatOvers,
  type BallDTO,
  type BatterStatsDTO,
  type BowlerStatsDTO,
  type FallOfWicketDTO,
  type InningsFactSheetDTO,
  type MatchFactSheetDTO,
} from '@krikbuzz/shared';
import { getAllBallsForCycle, getMatchById } from '../db/queries.js';

function summarizeBallLine(b: BallDTO): string {
  const base = `${b.bowler} to ${b.striker}`;
  if (b.isWicket) {
    return `${base} — WICKET (${b.wicketKind ?? 'out'}): ${b.dismissedBatter ?? b.striker} out`;
  }
  if (b.extraType === 'wide') {
    return `${base} — WIDE (+${b.totalRuns})`;
  }
  if (b.extraType === 'no_ball') {
    return `${base} — NO BALL (+${b.totalRuns}, bat ${b.runsBatter})`;
  }
  if (b.extraType === 'bye' || b.extraType === 'leg_bye') {
    return `${base} — ${b.runsExtras} ${b.extraType.replace('_', ' ')}`;
  }
  if (b.runsBatter === 6) return `${base} — SIX (6 runs)`;
  if (b.runsBatter === 4) return `${base} — FOUR (4 runs)`;
  if (b.runsBatter === 0) return `${base} — dot ball (0)`;
  return `${base} — ${b.runsBatter} run${b.runsBatter === 1 ? '' : 's'}`;
}

export function buildInningsFactSheet(
  innings: 1 | 2,
  battingTeam: string,
  bowlingTeam: string,
  balls: BallDTO[],
): InningsFactSheetDTO {
  const batterMap = new Map<string, BatterStatsDTO>();
  const bowlerMap = new Map<string, BowlerStatsDTO>();
  const overRuns = new Map<number, number>();
  const fallOfWickets: FallOfWicketDTO[] = [];

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const ensureBatter = (name: string): BatterStatsDTO => {
    let b = batterMap.get(name);
    if (!b) {
      b = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        dismissal: 'not out',
        isOut: false,
      };
      batterMap.set(name, b);
    }
    return b;
  };

  const ensureBowler = (name: string): BowlerStatsDTO => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = {
        name,
        legalBalls: 0,
        overs: '0.0',
        runs: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0,
      };
      bowlerMap.set(name, bw);
    }
    return bw;
  };

  for (const ball of balls) {
    runs += ball.totalRuns;
    overRuns.set(ball.over, (overRuns.get(ball.over) ?? 0) + ball.totalRuns);
    if (ball.isLegal) legalBalls += 1;

    extras.total += ball.runsExtras;
    if (ball.extraType === 'wide') extras.wides += ball.runsExtras;
    if (ball.extraType === 'no_ball') extras.noBalls += ball.runsExtras;
    if (ball.extraType === 'bye') extras.byes += ball.runsExtras;
    if (ball.extraType === 'leg_bye') extras.legByes += ball.runsExtras;

    const bat = ensureBatter(ball.striker);
    bat.runs += ball.runsBatter;
    // Wides do not count as balls faced by the batter
    if (ball.extraType !== 'wide') bat.balls += 1;
    if (ball.runsBatter === 4) bat.fours += 1;
    if (ball.runsBatter === 6) bat.sixes += 1;

    const bw = ensureBowler(ball.bowler);
    // Byes & leg-byes are not charged to the bowler
    if (ball.extraType !== 'bye' && ball.extraType !== 'leg_bye') {
      bw.runs += ball.totalRuns;
    }
    if (ball.isLegal) bw.legalBalls += 1;
    if (ball.extraType === 'wide') bw.wides += 1;
    if (ball.extraType === 'no_ball') bw.noBalls += 1;

    if (ball.isWicket) {
      wickets += 1;
      const outName = ball.dismissedBatter ?? ball.striker;
      const outBat = ensureBatter(outName);
      outBat.isOut = true;
      const kind = ball.wicketKind ?? 'caught';
      outBat.dismissal =
        kind === 'run_out' ? `run out` : `${kind} b ${ball.bowler}`;
      if (kind !== 'run_out') {
        bw.wickets += 1;
      }
      fallOfWickets.push({
        wicketNumber: wickets,
        score: runs,
        overLabel: ball.overLabel,
        batter: outName,
        kind,
        bowler: ball.bowler,
      });
    }
  }

  const batters = Array.from(batterMap.values()).map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(2)) : 0,
  }));
  batters.sort((a, b) => b.runs - a.runs || a.balls - b.balls);

  const bowlers = Array.from(bowlerMap.values()).map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: computeRunRate(bw.runs, bw.legalBalls),
  }));
  bowlers.sort((a, b) => b.wickets - a.wickets || a.economy - b.economy || a.runs - b.runs);

  let highestOver: { over: number; runs: number } | null = null;
  for (const [over, r] of overRuns.entries()) {
    if (!highestOver || r > highestOver.runs) {
      highestOver = { over, runs: r };
    }
  }

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: computeRunRate(runs, legalBalls),
    extras,
    batters,
    bowlers,
    topScorer: batters[0] ?? null,
    bestBowler: bowlers[0] ?? null,
    highestOver,
    fallOfWickets,
  };
}

export async function buildMatchFactSheet(matchId: string): Promise<MatchFactSheetDTO | null> {
  const match = await getMatchById(matchId);
  if (!match) return null;

  const balls = await getAllBallsForCycle(matchId, match.cycle);
  const inn1Balls = balls.filter((b) => b.innings === 1);
  const inn2Balls = balls.filter((b) => b.innings === 2);

  const innings: InningsFactSheetDTO[] = [];
  if (inn1Balls.length > 0) {
    innings.push(buildInningsFactSheet(1, match.team_a, match.team_b, inn1Balls));
  }
  if (inn2Balls.length > 0) {
    innings.push(buildInningsFactSheet(2, match.team_b, match.team_a, inn2Balls));
  }

  let overallTopScorer: MatchFactSheetDTO['overallTopScorer'] = null;
  let overallBestBowler: MatchFactSheetDTO['overallBestBowler'] = null;
  for (const inn of innings) {
    if (
      inn.topScorer &&
      (!overallTopScorer || inn.topScorer.runs > overallTopScorer.runs)
    ) {
      overallTopScorer = { ...inn.topScorer, innings: inn.innings, team: inn.battingTeam };
    }
    if (
      inn.bestBowler &&
      (!overallBestBowler ||
        inn.bestBowler.wickets > overallBestBowler.wickets ||
        (inn.bestBowler.wickets === overallBestBowler.wickets &&
          inn.bestBowler.economy < overallBestBowler.economy))
    ) {
      overallBestBowler = { ...inn.bestBowler, innings: inn.innings, team: inn.bowlingTeam };
    }
  }

  const totalSixes = balls.filter((b) => b.runsBatter === 6).length;
  const totalFours = balls.filter((b) => b.runsBatter === 4).length;

  const inn2 = innings.find((i) => i.innings === 2);
  const target = match.innings1_runs !== null ? Number(match.innings1_runs) + 1 : null;
  const runsNeeded =
    target !== null && match.current_innings === 2
      ? Math.max(0, target - (inn2?.runs ?? 0))
      : null;
  const ballsRemaining =
    match.current_innings === 2
      ? Math.max(0, match.overs_limit * 6 - (inn2?.legalBalls ?? 0))
      : null;
  const requiredRunRate =
    runsNeeded !== null && ballsRemaining !== null && ballsRemaining > 0
      ? computeRunRate(runsNeeded, ballsRemaining)
      : null;

  return {
    matchId: match.id,
    title: match.title,
    teamA: match.team_a,
    teamB: match.team_b,
    oversLimit: Number(match.overs_limit),
    status: match.status,
    cycle: Number(match.cycle),
    lastSeq: Number(match.last_seq),
    currentInnings: match.current_innings,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    winnerText: match.winner_text,
    innings,
    overallTopScorer,
    overallBestBowler,
    totalSixes,
    totalFours,
    last12Balls: balls.slice(-12).map((b) => ({
      seq: b.seq,
      innings: b.innings,
      overLabel: b.overLabel,
      summary: summarizeBallLine(b),
    })),
    innings1Summary: match.innings1_summary ?? null,
    innings2Summary: match.innings2_summary ?? null,
  };
}
