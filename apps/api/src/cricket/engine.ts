import {
  computeRunRate,
  formatBallChip,
  formatOvers,
  scorePrediction,
  type BallDTO,
  type CustomOutcome,
  type ExtraType,
  type MatchStatus,
  type MatchSummaryDTO,
  type PredictionBucket,
  type ScorecardDTO,
  type WicketKind,
} from '@krikbuzz/shared';
import { pool } from '../db/pool.js';
import {
  mapBallRow,
  type DbBallRow,
  type DbMatchRow,
} from '../db/queries.js';
import { ballsBowledTotal } from '../metrics/prometheus.js';
import { createInitialMatchState, type MatchEngineState } from './rosters.js';

export interface DeliverySpec {
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketKind: WicketKind | null;
}

export interface ScoredOverEvent {
  innings: 1 | 2;
  over: number;
  actualRuns: number;
  actualBucket: PredictionBucket;
}

export interface RecordBallResult {
  ball: BallDTO;
  scorecard: ScorecardDTO;
  scoredOver: ScoredOverEvent | null;
  inningsEnded: 1 | 2 | null;
}

/**
 * Pure helper mapping an admin custom outcome to a legal-rules-aware DeliverySpec.
 */
export function buildCustomDeliverySpec(outcome: CustomOutcome, isFreeHit: boolean): DeliverySpec {
  switch (outcome) {
    case '0':
    case '1':
    case '2':
    case '3':
    case '4':
    case '6':
      return {
        runsBatter: Number(outcome),
        runsExtras: 0,
        extraType: null,
        isLegal: true,
        isWicket: false,
        wicketKind: null,
      };
    case 'wide':
      return {
        runsBatter: 0,
        runsExtras: 1,
        extraType: 'wide',
        isLegal: false,
        isWicket: false,
        wicketKind: null,
      };
    case 'no_ball':
      return {
        runsBatter: 1,
        runsExtras: 1,
        extraType: 'no_ball',
        isLegal: false,
        isWicket: false,
        wicketKind: null,
      };
    case 'wicket':
      return {
        runsBatter: 0,
        runsExtras: 0,
        extraType: null,
        isLegal: true,
        isWicket: true,
        wicketKind: isFreeHit ? 'run_out' : 'caught',
      };
  }
}

/**
 * Pure helper generating a realistic T20 delivery obeying cricket laws
 * (e.g., only run-out allowed on a free hit).
 */
export function generateRandomDelivery(state: MatchEngineState, oversLimit: number): DeliverySpec {
  const progress = state.legalBalls / Math.max(1, oversLimit * 6);
  const isDeath = progress >= 0.7;
  const r = Math.random();

  // Extras ~7%
  if (r < 0.035) {
    return { runsBatter: 0, runsExtras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketKind: null };
  }
  if (r < 0.055) {
    const bat = Math.random() < 0.35 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return { runsBatter: bat, runsExtras: 1, extraType: 'no_ball', isLegal: false, isWicket: false, wicketKind: null };
  }
  if (r < 0.07) {
    const extraType: ExtraType = Math.random() < 0.5 ? 'bye' : 'leg_bye';
    return { runsBatter: 0, runsExtras: 1, extraType, isLegal: true, isWicket: false, wicketKind: null };
  }

  // Wicket ~5.5% (death ~7.5%); on free hit only run_out ~1.5%
  const wicketThreshold = state.isFreeHit ? 0.085 : isDeath ? 0.145 : 0.125;
  if (r < wicketThreshold) {
    const kinds: WicketKind[] = state.isFreeHit
      ? ['run_out']
      : ['caught', 'bowled', 'lbw', 'caught', 'stumped', 'run_out'];
    const wicketKind = kinds[Math.floor(Math.random() * kinds.length)] ?? 'caught';
    return { runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: true, wicketKind };
  }

  // Runs distribution (more aggressive in death overs)
  const sr = Math.random();
  let runsBatter = 0;
  if (isDeath) {
    if (sr < 0.22) runsBatter = 0;
    else if (sr < 0.48) runsBatter = 1;
    else if (sr < 0.60) runsBatter = 2;
    else if (sr < 0.63) runsBatter = 3;
    else if (sr < 0.82) runsBatter = 4;
    else runsBatter = 6;
  } else {
    if (sr < 0.32) runsBatter = 0;
    else if (sr < 0.64) runsBatter = 1;
    else if (sr < 0.74) runsBatter = 2;
    else if (sr < 0.76) runsBatter = 3;
    else if (sr < 0.90) runsBatter = 4;
    else runsBatter = 6;
  }

  return {
    runsBatter,
    runsExtras: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketKind: null,
  };
}

