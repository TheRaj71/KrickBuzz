import type { PoolClient } from 'pg';
import type {
  ExtraType,
  InningsSummary,
  MatchStatus,
  WicketKind,
} from '@krikbuzz/shared';
import { applyDeliveryToState, type DeliverySpec } from '../cricket/engine.js';
import { createInitialMatchState, type MatchEngineState } from '../cricket/rosters.js';

interface SeedBallRow {
  matchId: string;
  cycle: number;
  seq: number;
  innings: 1 | 2;
  overNum: number;
  ballInOver: number;
  overLabel: string;
  isLegal: boolean;
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType | null;
  totalRuns: number;
  isWicket: boolean;
  wicketKind: WicketKind | null;
  dismissedBatter: string | null;
  striker: string;
  nonStriker: string;
  bowler: string;
  commentary: string | null;
  createdAtIso: string;
}

interface SeedInningsOptions {
  matchId: string;
  battingTeam: string;
  bowlingTeam: string;
  oversLimit: number;
  innings: 1 | 2;
  targetLegalBalls: number;
  targetRuns: number;
  targetWickets: number;
  targetForChase: number | null;
  startSeq: number;
  seed: number;
  startTimeMs: number;
  widesCount: number;
  noBallsCount: number;
  byesCount: number;
  legByesCount: number;
  endOnBoundary?: boolean;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCommentary(
  delivery: DeliverySpec,
  striker: string,
  bowler: string,
  dismissedBatter: string | null,
  overLabel: string,
  isFinalWinningBall: boolean,
): string | null {
  if (delivery.isWicket) {
    const kind = delivery.wicketKind ?? 'caught';
    const batter = dismissedBatter ?? striker;
    if (kind === 'bowled') {
      return `${overLabel} ${bowler} hits the top of off stump and ${batter} has to walk back.`;
    }
    if (kind === 'lbw') {
      return `${overLabel} Full and straight from ${bowler}, trapping ${batter} right in front. Out lbw.`;
    }
    if (kind === 'stumped') {
      return `${overLabel} ${batter} dances down the track, beaten in flight by ${bowler}, and stumped cleanly.`;
    }
    if (kind === 'run_out') {
      return `${overLabel} Direct hit beats ${batter} well short of the crease. Sharp work in the ring.`;
    }
    return `${overLabel} ${batter} looks to clear the infield off ${bowler} and finds the fielder cleanly.`;
  }
  if (isFinalWinningBall && delivery.runsBatter >= 4) {
    return `${overLabel} Cracked away by ${striker} to seal the chase in style.`;
  }
  if (delivery.runsBatter === 6) {
    return `${overLabel} Launched over the ropes by ${striker} off ${bowler} for a clean maximum.`;
  }
  if (delivery.runsBatter === 4) {
    return `${overLabel} Crisp timing from ${striker}, threaded through the gap off ${bowler} for four.`;
  }
  if (delivery.extraType === 'wide') {
    return `${overLabel} Stray line down leg from ${bowler}, called wide.`;
  }
  if (delivery.extraType === 'no_ball') {
    return `${overLabel} ${bowler} oversteps the popping crease. Free hit coming up.`;
  }
  return null;
}

function pickWicketIndices(
  totalLegal: number,
  targetWickets: number,
  rng: () => number,
  forceLastBallWicket: boolean,
  avoidLastBallWicket: boolean,
): Set<number> {
  const result = new Set<number>();
  if (targetWickets <= 0) return result;

  const usableMax = forceLastBallWicket || avoidLastBallWicket ? totalLegal - 2 : totalLegal - 1;
  if (forceLastBallWicket) {
    result.add(totalLegal - 1);
  }
  const needed = forceLastBallWicket ? targetWickets - 1 : targetWickets;
  if (needed <= 0) return result;

  // Spread wickets realistically across buckets so collapses look believable
  const step = Math.max(1, Math.floor((usableMax + 1) / needed));
  for (let w = 0; w < needed; w++) {
    const start = Math.min(usableMax, Math.max(3, w * step));
    const end = Math.min(usableMax, Math.max(start, (w + 1) * step - 1));
    let candidate = start + Math.floor(rng() * Math.max(1, end - start + 1));
    while (result.has(candidate) && candidate < usableMax) candidate += 1;
    while (result.has(candidate) && candidate > 0) candidate -= 1;
    if (!result.has(candidate)) {
      result.add(candidate);
    }
  }
  return result;
}

function distributeBatterRuns(
  scoringSlots: number,
  exactBatterRuns: number,
  rng: () => number,
  preferSixes: boolean,
  forceLastSlotBoundary: boolean,
): number[] {
  const runs = new Array<number>(scoringSlots).fill(0);
  if (scoringSlots <= 0) return runs;

  let remaining = exactBatterRuns;
  if (forceLastSlotBoundary && remaining >= 4) {
    runs[scoringSlots - 1] = 4;
    remaining -= 4;
  }

  // First pass: realistic base run distribution
  const maxIdx = forceLastSlotBoundary ? scoringSlots - 1 : scoringSlots;
  for (let i = 0; i < maxIdx && remaining > 0; i++) {
    const r = rng();
    let pick = 0;
    const avgLeft = remaining / Math.max(1, maxIdx - i);
    if (avgLeft >= 2.2) {
      if (r < 0.12) pick = 0;
      else if (r < 0.36) pick = 1;
      else if (r < 0.56) pick = 2;
      else if (r < 0.84) pick = 4;
      else pick = preferSixes ? 6 : 4;
    } else if (avgLeft >= 1.2) {
      if (r < 0.28) pick = 0;
      else if (r < 0.64) pick = 1;
      else if (r < 0.80) pick = 2;
      else if (r < 0.94) pick = 4;
      else pick = preferSixes ? 6 : 4;
    } else {
      if (r < 0.42) pick = 0;
      else if (r < 0.78) pick = 1;
      else if (r < 0.90) pick = 2;
      else pick = 4;
    }
    if (pick > remaining) pick = remaining <= 4 ? remaining : 4;
    runs[i] = pick;
    remaining -= pick;
  }

  // Top up or trim cleanly so the sum matches exactBatterRuns precisely
  let guard = 0;
  while (remaining > 0 && guard < 10_000) {
    guard += 1;
    const idx = Math.floor(rng() * maxIdx);
    const current = runs[idx] ?? 0;
    if (current === 0) {
      const add = remaining >= 4 && rng() < 0.35 ? 4 : remaining >= 2 && rng() < 0.45 ? 2 : 1;
      runs[idx] = add;
      remaining -= add;
    } else if (current === 1) {
      const add = remaining >= 3 && rng() < 0.3 ? 3 : 1;
      runs[idx] = current + add;
      remaining -= add;
    } else if (current === 2 && remaining >= 2) {
      runs[idx] = 4;
      remaining -= 2;
    } else if (current === 2 && remaining === 1) {
      runs[idx] = 3;
      remaining -= 1;
    } else if (current === 4 && preferSixes && remaining >= 2) {
      runs[idx] = 6;
      remaining -= 2;
    } else if (current === 3 && remaining >= 1) {
      runs[idx] = 4;
      remaining -= 1;
    }
  }

  return runs;
}

function generateInningsBalls(opts: SeedInningsOptions): {
  balls: SeedBallRow[];
  finalState: MatchEngineState;
  runs: number;
  wickets: number;
  legalBalls: number;
} {
  const rng = mulberry32(opts.seed);
  const totalExtras = opts.widesCount + opts.noBallsCount + opts.byesCount + opts.legByesCount;
  const exactBatterRuns = opts.targetRuns - totalExtras;
  const forceLastBallWicket = opts.targetWickets === 10;

  const wicketIndices = pickWicketIndices(
    opts.targetLegalBalls,
    opts.targetWickets,
    rng,
    forceLastBallWicket,
    Boolean(opts.endOnBoundary),
  );

  // Assign bye/leg-bye onto non-wicket legal balls
  const extraLegalTypes = new Map<number, 'bye' | 'leg_bye'>();
  const extraCandidates: number[] = [];
  for (let i = 0; i < opts.targetLegalBalls - 1; i++) {
    if (!wicketIndices.has(i)) extraCandidates.push(i);
  }
  const assignExtraType = (count: number, kind: 'bye' | 'leg_bye') => {
    for (let c = 0; c < count && extraCandidates.length > 0; c++) {
      const pos = Math.floor(rng() * extraCandidates.length);
      const [slot] = extraCandidates.splice(pos, 1);
      if (slot !== undefined) extraLegalTypes.set(slot, kind);
    }
  };
  assignExtraType(opts.byesCount, 'bye');
  assignExtraType(opts.legByesCount, 'leg_bye');

  // Remaining legal balls that can score batter runs
  const scoringLegalIndices: number[] = [];
  for (let i = 0; i < opts.targetLegalBalls; i++) {
    if (!wicketIndices.has(i) && !extraLegalTypes.has(i)) {
      scoringLegalIndices.push(i);
    }
  }

  const preferSixes = exactBatterRuns / Math.max(1, opts.targetLegalBalls) >= 1.1;
  const batterRunAlloc = distributeBatterRuns(
    scoringLegalIndices.length,
    exactBatterRuns,
    rng,
    preferSixes,
    Boolean(opts.endOnBoundary),
  );
  const legalBatterRuns = new Map<number, number>();
  scoringLegalIndices.forEach((legalIdx, allocIdx) => {
    legalBatterRuns.set(legalIdx, batterRunAlloc[allocIdx] ?? 0);
  });

  // Schedule non-legal extras (wides & no-balls) before specific legal ball slots
  const nonLegalBefore = new Map<number, ExtraType[]>();
  const addNonLegal = (kind: 'wide' | 'no_ball', count: number) => {
    for (let c = 0; c < count; c++) {
      const slot = Math.min(
        opts.targetLegalBalls - 1,
        Math.max(1, Math.floor(rng() * (opts.targetLegalBalls - 1))),
      );
      const list = nonLegalBefore.get(slot) ?? [];
      list.push(kind);
      nonLegalBefore.set(slot, list);
    }
  };
  addNonLegal('wide', opts.widesCount);
  addNonLegal('no_ball', opts.noBallsCount);

  const wicketKinds: WicketKind[] = ['caught', 'caught', 'bowled', 'lbw', 'caught', 'run_out', 'stumped'];

  let state = createInitialMatchState(opts.battingTeam, opts.bowlingTeam);
  let seq = opts.startSeq;
  let timestampMs = opts.startTimeMs;
  const balls: SeedBallRow[] = [];

  const applyOne = (delivery: DeliverySpec, isFinalWinningBall: boolean) => {
    const prevState = state;
    const transition = applyDeliveryToState(
      prevState,
      delivery,
      opts.oversLimit,
      opts.innings,
      opts.targetForChase,
    );
    seq += 1;
    timestampMs += 25_000;
    balls.push({
      matchId: opts.matchId,
      cycle: 1,
      seq,
      innings: opts.innings,
      overNum: transition.overNum,
      ballInOver: transition.ballInOver,
      overLabel: transition.overLabel,
      isLegal: delivery.isLegal,
      runsBatter: delivery.runsBatter,
      runsExtras: delivery.runsExtras,
      extraType: delivery.extraType,
      totalRuns: transition.totalRuns,
      isWicket: delivery.isWicket,
      wicketKind: delivery.wicketKind,
      dismissedBatter: transition.dismissedBatter,
      striker: prevState.striker,
      nonStriker: prevState.nonStriker,
      bowler: prevState.bowler,
      commentary: buildCommentary(
        delivery,
        prevState.striker,
        prevState.bowler,
        transition.dismissedBatter,
        transition.overLabel,
        isFinalWinningBall,
      ),
      createdAtIso: new Date(timestampMs).toISOString(),
    });
    state = transition.nextState;
  };

  for (let i = 0; i < opts.targetLegalBalls; i++) {
    const extrasHere = nonLegalBefore.get(i);
    if (extrasHere) {
      for (const extraType of extrasHere) {
        applyOne(
          {
            runsBatter: 0,
            runsExtras: 1,
            extraType,
            isLegal: false,
            isWicket: false,
            wicketKind: null,
          },
          false,
        );
      }
    }

    const isLastBall = i === opts.targetLegalBalls - 1;
    if (wicketIndices.has(i)) {
      const wicketKind = state.isFreeHit
        ? 'run_out'
        : wicketKinds[Math.floor(rng() * wicketKinds.length)] ?? 'caught';
      applyOne(
        {
          runsBatter: 0,
          runsExtras: 0,
          extraType: null,
          isLegal: true,
          isWicket: true,
          wicketKind,
        },
        false,
      );
      continue;
    }

    const legExtra = extraLegalTypes.get(i);
    if (legExtra) {
      applyOne(
        {
          runsBatter: 0,
          runsExtras: 1,
          extraType: legExtra,
          isLegal: true,
          isWicket: false,
          wicketKind: null,
        },
        Boolean(isLastBall && opts.endOnBoundary),
      );
      continue;
    }

    applyOne(
      {
        runsBatter: legalBatterRuns.get(i) ?? 0,
        runsExtras: 0,
        extraType: null,
        isLegal: true,
        isWicket: false,
        wicketKind: null,
      },
      Boolean(isLastBall && opts.endOnBoundary),
    );
  }

  return {
    balls,
    finalState: state,
    runs: state.runs,
    wickets: state.wickets,
    legalBalls: state.legalBalls,
  };
}

async function bulkInsertBalls(client: PoolClient, balls: SeedBallRow[]): Promise<void> {
  const BATCH_SIZE = 120;
  for (let offset = 0; offset < balls.length; offset += BATCH_SIZE) {
    const chunk = balls.slice(offset, offset + BATCH_SIZE);
    const values: unknown[] = [];
    const tuples: string[] = [];

    chunk.forEach((b, idx) => {
      const base = idx * 20;
      tuples.push(
        `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13},$${base + 14},$${base + 15},$${base + 16},$${base + 17},$${base + 18},$${base + 19},$${base + 20}::timestamptz)`,
      );
      values.push(
        b.matchId,
        b.cycle,
        b.seq,
        b.innings,
        b.overNum,
        b.ballInOver,
        b.overLabel,
        b.isLegal,
        b.runsBatter,
        b.runsExtras,
        b.extraType,
        b.totalRuns,
        b.isWicket,
        b.wicketKind,
        b.dismissedBatter,
        b.striker,
        b.nonStriker,
        b.bowler,
        b.commentary,
        b.createdAtIso,
      );
    });

    await client.query(
      `INSERT INTO balls (
         match_id, cycle, seq, innings, over_num, ball_in_over, over_label,
         is_legal, runs_batter, runs_extras, extra_type, total_runs,
         is_wicket, wicket_kind, dismissed_batter, striker, non_striker, bowler,
         commentary, created_at
       )
       VALUES ${tuples.join(', ')}
       ON CONFLICT (match_id, cycle, seq) DO NOTHING`,
      values,
    );
  }
}

async function hasSeededBalls(client: PoolClient, matchId: string): Promise<boolean> {
  const res = await client.query<{ exists: boolean }>(
    `SELECT EXISTS(
       SELECT 1 FROM balls WHERE match_id = $1 AND cycle = 1
     ) AS exists`,
    [matchId],
  );
  return Boolean(res.rows[0]?.exists);
}

interface UpsertMatchInput {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  oversLimit: number;
  status: MatchStatus;
  lastSeq: number;
  currentInnings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  innings1Runs: number | null;
  innings1Wickets: number | null;
  innings1LegalBalls: number | null;
  innings1Summary: InningsSummary | null;
  innings2Summary: InningsSummary | null;
  stateJson: MatchEngineState;
  winnerText: string | null;
  isPaused: boolean;
  createdAtIso: string;
}

async function insertMatchIfMissing(client: PoolClient, m: UpsertMatchInput): Promise<void> {
  await client.query(
    `INSERT INTO matches (
       id, title, team_a, team_b, overs_limit, status, cycle, last_seq,
       current_innings, batting_team, bowling_team,
       innings1_runs, innings1_wickets, innings1_legal_balls,
       innings1_summary, innings2_summary, state_json, winner_text,
       is_paused, created_at
     )
     VALUES (
       $1,$2,$3,$4,$5,$6,1,$7,
       $8,$9,$10,
       $11,$12,$13,
       $14::jsonb,$15::jsonb,$16::jsonb,$17,
       $18,$19::timestamptz
     )
     ON CONFLICT (id) DO NOTHING`,
    [
      m.id,
      m.title,
      m.teamA,
      m.teamB,
      m.oversLimit,
      m.status,
      m.lastSeq,
      m.currentInnings,
      m.battingTeam,
      m.bowlingTeam,
      m.innings1Runs,
      m.innings1Wickets,
      m.innings1LegalBalls,
      m.innings1Summary ? JSON.stringify(m.innings1Summary) : null,
      m.innings2Summary ? JSON.stringify(m.innings2Summary) : null,
      JSON.stringify(m.stateJson),
      m.winnerText,
      m.isPaused,
      m.createdAtIso,
    ],
  );
}

export async function seedAdditionalMatches(client: PoolClient): Promise<void> {
  const now = Date.now();
  const hourMs = 3_600_000;

  // 1a. Completed match: India vs Sri Lanka (1st T20I, series opener)
  // IND 198-5 (20) vs SL 170-8 (20) - India won by 28 runs
  const indSl1StartMs = now - 48 * hourMs;
  const indInn1 = generateInningsBalls({
    matchId: 'ind-sl-1st-t20i',
    battingTeam: 'India',
    bowlingTeam: 'Sri Lanka',
    oversLimit: 20,
    innings: 1,
    targetLegalBalls: 120,
    targetRuns: 198,
    targetWickets: 5,
    targetForChase: null,
    startSeq: 0,
    seed: 20261222,
    startTimeMs: indSl1StartMs,
    widesCount: 5,
    noBallsCount: 1,
    byesCount: 1,
    legByesCount: 2,
  });
  const slInn2 = generateInningsBalls({
    matchId: 'ind-sl-1st-t20i',
    battingTeam: 'Sri Lanka',
    bowlingTeam: 'India',
    oversLimit: 20,
    innings: 2,
    targetLegalBalls: 120,
    targetRuns: 170,
    targetWickets: 8,
    targetForChase: 199,
    startSeq: indInn1.balls.length,
    seed: 20261223,
    startTimeMs: indSl1StartMs + 95 * 60_000,
    widesCount: 4,
    noBallsCount: 0,
    byesCount: 0,
    legByesCount: 2,
  });
  slInn2.finalState.completedAt = now - 44 * hourMs;

  const indSl1Inn1Summary: InningsSummary = {
    headline: 'India power to 198-5 in the T20I series opener',
    highlights: [
      'Aggressive powerplay batting set the platform for nearly ten runs per over.',
      'Middle-order acceleration kept Sri Lanka under pressure through the final five overs.',
      'India finished on 198/5 off 20.0 overs to set a steep 199 target.',
    ],
    generatedAt: new Date(now - 46 * hourMs).toISOString(),
    source: 'fallback',
  };
  const indSl1Inn2Summary: InningsSummary = {
    headline: 'India defend 198 to claim a 28-run victory in Mumbai',
    highlights: [
      'Timely wickets across the chase prevented Sri Lanka from stringing big partnerships.',
      'Eight wickets fell as the required run rate climbed past 12 in the death overs.',
      'India sealed a 1-0 lead in the three-match T20I series.',
    ],
    generatedAt: new Date(now - 44 * hourMs).toISOString(),
    source: 'fallback',
  };

  await insertMatchIfMissing(client, {
    id: 'ind-sl-1st-t20i',
    title: 'India vs Sri Lanka - 1st T20I',
    teamA: 'India',
    teamB: 'Sri Lanka',
    oversLimit: 20,
    status: 'completed',
    lastSeq: indInn1.balls.length + slInn2.balls.length,
    currentInnings: 2,
    battingTeam: 'Sri Lanka',
    bowlingTeam: 'India',
    innings1Runs: indInn1.runs,
    innings1Wickets: indInn1.wickets,
    innings1LegalBalls: indInn1.legalBalls,
    innings1Summary: indSl1Inn1Summary,
    innings2Summary: indSl1Inn2Summary,
    stateJson: slInn2.finalState,
    winnerText: 'India won by 28 runs',
    isPaused: true,
    createdAtIso: new Date(now - 5 * hourMs).toISOString(),
  });
  if (!(await hasSeededBalls(client, 'ind-sl-1st-t20i'))) {
    await bulkInsertBalls(client, [...indInn1.balls, ...slInn2.balls]);
  }

  // 1b. Upcoming match: India vs Sri Lanka (2nd T20I — Today 7:00 PM IST)
  const indSl2State = createInitialMatchState('India', 'Sri Lanka');
  indSl2State.scheduledStartAt = '2026-12-24T13:30:00.000Z';
  await insertMatchIfMissing(client, {
    id: 'ind-sl-2nd-t20i',
    title: 'India vs Sri Lanka - 2nd T20I',
    teamA: 'India',
    teamB: 'Sri Lanka',
    oversLimit: 20,
    status: 'live',
    lastSeq: 0,
    currentInnings: 1,
    battingTeam: 'India',
    bowlingTeam: 'Sri Lanka',
    innings1Runs: null,
    innings1Wickets: null,
    innings1LegalBalls: null,
    innings1Summary: null,
    innings2Summary: null,
    stateJson: indSl2State,
    winnerText: null,
    isPaused: true,
    createdAtIso: new Date(now - 2 * hourMs).toISOString(),
  });

  // 1c. Upcoming match: India vs Sri Lanka (3rd T20I — Dec 26 7:00 PM IST)
  const indSl3State = createInitialMatchState('India', 'Sri Lanka');
  indSl3State.scheduledStartAt = '2026-12-26T13:30:00.000Z';
  await insertMatchIfMissing(client, {
    id: 'ind-sl-3rd-t20i',
    title: 'India vs Sri Lanka - 3rd T20I',
    teamA: 'India',
    teamB: 'Sri Lanka',
    oversLimit: 20,
    status: 'live',
    lastSeq: 0,
    currentInnings: 1,
    battingTeam: 'India',
    bowlingTeam: 'Sri Lanka',
    innings1Runs: null,
    innings1Wickets: null,
    innings1LegalBalls: null,
    innings1Summary: null,
    innings2Summary: null,
    stateJson: indSl3State,
    winnerText: null,
    isPaused: true,
    createdAtIso: new Date(now - 2.5 * hourMs).toISOString(),
  });

  // 2. Upcoming match: Melbourne Renegades vs Hobart Hurricanes (BBL 11th Match)
  const mlrHbhState = createInitialMatchState('Melbourne Renegades', 'Hobart Hurricanes');
  mlrHbhState.scheduledStartAt = '2026-12-25T08:15:00.000Z';
  await insertMatchIfMissing(client, {
    id: 'mlr-hbh-bbl-11',
    title: 'Melbourne Renegades vs Hobart Hurricanes - 11th Match',
    teamA: 'Melbourne Renegades',
    teamB: 'Hobart Hurricanes',
    oversLimit: 20,
    status: 'live',
    lastSeq: 0,
    currentInnings: 1,
    battingTeam: 'Melbourne Renegades',
    bowlingTeam: 'Hobart Hurricanes',
    innings1Runs: null,
    innings1Wickets: null,
    innings1LegalBalls: null,
    innings1Summary: null,
    innings2Summary: null,
    stateJson: mlrHbhState,
    winnerText: null,
    isPaused: true,
    createdAtIso: new Date(now - 3 * hourMs).toISOString(),
  });

  // 3. Active paused showcase match: Hyderabad vs Mumbai (Ranji Trophy Elite Showcase)
  const hydInn1 = generateInningsBalls({
    matchId: 'hyd-mum-ranji',
    battingTeam: 'Hyderabad',
    bowlingTeam: 'Mumbai',
    oversLimit: 20,
    innings: 1,
    targetLegalBalls: 44, // 7.2 overs
    targetRuns: 62,
    targetWickets: 2,
    targetForChase: null,
    startSeq: 0,
    seed: 20260401,
    startTimeMs: now - 45 * 60_000,
    widesCount: 2,
    noBallsCount: 1,
    byesCount: 0,
    legByesCount: 1,
  });

  await insertMatchIfMissing(client, {
    id: 'hyd-mum-ranji',
    title: 'Hyderabad vs Mumbai - Ranji Elite Showcase',
    teamA: 'Hyderabad',
    teamB: 'Mumbai',
    oversLimit: 20,
    status: 'live',
    lastSeq: hydInn1.balls.length,
    currentInnings: 1,
    battingTeam: 'Hyderabad',
    bowlingTeam: 'Mumbai',
    innings1Runs: null,
    innings1Wickets: null,
    innings1LegalBalls: null,
    innings1Summary: null,
    innings2Summary: null,
    stateJson: hydInn1.finalState,
    winnerText: null,
    isPaused: false,
    createdAtIso: new Date(now - 1 * hourMs).toISOString(),
  });
  if (!(await hasSeededBalls(client, 'hyd-mum-ranji'))) {
    await bulkInsertBalls(client, hydInn1.balls);
  }

  // 4. Completed match: Sydney Thunder vs Adelaide Strikers (BBL 10th Match)
  // SYT 133-9 (20) vs ADS 134-6 (18.4) - Adelaide Strikers won by 4 wkts
  const sytStartMs = now - 26 * hourMs;
  const sytInn1 = generateInningsBalls({
    matchId: 'syt-ads-bbl-10',
    battingTeam: 'Sydney Thunder',
    bowlingTeam: 'Adelaide Strikers',
    oversLimit: 20,
    innings: 1,
    targetLegalBalls: 120,
    targetRuns: 133,
    targetWickets: 9,
    targetForChase: null,
    startSeq: 0,
    seed: 20261010,
    startTimeMs: sytStartMs,
    widesCount: 4,
    noBallsCount: 1,
    byesCount: 1,
    legByesCount: 2,
  });
  const adsInn2 = generateInningsBalls({
    matchId: 'syt-ads-bbl-10',
    battingTeam: 'Adelaide Strikers',
    bowlingTeam: 'Sydney Thunder',
    oversLimit: 20,
    innings: 2,
    targetLegalBalls: 112, // 18.4 overs
    targetRuns: 134,
    targetWickets: 6,
    targetForChase: 134,
    startSeq: sytInn1.balls.length,
    seed: 20261011,
    startTimeMs: sytStartMs + 95 * 60_000,
    widesCount: 3,
    noBallsCount: 1,
    byesCount: 0,
    legByesCount: 2,
    endOnBoundary: true,
  });
  adsInn2.finalState.completedAt = now - 22 * hourMs;

  const sytInn1Summary: InningsSummary = {
    headline: 'Strikers spin squeeze holds Sydney Thunder to 133-9',
    highlights: [
      'Disciplined middle-overs bowling prevented Thunder from building partnerships.',
      'Nine wickets fell across twenty overs with regular breakthroughs at the death.',
      'Thunder managed only a modest finish despite late resistance in overs 18 to 20.',
    ],
    generatedAt: new Date(now - 24 * hourMs).toISOString(),
    source: 'fallback',
  };
  const adsInn2Summary: InningsSummary = {
    headline: 'Adelaide Strikers complete composed four-wicket chase in 18.4 overs',
    highlights: [
      'Measured powerplay kept the required rate firmly under control.',
      'Thunder fought back with six wickets to make the middle phase tense.',
      'A crisp closing boundary in the 19th over sealed the victory with eight balls left.',
    ],
    generatedAt: new Date(now - 22 * hourMs).toISOString(),
    source: 'fallback',
  };

  await insertMatchIfMissing(client, {
    id: 'syt-ads-bbl-10',
    title: 'Sydney Thunder vs Adelaide Strikers - 10th Match',
    teamA: 'Sydney Thunder',
    teamB: 'Adelaide Strikers',
    oversLimit: 20,
    status: 'completed',
    lastSeq: sytInn1.balls.length + adsInn2.balls.length,
    currentInnings: 2,
    battingTeam: 'Adelaide Strikers',
    bowlingTeam: 'Sydney Thunder',
    innings1Runs: sytInn1.runs,
    innings1Wickets: sytInn1.wickets,
    innings1LegalBalls: sytInn1.legalBalls,
    innings1Summary: sytInn1Summary,
    innings2Summary: adsInn2Summary,
    stateJson: adsInn2.finalState,
    winnerText: 'Adelaide Strikers won by 4 wkts',
    isPaused: true,
    createdAtIso: new Date(now - 5 * hourMs).toISOString(),
  });
  if (!(await hasSeededBalls(client, 'syt-ads-bbl-10'))) {
    await bulkInsertBalls(client, [...sytInn1.balls, ...adsInn2.balls]);
  }

  // 5. Completed match: India Women vs South Africa Women (3rd ODI)
  // INDW 378-5 (50) vs RSAW 224 (38.3) - India Women won by 154 runs
  const indwStartMs = now - 32 * hourMs;
  const indwInn1 = generateInningsBalls({
    matchId: 'indw-rsaw-3rd-odi',
    battingTeam: 'India Women',
    bowlingTeam: 'South Africa Women',
    oversLimit: 50,
    innings: 1,
    targetLegalBalls: 300, // 50.0 overs
    targetRuns: 378,
    targetWickets: 5,
    targetForChase: null,
    startSeq: 0,
    seed: 20260301,
    startTimeMs: indwStartMs,
    widesCount: 8,
    noBallsCount: 2,
    byesCount: 2,
    legByesCount: 4,
  });
  const rsawInn2 = generateInningsBalls({
    matchId: 'indw-rsaw-3rd-odi',
    battingTeam: 'South Africa Women',
    bowlingTeam: 'India Women',
    oversLimit: 50,
    innings: 2,
    targetLegalBalls: 231, // 38.3 overs
    targetRuns: 224,
    targetWickets: 10,
    targetForChase: 379,
    startSeq: indwInn1.balls.length,
    seed: 20260302,
    startTimeMs: indwStartMs + 210 * 60_000,
    widesCount: 6,
    noBallsCount: 1,
    byesCount: 1,
    legByesCount: 3,
  });
  rsawInn2.finalState.completedAt = now - 25 * hourMs;

  const indwInn1Summary: InningsSummary = {
    headline: 'India Women pile up a towering 378-5 in Bengaluru',
    highlights: [
      'Sustained tempo throughout the 50 overs saw only five wickets fall.',
      'Crisp boundary hitting through the middle and death overs pushed the run rate past 7.5.',
      'South Africa Women conceded 16 extras while struggling to contain the scoring rate.',
    ],
    generatedAt: new Date(now - 28 * hourMs).toISOString(),
    source: 'fallback',
  };
  const rsawInn2Summary: InningsSummary = {
    headline: 'India Women bowl out South Africa Women for 224 to win by 154 runs',
    highlights: [
      'Regular wickets in the chase prevented South Africa Women from settling into the 379 target.',
      'India Women wrapped up the final wicket at 38.3 overs with disciplined variations.',
      'Clinical all-round performance completed a decisive victory margin of 154 runs.',
    ],
    generatedAt: new Date(now - 25 * hourMs).toISOString(),
    source: 'fallback',
  };

  await insertMatchIfMissing(client, {
    id: 'indw-rsaw-3rd-odi',
    title: 'India Women vs South Africa Women - 3rd ODI',
    teamA: 'India Women',
    teamB: 'South Africa Women',
    oversLimit: 50,
    status: 'completed',
    lastSeq: indwInn1.balls.length + rsawInn2.balls.length,
    currentInnings: 2,
    battingTeam: 'South Africa Women',
    bowlingTeam: 'India Women',
    innings1Runs: indwInn1.runs,
    innings1Wickets: indwInn1.wickets,
    innings1LegalBalls: indwInn1.legalBalls,
    innings1Summary: indwInn1Summary,
    innings2Summary: rsawInn2Summary,
    stateJson: rsawInn2.finalState,
    winnerText: 'India Women won by 154 runs',
    isPaused: true,
    createdAtIso: new Date(now - 4 * hourMs).toISOString(),
  });
  if (!(await hasSeededBalls(client, 'indw-rsaw-3rd-odi'))) {
    await bulkInsertBalls(client, [...indwInn1.balls, ...rsawInn2.balls]);
  }
}