/**
 * Pure state-transition function for a single delivery.
 * Covered thoroughly by unit tests for strike rotation, over rollover, extras, wickets, and chase end.
 */
export function applyDeliveryToState(
  prevState: MatchEngineState,
  delivery: DeliverySpec,
  oversLimit: number,
  currentInnings: 1 | 2,
  target: number | null,
): {
  nextState: MatchEngineState;
  overNum: number;
  ballInOver: number;
  overLabel: string;
  totalRuns: number;
  dismissedBatter: string | null;
  overCompleted: boolean;
  inningsEnded: boolean;
} {
  const state: MatchEngineState = { ...prevState };
  const totalRuns = delivery.runsBatter + delivery.runsExtras;

  // 1-indexed over number BEFORE applying this delivery
  const overNum = Math.floor(state.legalBalls / 6) + 1;
  const completedInOverBefore = state.legalBalls % 6;

  let ballInOver = completedInOverBefore;
  let overLabel: string;

  if (delivery.isLegal) {
    state.legalBalls += 1;
    ballInOver = completedInOverBefore + 1;
    overLabel = `${Math.floor((state.legalBalls - 1) / 6)}.${ballInOver}`;
  } else {
    const tag = delivery.extraType === 'wide' ? 'wd' : 'nb';
    overLabel = `${overNum - 1}.${completedInOverBefore + 1} ${tag}`;
  }

  state.runs += totalRuns;
  let dismissedBatter: string | null = null;

  if (delivery.isWicket) {
    state.wickets += 1;
    dismissedBatter = state.striker;
    if (state.wickets < 10) {
      state.striker = state.battingOrder[state.nextBatterIndex] ?? `Batter ${state.nextBatterIndex + 1}`;
      state.nextBatterIndex += 1;
    }
  } else {
    // Rotate strike on odd batter runs or odd bye/leg-bye runs
    const runsForRotation =
      delivery.extraType === 'bye' || delivery.extraType === 'leg_bye'
        ? delivery.runsExtras
        : delivery.runsBatter;
    if (runsForRotation % 2 === 1) {
      const tmp = state.striker;
      state.striker = state.nonStriker;
      state.nonStriker = tmp;
    }
  }

  // Free hit handling
  if (delivery.extraType === 'no_ball') {
    state.isFreeHit = true;
  } else if (delivery.isLegal) {
    state.isFreeHit = false;
  }

  const overCompleted = delivery.isLegal && state.legalBalls % 6 === 0;
  const maxLegalBalls = oversLimit * 6;
  const chaseWon = currentInnings === 2 && target !== null && state.runs >= target;
  const inningsEnded = state.wickets >= 10 || state.legalBalls >= maxLegalBalls || chaseWon;

  // End-of-over strike swap + bowler rotation (only if innings continues)
  if (overCompleted && !inningsEnded) {
    const tmp = state.striker;
    state.striker = state.nonStriker;
    state.nonStriker = tmp;

    state.lastBowler = state.bowler;
    state.bowlerIndex = (state.bowlerIndex + 1) % state.bowlingOrder.length;
    state.bowler = state.bowlingOrder[state.bowlerIndex] ?? state.bowler;
    if (state.bowler === state.lastBowler && state.bowlingOrder.length > 1) {
      state.bowlerIndex = (state.bowlerIndex + 1) % state.bowlingOrder.length;
      state.bowler = state.bowlingOrder[state.bowlerIndex] ?? state.bowler;
    }
  }

  return {
    nextState: state,
    overNum,
    ballInOver,
    overLabel,
    totalRuns,
    dismissedBatter,
    overCompleted,
    inningsEnded,
  };
}

export function buildScorecard(
  match: DbMatchRow,
  recentBallsForOver: BallDTO[],
  viewerCount?: number,
): ScorecardDTO {
  const s = match.state_json;
  const legalBalls = s.legalBalls ?? 0;
  const runs = s.runs ?? 0;
  const wickets = s.wickets ?? 0;
  const target =
    match.current_innings === 2 && match.innings1_runs !== null
      ? match.innings1_runs + 1
      : null;
  const runsNeeded = target !== null ? Math.max(0, target - runs) : null;
  const ballsRemaining =
    match.current_innings === 2
      ? Math.max(0, match.overs_limit * 6 - legalBalls)
      : null;
  const requiredRunRate =
    runsNeeded !== null && ballsRemaining !== null && ballsRemaining > 0
      ? computeRunRate(runsNeeded, ballsRemaining)
      : null;

  const currentOver = Math.min(match.overs_limit, Math.floor(legalBalls / 6) + 1);

  // Determine the lowest unstarted over in current innings (for prediction UI)
  const overHasStarted = recentBallsForOver.some(
    (b) => b.innings === match.current_innings && b.over === currentOver,
  );
  let nextPredictableOver: number | null = null;
  if (match.status === 'live') {
    const candidate = overHasStarted ? currentOver + 1 : currentOver;
    if (candidate <= match.overs_limit) {
      nextPredictableOver = candidate;
    }
  } else if (match.status === 'innings_break') {
    nextPredictableOver = 1; // Over 1 of innings 2 is open during innings break!
  }

  const currentOverBalls = recentBallsForOver
    .filter((b) => b.innings === match.current_innings && b.over === currentOver)
    .slice(-10)
    .map((b) => ({
      seq: b.seq,
      label: formatBallChip(b),
      isWicket: b.isWicket,
      isBoundary: b.runsBatter >= 4,
      isSix: b.runsBatter === 6,
      isExtra: b.extraType !== null,
    }));

  return {
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: computeRunRate(runs, legalBalls),
    innings: match.current_innings,
    battingTeam: match.batting_team,
    bowlingTeam: match.bowling_team,
    oversLimit: match.overs_limit,
    currentOver,
    nextPredictableOver,
    striker: s.striker ?? null,
    nonStriker: s.nonStriker ?? null,
    bowler: s.bowler ?? null,
    isFreeHit: Boolean(s.isFreeHit),
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    lastSeq: Number(match.last_seq),
    cycle: Number(match.cycle),
    status: match.status,
    winnerText: match.winner_text,
    isPaused: Boolean(match.is_paused),
    innings1:
      match.innings1_runs !== null
        ? {
            runs: Number(match.innings1_runs),
            wickets: Number(match.innings1_wickets ?? 0),
            legalBalls: Number(match.innings1_legal_balls ?? 0),
            overs: formatOvers(Number(match.innings1_legal_balls ?? 0)),
          }
        : null,
    innings1Summary: match.innings1_summary ?? null,
    innings2Summary: match.innings2_summary ?? null,
    ...(typeof viewerCount === 'number' && Number.isFinite(viewerCount)
      ? { viewerCount: Math.max(0, Math.floor(viewerCount)) }
      : {}),
    recentOverBalls: currentOverBalls,
  };
}

export function buildMatchSummary(
  match: DbMatchRow,
  recentBalls: BallDTO[],
  viewerCount = 0,
): MatchSummaryDTO {
  const normalizedViewers = Math.max(0, Math.floor(viewerCount));
  return {
    id: match.id,
    title: match.title,
    teamA: match.team_a,
    teamB: match.team_b,
    oversLimit: Number(match.overs_limit),
    status: match.status,
    cycle: Number(match.cycle),
    lastSeq: Number(match.last_seq),
    currentInnings: match.current_innings,
    battingTeam: match.batting_team,
    bowlingTeam: match.bowling_team,
    isPaused: Boolean(match.is_paused),
    viewerCount: normalizedViewers,
    scorecard: buildScorecard(match, recentBalls, normalizedViewers),
    createdAt: match.created_at instanceof Date ? match.created_at.toISOString() : String(match.created_at),
  };
}

/**
 * Atomically records a single ball inside a Postgres transaction with FOR UPDATE row lock.
 * - Assigns strictly monotonic `seq`
 * - Scores predictions when an over finishes (or when an innings ends mid-over on all-out)
 * - Handles innings 1 -> innings_break transition and innings 2 -> completed transition
 */
export async function recordBallTransaction(
  matchId: string,
  customOutcome: CustomOutcome | null,
  inningsBreakDurationMs: number,
): Promise<RecordBallResult | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const lockRes = await client.query<DbMatchRow>(
      'SELECT * FROM matches WHERE id = $1 FOR UPDATE',
      [matchId],
    );
    const match = lockRes.rows[0];
    if (!match || match.status !== 'live') {
      await client.query('ROLLBACK');
      return null;
    }

    const prevState = match.state_json;
    const delivery = customOutcome
      ? buildCustomDeliverySpec(customOutcome, Boolean(prevState.isFreeHit))
      : generateRandomDelivery(prevState, match.overs_limit);

    const target =
      match.current_innings === 2 && match.innings1_runs !== null
        ? match.innings1_runs + 1
        : null;

    const transition = applyDeliveryToState(
      prevState,
      delivery,
      match.overs_limit,
      match.current_innings,
      target,
    );

    const nextSeq = Number(match.last_seq) + 1;

    const ballInsert = await client.query<DbBallRow>(
      `INSERT INTO balls (
         match_id, cycle, seq, innings, over_num, ball_in_over, over_label,
         is_legal, runs_batter, runs_extras, extra_type, total_runs,
         is_wicket, wicket_kind, dismissed_batter, striker, non_striker, bowler
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING *`,
      [
        matchId,
        match.cycle,
        nextSeq,
        match.current_innings,
        transition.overNum,
        transition.ballInOver,
        transition.overLabel,
        delivery.isLegal,
        delivery.runsBatter,
        delivery.runsExtras,
        delivery.extraType,
        transition.totalRuns,
        delivery.isWicket,
        delivery.wicketKind,
        transition.dismissedBatter,
        prevState.striker,
        prevState.nonStriker,
        prevState.bowler,
      ],
    );
    const ball = mapBallRow(ballInsert.rows[0]!);

    // Score predictions if over completed OR innings ended mid-over (e.g., all out)
    let scoredOver: ScoredOverEvent | null = null;
    if (transition.overCompleted || transition.inningsEnded) {
      const overSumRes = await client.query<{ total: string }>(
        `SELECT COALESCE(SUM(total_runs), 0)::text AS total
         FROM balls
         WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_num = $4`,
        [matchId, match.cycle, match.current_innings, transition.overNum],
      );
      const actualRuns = Number(overSumRes.rows[0]?.total ?? 0);

      const pendingRes = await client.query<{ id: string; bucket: PredictionBucket }>(
        `SELECT id, bucket
         FROM predictions
         WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_num = $4
           AND points_awarded IS NULL`,
        [matchId, match.cycle, match.current_innings, transition.overNum],
      );

      let actualBucket: PredictionBucket = actualRuns <= 5 ? '0-5' : actualRuns <= 10 ? '6-10' : '11+';
      for (const pred of pendingRes.rows) {
        const result = scorePrediction(pred.bucket, actualRuns);
        actualBucket = result.actualBucket;
        await client.query(
          `UPDATE predictions
           SET actual_runs = $1, actual_bucket = $2, points_awarded = $3
           WHERE id = $4`,
          [actualRuns, result.actualBucket, result.points, pred.id],
        );
      }

      scoredOver = {
        innings: match.current_innings,
        over: transition.overNum,
        actualRuns,
        actualBucket,
      };
    }

    // Determine match status transition
    let nextStatus: MatchStatus = 'live';
    let innings1Runs = match.innings1_runs;
    let innings1Wickets = match.innings1_wickets;
    let innings1LegalBalls = match.innings1_legal_balls;
    let winnerText = match.winner_text;
    let inningsEnded: 1 | 2 | null = null;

    if (transition.inningsEnded) {
      if (match.current_innings === 1) {
        inningsEnded = 1;
        nextStatus = 'innings_break';
        innings1Runs = transition.nextState.runs;
        innings1Wickets = transition.nextState.wickets;
        innings1LegalBalls = transition.nextState.legalBalls;
        transition.nextState.inningsBreakUntil = Date.now() + inningsBreakDurationMs;
      } else {
        inningsEnded = 2;
        nextStatus = 'completed';
        const inn1 = Number(match.innings1_runs ?? 0);
        const inn2 = transition.nextState.runs;
        if (inn2 > inn1) {
          const wicketsLeft = 10 - transition.nextState.wickets;
          winnerText = `${match.batting_team} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
        } else if (inn2 < inn1) {
          const runDiff = inn1 - inn2;
          winnerText = `${match.bowling_team} won by ${runDiff} run${runDiff === 1 ? '' : 's'}`;
        } else {
          winnerText = 'Match Tied!';
        }
        transition.nextState.completedAt = Date.now();
      }
    }

    const updatedMatchRes = await client.query<DbMatchRow>(
      `UPDATE matches
       SET last_seq = $1,
           status = $2,
           innings1_runs = $3,
           innings1_wickets = $4,
           innings1_legal_balls = $5,
           winner_text = $6,
           state_json = $7::jsonb,
           updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        nextSeq,
        nextStatus,
        innings1Runs,
        innings1Wickets,
        innings1LegalBalls,
        winnerText,
        JSON.stringify(transition.nextState),
        matchId,
      ],
    );

    const recentRes = await client.query<DbBallRow>(
      `SELECT * FROM balls
       WHERE match_id = $1 AND cycle = $2 AND innings = $3 AND over_num = $4
       ORDER BY seq ASC`,
      [matchId, match.cycle, match.current_innings, transition.overNum],
    );

    await client.query('COMMIT');

    ballsBowledTotal.inc({
      match_id: matchId,
      innings: String(match.current_innings),
    });

    const scorecard = buildScorecard(updatedMatchRes.rows[0]!, recentRes.rows.map(mapBallRow));
    return { ball, scorecard, scoredOver, inningsEnded };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Transitions a match from 'innings_break' -> 'live' (innings 2).
 */
export async function startSecondInningsTransaction(matchId: string): Promise<DbMatchRow | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<DbMatchRow>(
      'SELECT * FROM matches WHERE id = $1 FOR UPDATE',
      [matchId],
    );
    const match = res.rows[0];
    if (!match || match.status !== 'innings_break') {
      await client.query('ROLLBACK');
      return null;
    }

    const nextBatting = match.team_b;
    const nextBowling = match.team_a;
    const freshState = createInitialMatchState(nextBatting, nextBowling);

    const updated = await client.query<DbMatchRow>(
      `UPDATE matches
       SET status = 'live',
           current_innings = 2,
           batting_team = $1,
           bowling_team = $2,
           state_json = $3::jsonb,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [nextBatting, nextBowling, JSON.stringify(freshState), matchId],
    );
    await client.query('COMMIT');
    return updated.rows[0] ?? null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Resets a match to a brand-new cycle (cycle + 1, last_seq = 0).
 * Keeps old cycle rows safely in DB while clearing active feeds & caches.
 */
export async function resetMatchCycleTransaction(matchId: string): Promise<{
  match: DbMatchRow;
  oldCycle: number;
  scorecard: ScorecardDTO;
} | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query<DbMatchRow>(
      'SELECT * FROM matches WHERE id = $1 FOR UPDATE',
      [matchId],
    );
    const match = res.rows[0];
    if (!match) {
      await client.query('ROLLBACK');
      return null;
    }

    const oldCycle = Number(match.cycle);
    const newCycle = oldCycle + 1;
    const freshState = createInitialMatchState(match.team_a, match.team_b);

    const updated = await client.query<DbMatchRow>(
      `UPDATE matches
       SET status = 'live',
           cycle = $1,
           last_seq = 0,
           current_innings = 1,
           batting_team = $2,
           bowling_team = $3,
           innings1_runs = NULL,
           innings1_wickets = NULL,
           innings1_legal_balls = NULL,
           innings1_summary = NULL,
           innings2_summary = NULL,
           winner_text = NULL,
           state_json = $4::jsonb,
           is_paused = FALSE,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [newCycle, match.team_a, match.team_b, JSON.stringify(freshState), matchId],
    );
    await client.query('COMMIT');

    const newMatch = updated.rows[0]!;
    return {
      match: newMatch,
      oldCycle,
      scorecard: buildScorecard(newMatch, []),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
